import type { ParsedJob } from '@/lib/markdown';

/**
 * The queue of job pages being read, a few at a time. It lives outside the board component, so
 * going to another page and back doesn't lose track of what's still being read.
 */

export interface PageRead {
  job: ParsedJob | null;
  problem: string | null;
  /** The job was removed before its page was read, so there's nothing to report. */
  dropped: boolean;
}

interface Entry {
  jobId: string;
  load: () => Promise<ParsedJob>;
  result: Promise<PageRead>;
  finish: (read: PageRead) => void;
}

const PAGES_AT_ONCE = 3;
const entries = new Map<string, Entry>();
const waiting: Entry[] = [];
let active = 0;

function settle(entry: Entry, read: Partial<PageRead>) {
  if (entries.get(entry.jobId) === entry) entries.delete(entry.jobId);
  entry.finish({ job: null, problem: null, dropped: false, ...read });
}

async function readNext() {
  if (active >= PAGES_AT_ONCE) return;
  const entry = waiting.shift();
  if (!entry) return;
  active++;
  try {
    settle(entry, { job: await entry.load() });
  } catch (err) {
    settle(entry, { problem: err instanceof Error ? err.message : String(err) });
  } finally {
    active--;
    readNext();
  }
}

/** Read a job's page when its turn comes. Asking again while it's queued joins the same read. */
export function readPage(jobId: string, load: () => Promise<ParsedJob>): Promise<PageRead> {
  const queued = entries.get(jobId);
  if (queued) return queued.result;

  let finish: Entry['finish'] = () => {};
  const result = new Promise<PageRead>((resolve) => {
    finish = resolve;
  });
  const entry = { jobId, load, result, finish };
  entries.set(jobId, entry);
  waiting.push(entry);
  readNext();
  return result;
}

export function isBeingRead(jobId: string): boolean {
  return entries.has(jobId);
}

/** Forget about these jobs' pages: they've been removed. */
export function dropReads(jobIds: string[]) {
  for (const jobId of jobIds) {
    const entry = entries.get(jobId);
    if (!entry) continue;
    const at = waiting.indexOf(entry);
    if (at !== -1) waiting.splice(at, 1);
    settle(entry, { dropped: true });
  }
}
