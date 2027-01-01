'use client';

import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useRouter } from 'next/navigation';
import { ListPlusIcon, SearchIcon, XIcon } from 'lucide-react';
import type { SortRule } from '@/lib/kv';
import type { Column, ParsedJob } from '@/lib/markdown';
import {
  MANUAL,
  PAGE_WAITING,
  UNKNOWN_TITLE,
  applyFieldUpdate,
  boardColumn,
  getFieldValue,
  linkHost,
} from '@/lib/job-utils';
import { findLinks, jobName, matchesSearch, sortJobs, tooManyLinks } from '@/lib/job-board';
import { dropReads, isBeingRead, readPage } from '@/lib/page-reads';
import { celebrateOffer } from '@/lib/confetti';
import { CustomFieldsMenu } from './CustomFieldsMenu';
import { JobColumns } from './JobColumns';
import { JobDrawer } from './JobDrawer';
import { JobGrid } from './JobGrid';
import { JobTable } from './JobTable';
import { SortBuilder } from './SortSelect';
import { showToast } from './Toast';
import { ViewToggle } from './ViewToggle';
import type { JobView } from './ViewToggle';

interface JobBoardProps {
  title: string;
  jobs: ParsedJob[];
  columns: Column[];
  columnOrder: string[];
  initialSorts: SortRule[];
}

type Change =
  | { type: 'add'; jobs: ParsedJob[] }
  | { type: 'edit'; jobId: string; fields: Record<string, string> }
  | { type: 'replace'; job: ParsedJob }
  | { type: 'remove'; jobIds: string[] };

function applyChange(jobs: ParsedJob[], change: Change): ParsedJob[] {
  switch (change.type) {
    case 'add':
      return [...jobs, ...change.jobs];
    case 'replace':
      return jobs.map((job) => (job.id === change.job.id ? change.job : job));
    case 'remove':
      return jobs.filter((job) => !change.jobIds.includes(job.id));
    case 'edit':
      return jobs.map((job) => {
        if (job.id !== change.jobId) return job;
        const next = { ...job, customFields: { ...job.customFields } };
        for (const [field, value] of Object.entries(change.fields)) {
          applyFieldUpdate(next, field, value);
        }
        return next;
      });
  }
}

const TEMP_PREFIX = 'temp-';
const HIGHLIGHT_MS = 3000;

/** POST JSON; resolves to the response body, or throws with a message that can be shown as is. */
async function post<T>(url: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("I couldn't reach the server — check your connection and try again.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong — please try again.');
  return data as T;
}

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

function localToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const subscribeToNothing = () => () => {};
/** The visitor's date, or null on the server (whose date can differ from theirs). */
const useToday = () =>
  useSyncExternalStore<string | null>(subscribeToNothing, localToday, () => null);

const VIEW_KEY = 'cozy-jobs-view-preference';
const VIEW_EVENT = 'cozy-view-change';

function subscribeToView(onChange: () => void) {
  window.addEventListener(VIEW_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(VIEW_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** The chosen view, remembered on this device. */
function useView(): [JobView, (view: JobView) => void] {
  const stored = useSyncExternalStore(
    subscribeToView,
    () => localStorage.getItem(VIEW_KEY),
    () => null
  );
  const setView = (view: JobView) => {
    localStorage.setItem(VIEW_KEY, view);
    window.dispatchEvent(new Event(VIEW_EVENT));
  };
  return [stored === 'table' || stored === 'cards' ? stored : 'kanban', setView];
}

/** The chosen sort rules, saved with the board. */
function useSorts(initial: SortRule[], columns: Column[]) {
  const [sorts, setSorts] = useState(initial);
  const save = async (next: SortRule[]) => {
    setSorts(next);
    try {
      await post('/api/update-sort', { sortPreference: next });
    } catch (err) {
      setSorts(sorts);
      showToast(messageOf(err));
    }
  };
  // A rule can outlive the custom column it sorted by.
  const active = useMemo(
    () =>
      sorts.filter(
        ({ field }) =>
          !field.startsWith('custom:') || columns.some((c) => `custom:${c.name}` === field)
      ),
    [sorts, columns]
  );
  return [active, save] as const;
}

/** Jobs whose pages are still to be read: left over from before a reload, or being read now. */
const leftToRead = (jobs: ParsedJob[]) =>
  jobs.filter((job) => job.link && (job.verified === PAGE_WAITING || isBeingRead(job.id)));

/** Points out jobs for a few seconds, scrolling to the first once it's on the page. */
function useHighlight(jobs: ParsedJob[]) {
  const [ids, setIds] = useState<string[]>([]);
  const scrolled = useRef(false);

  const highlight = useCallback((next: string[]) => {
    scrolled.current = false;
    setIds(next);
  }, []);

  useEffect(() => {
    if (scrolled.current || ids.length === 0) return;
    const element = document.querySelector(`[data-job="${ids[0]}"]`);
    if (!element) return;
    scrolled.current = true;
    element.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [ids, jobs]);

  useEffect(() => {
    if (ids.length === 0) return;
    const timer = window.setTimeout(() => setIds([]), HIGHLIGHT_MS);
    return () => window.clearTimeout(timer);
  }, [ids]);

  return [ids, highlight] as const;
}

export function JobBoard({
  title,
  jobs: savedJobs,
  columns,
  columnOrder,
  initialSorts,
}: JobBoardProps) {
  const router = useRouter();
  const today = useToday();
  const [jobs, change] = useOptimistic(savedJobs, applyChange);
  const [view, setView] = useView();
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [sorts, setSorts] = useSorts(initialSorts, columns);
  const [highlightIds, highlight] = useHighlight(jobs);
  const [openId, setOpenId] = useState<string | null>(null);
  const [nameFirst, setNameFirst] = useState<string | null>(null); // job whose title gets the cursor
  const [reading, setReading] = useState<ReadonlySet<string>>(
    () => new Set(leftToRead(savedJobs).map((job) => job.id))
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const links = useMemo(() => findLinks(text), [text]);
  const typed = links.length > 0 ? '' : text.trim();
  const visible = useMemo(
    () =>
      sortJobs(
        jobs.filter((job) => matchesSearch(job, search)),
        sorts,
        columns
      ),
    [jobs, search, sorts, columns]
  );

  // ── Writes: show the change now, save it, then take the server's version ──

  const run = useCallback(
    (optimistic: Change, save: () => Promise<unknown>): Promise<boolean> =>
      new Promise((resolve) => {
        if (optimistic.type === 'remove') dropReads(optimistic.jobIds);
        startTransition(async () => {
          change(optimistic);
          try {
            await save();
            startTransition(() => router.refresh());
            resolve(true);
          } catch (err) {
            showToast(messageOf(err));
            resolve(false);
          }
        });
      }),
    [change, router]
  );

  const saveFields = useCallback(
    (jobId: string, fields: Record<string, string>) =>
      run({ type: 'edit', jobId, fields }, () =>
        post('/api/update-job', {
          jobId,
          fields: Object.entries(fields).map(([field, value]) => ({ field, value })),
        })
      ),
    [run]
  );

  const moveTo = async (job: ParsedJob, status: string) => {
    if (job.status === status) return;
    const previous = getFieldValue(job, 'Status');
    if (!(await saveFields(job.id, { Status: status }))) return;
    if (status === 'Offer' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      celebrateOffer();
    }
    showToast(`${jobName(job)} moved to ${status}.`, 'info', {
      label: 'Undo',
      onClick: () => saveFields(job.id, { Status: previous }),
    });
  };

  /** Keeps the keyboard's place when a job goes. Not a text box: that would open a phone's keyboard. */
  const focusNextTo = (job: ParsedJob) => {
    const element = document.querySelector(`[data-job="${job.id}"]`);
    const neighbour = element?.nextElementSibling ?? element?.previousElementSibling;
    const target = neighbour?.querySelector<HTMLElement>('button') ?? headingRef.current;
    target?.focus({ preventScroll: true });
  };

  const remove = async (job: ParsedJob) => {
    setOpenId(null);
    focusNextTo(job);
    const saved = await run({ type: 'remove', jobIds: [job.id] }, () =>
      post('/api/delete-job', { jobId: job.id })
    );
    if (!saved) return;
    showToast(`${jobName(job)} is in the trash for 30 days.`, 'info', {
      label: 'Undo',
      onClick: () =>
        run({ type: 'add', jobs: [job] }, () => post('/api/restore-job', { jobId: job.id })),
    });
  };

  const clearColumn = async (status: string, columnJobs: ParsedJob[]) => {
    // A job that's still being added or moved here isn't in this column on the server yet.
    const savedIn = new Map(savedJobs.map((job) => [job.id, boardColumn(job.status)]));
    if (columnJobs.some((job) => savedIn.get(job.id) !== status)) {
      return showToast('Still saving a change — try again in a second.', 'info');
    }

    const count = columnJobs.length;
    const what = `${count} ${status} ${count === 1 ? 'job' : 'jobs'}`;
    const scope = search.trim() ? ' matching your search' : '';
    if (!confirm(`Move ${what}${scope} to trash? You can restore from there for 30 days.`)) return;

    setOpenId(null);
    const jobIds = columnJobs.map((job) => job.id);
    // Jobs moved to another column elsewhere in the meantime are left alone, so ask what went.
    let trashed: string[] = [];
    const saved = await run({ type: 'remove', jobIds }, async () => {
      ({ jobIds: trashed } = await post<{ jobIds: string[] }>('/api/clear-column', {
        status,
        jobIds,
      }));
    });
    if (!saved || trashed.length === 0) return;
    showToast(
      `Moved ${trashed.length} ${trashed.length === 1 ? 'job' : 'jobs'} to trash.`,
      'info',
      {
        label: 'Undo',
        onClick: () =>
          run({ type: 'add', jobs: columnJobs.filter((job) => trashed.includes(job.id)) }, () =>
            post('/api/restore-job', { jobIds: trashed })
          ),
      }
    );
  };

  // ── Reading pages ──

  const readPages = useCallback(
    async (targets: { jobId: string; link: string }[]) => {
      setReading((ids) => new Set([...ids, ...targets.map((t) => t.jobId)]));
      const unread: string[] = [];
      let problem: string | null = null;
      const read = async ({ jobId, link }: { jobId: string; link: string }) => {
        const page = await readPage(jobId, async () => {
          const body = { url: link, jobId };
          return (await post<{ savedJob: ParsedJob }>('/api/parse-job', body)).savedJob;
        });
        const { job, dropped } = page;
        if (page.problem) problem = page.problem;
        if (!dropped && (!job || job.title === UNKNOWN_TITLE)) unread.push(jobId);
        startTransition(() => {
          if (job) change({ type: 'replace', job });
          setReading((ids) => new Set([...ids].filter((id) => id !== jobId)));
          if (!dropped) router.refresh();
        });
      };
      await Promise.all(targets.map(read));
      return { unread, problem: problem as string | null };
    },
    [change, router]
  );

  // Carry on with pages that were still to be read when the board was last left or reloaded.
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current) return;
    resumed.current = true;
    const left = leftToRead(savedJobs);
    if (left.length > 0) readPages(left.map(({ id, link }) => ({ jobId: id, link })));
  }, [readPages, savedJobs]);

  const addLinks = useCallback(
    async (newLinks: string[]) => {
      const tooMany = tooManyLinks(newLinks);
      if (tooMany) return showToast(tooMany);

      setText('');
      setSearch('');
      const placeholders = newLinks
        .filter((link) => !savedJobs.some((job) => job.link === link))
        .map((link, i): ParsedJob => ({
          id: `${TEMP_PREFIX}${i}-${link}`,
          title: UNKNOWN_TITLE,
          company: linkHost(link),
          link,
          location: '',
          employmentType: '',
          notes: '',
          status: 'Saved',
          dueDate: '',
          parsedOn: new Date().toISOString().slice(0, 10),
          verified: PAGE_WAITING,
          customFields: {},
        }));

      let jobIds: string[] = [];
      let added: string[] = []; // the server's word: this page may not know every job yet
      const saved = await run({ type: 'add', jobs: placeholders }, async () => {
        ({ jobIds, added } = await post<{ jobIds: string[]; added: string[] }>('/api/add-job', {
          links: newLinks,
        }));
        startTransition(() => {
          highlight(jobIds);
          setReading((ids) => new Set([...ids, ...added]));
          setOpenId(view !== 'table' && jobIds.length === 1 ? jobIds[0] : null);
        });
      });
      if (!saved) return setText(newLinks.join(' '));

      const targets = jobIds
        .map((jobId, i) => ({ jobId, link: newLinks[i] }))
        .filter(({ jobId }) => added.includes(jobId));
      const repeats = newLinks.length - targets.length;
      if (targets.length === 0) {
        return showToast(
          newLinks.length === 1 ? 'You already have this one.' : 'You already have all of these.',
          'info'
        );
      }

      let undone = false;
      showToast(
        (targets.length === 1 ? 'Saved.' : `${targets.length} jobs saved.`) +
          (repeats > 0 ? ` You already had ${repeats}.` : ''),
        'info',
        {
          label: 'Undo',
          onClick: async () => {
            undone = true;
            undone = await run(
              { type: 'remove', jobIds: targets.map((t) => t.jobId) },
              async () => {
                for (const { jobId } of targets) await post('/api/delete-job', { jobId });
              }
            );
          },
        }
      );
      const { unread, problem } = await readPages(targets);
      if (undone) return;
      if (problem && /too many|limit/i.test(problem)) showToast(problem);
      else if (targets.length > 1 && unread.length > 0) {
        showToast(
          `I couldn't get the details from ${unread.length} of the pages, but the links are saved.`,
          'info'
        );
      }
      // The panel says what happened, and has the fields to fill in by hand.
      if (targets.length === 1 && unread.length === 1) setOpenId((id) => id ?? unread[0]);
    },
    [highlight, readPages, run, savedJobs, view]
  );

  const addTyped = async (company: string) => {
    let jobId = '';
    const temp: ParsedJob = {
      id: `${TEMP_PREFIX}typed`,
      title: UNKNOWN_TITLE,
      company,
      link: '',
      location: '',
      employmentType: '',
      notes: '',
      status: 'Saved',
      dueDate: '',
      parsedOn: new Date().toISOString().slice(0, 10),
      verified: MANUAL,
      customFields: {},
    };
    setText('');
    setSearch('');
    const saved = await run({ type: 'add', jobs: [temp] }, async () => {
      ({ jobId } = await post<{ jobId: string }>('/api/add-job', {
        manualJob: { title: UNKNOWN_TITLE, company },
      }));
      startTransition(() => {
        highlight([jobId]);
        setOpenId(jobId);
        setNameFirst(jobId);
      });
    });
    if (!saved) return setText(company);
    showToast('Saved.', 'info', {
      label: 'Undo',
      onClick: () =>
        run({ type: 'remove', jobIds: [jobId] }, () => post('/api/delete-job', { jobId })),
    });
  };

  const readAgain = async (job: ParsedJob) => {
    const { problem } = await readPages([{ jobId: job.id, link: job.link }]);
    if (problem) showToast(problem);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (links.length > 0) addLinks(links);
    else if (typed) addTyped(typed);
    else inputRef.current?.focus();
  };

  // A link pasted anywhere outside a field is a job to add.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target !== inputRef.current && target?.closest('input, textarea, select, dialog')) return;
      const pasted = findLinks(event.clipboardData?.getData('text') ?? '');
      if (pasted.length === 0) return;
      event.preventDefault();
      addLinks(pasted);
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [addLinks]);

  const isSaving = (job: ParsedJob) => job.id.startsWith(TEMP_PREFIX);
  const isReading = (job: ParsedJob) => reading.has(job.id) || (isSaving(job) && job.link !== '');
  const openJob = jobs.find((job) => job.id === openId);
  const toggleOpen = (jobId: string) => {
    setNameFirst(null);
    setOpenId(openId === jobId ? null : jobId);
  };

  return (
    <>
      <div className="add-band">
        <div className="board-width">
          <form onSubmit={handleSubmit} className="add-form">
            <input
              ref={inputRef}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Paste a job link"
              aria-label="Paste a job link"
              aria-describedby="add-hint"
              autoComplete="off"
              className="add-input"
            />
            <button type="submit" className="add-button">
              {links.length > 1 ? `Add ${links.length}` : 'Add'}
            </button>
          </form>
          <p id="add-hint" className="add-hint" role="status">
            {typed && `Press Add to save “${typed}” without a link.`}
          </p>
        </div>
      </div>

      <div className="board-width pt-5">
        {/* One line; on phones the search drops to a second. */}
        <div className="mb-4 flex items-center gap-x-3 gap-y-2 max-sm:flex-wrap max-sm:gap-x-2">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="min-w-0 truncate text-xl font-bold tracking-tight max-sm:order-1 max-sm:max-w-[calc(100vw-240px)]"
          >
            {title}
          </h1>
          {jobs.length > 0 && (
            <>
              <p className="muted text-sm whitespace-nowrap max-sm:order-1" role="status">
                {visible.length}
                {search.trim() && <span className="max-sm:sr-only"> of {jobs.length}</span>}
                <span className="sr-only"> jobs</span>
              </p>
              <div className="search-wrapper min-w-0 flex-1 max-sm:order-3 max-sm:basis-2/3 sm:mr-auto sm:max-w-64">
                <SearchIcon className="search-icon size-3.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search jobs..."
                  aria-label="Search jobs"
                  className="search-input"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="search-clear"
                    aria-label="Clear search"
                  >
                    <XIcon className="size-3" />
                  </button>
                )}
              </div>
              <CustomFieldsMenu
                columns={columns}
                label="Custom fields"
                className="sort-btn max-sm:order-4"
              >
                <ListPlusIcon className="size-4" />
                <span className="max-lg:sr-only">Custom fields</span>
              </CustomFieldsMenu>
              <div className="flex items-center gap-2 max-sm:order-2 max-sm:ml-auto">
                <SortBuilder sorts={sorts} onSortsChange={setSorts} columns={columns} />
                <ViewToggle
                  view={view}
                  onViewChange={(next) => {
                    setOpenId(null);
                    setView(next);
                  }}
                />
              </div>
            </>
          )}
        </div>

        {jobs.length === 0 ? (
          <div className="card p-10 text-center">
            <p className="mb-2 text-xl font-semibold">No jobs yet</p>
            <p className="muted">Paste a job link above and the details get filled in.</p>
          </div>
        ) : (
          // Tall enough that narrowing a search doesn't make the page jump.
          <div className="min-h-[60vh]">
            {visible.length === 0 ? (
              <div className="card p-10 text-center">
                <p className="mb-1 text-lg font-semibold">No matches</p>
                <p className="muted text-sm">
                  Nothing matched &ldquo;{search.trim()}&rdquo; —{' '}
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="cursor-pointer underline underline-offset-2 hover:text-foreground"
                  >
                    clear search
                  </button>
                </p>
              </div>
            ) : view === 'kanban' ? (
              <JobColumns
                jobs={visible}
                columns={columns}
                today={today}
                openId={openId}
                isSaving={isSaving}
                isReading={isReading}
                onOpen={toggleOpen}
                onMove={moveTo}
                onClear={clearColumn}
              />
            ) : view === 'cards' ? (
              <JobGrid
                jobs={visible}
                columns={columns}
                today={today}
                openId={openId}
                isSaving={isSaving}
                isReading={isReading}
                onOpen={toggleOpen}
                onMove={moveTo}
              />
            ) : (
              <JobTable
                jobs={visible}
                columns={columns}
                columnOrder={columnOrder}
                highlightIds={highlightIds}
                isSaving={isSaving}
                isReading={isReading}
                onSave={(job, fields) => saveFields(job.id, fields)}
                onMove={moveTo}
                onDelete={remove}
              />
            )}
          </div>
        )}
      </div>

      {openJob && !isReading(openJob) && !isSaving(openJob) && (
        <JobDrawer
          key={openJob.id}
          job={openJob}
          columns={columns}
          focusTitle={nameFirst === openJob.id}
          onClose={() => setOpenId(null)}
          onMove={(status) => moveTo(openJob, status)}
          onSave={(field, value) => saveFields(openJob.id, { [field]: value })}
          onReadAgain={() => readAgain(openJob)}
          onDelete={() => remove(openJob)}
        />
      )}
    </>
  );
}
