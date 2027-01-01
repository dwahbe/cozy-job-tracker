import type { SortRule } from '@/lib/kv';
import type { Column, ParsedJob } from '@/lib/markdown';
import {
  MANUAL,
  NOT_LISTED,
  PAGE_UNREAD,
  PAGE_WAITING,
  STATUS_OPTIONS,
  UNKNOWN_COMPANY,
  UNKNOWN_TITLE,
  boardColumn,
  linkHost,
  statusColor,
} from '@/lib/job-utils';
import { MAX_BULK_JOBS } from '@/lib/limits';

/** Pure helpers for the job board (app/components/JobBoard.tsx). */

/** The stages as a status dropdown lists them. */
export const STAGE_OPTIONS = STATUS_OPTIONS.map((status) => ({
  value: status,
  label: status,
  color: statusColor(status),
}));

/** A stored value as people should see it: "the page didn't say" placeholders become blank. */
export function shown(value: string): string {
  return [NOT_LISTED, UNKNOWN_TITLE, UNKNOWN_COMPANY].includes(value) ? '' : value;
}

/** What to call a job in a heading or message. */
export function jobName(job: ParsedJob): string {
  return shown(job.company) || shown(job.title) || linkHost(job.link) || 'Untitled job';
}

// Whitespace, quotes and angle brackets come between links. A comma or an opening bracket only does
// with a link right behind it: Glassdoor's links have commas in them.
const BETWEEN_LINKS = /[\s<>"“”]+|[,;([{](?=https?:\/\/)/i;
const FULL_LINK = /^https?:\/\//i;
// "acme.com/jobs/1": a name ending in letters, but not the ".js" of "Node.js/React".
const BARE_LINK = /^([a-z0-9-]+\.)+(?!js[:/])[a-z][a-z0-9-]+(:\d+)?\/\S+$/i;

/** Drops the punctuation around a word. A closing bracket stays if it was opened inside the word. */
function trimPunctuation(word: string): string {
  let text = word.replace(/^[([{'‘]+/, '');
  while (text) {
    const last = text[text.length - 1];
    const opener = { ')': '(', ']': '[', '}': '{' }[last];
    const loose = opener
      ? text.split(last).length > text.split(opener).length
      : /[.,;:!?'’]/.test(last);
    if (!loose) break;
    text = text.slice(0, -1);
  }
  return text;
}

/**
 * Every link in some pasted or typed text, without repeats. A bare "acme.com/jobs/1" counts too,
 * but only when there's nothing except links: among other words it's more likely just text.
 */
export function findLinks(text: string): string[] {
  const words = text.split(BETWEEN_LINKS).map(trimPunctuation).filter(Boolean);
  const onlyLinks = words.every((word) => FULL_LINK.test(word) || BARE_LINK.test(word));
  const links = new Set<string>();
  for (const word of words) {
    if (!onlyLinks && !FULL_LINK.test(word)) continue;
    try {
      links.add(new URL(FULL_LINK.test(word) ? word : `https://${word}`).href);
    } catch {
      // not a link after all
    }
  }
  return [...links];
}

export function tooManyLinks(links: string[]): string | null {
  return links.length > MAX_BULK_JOBS
    ? `That's ${links.length} links — I can take ${MAX_BULK_JOBS} at a time.`
    : null;
}

export function matchesSearch(job: ParsedJob, search: string): boolean {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = [
    shown(job.title),
    shown(job.company),
    shown(job.location),
    shown(job.employmentType),
    job.notes,
    job.status,
    ...Object.values(job.customFields),
  ]
    .join(' ')
    .toLowerCase();
  return words.every((word) => haystack.includes(word));
}

function sortValue(job: ParsedJob, field: string): string {
  if (field.startsWith('custom:')) return job.customFields[field.slice(7)] || '';
  switch (field) {
    case 'parsedOn':
    case 'dueDate':
    case 'status':
    case 'notes':
      return job[field];
    case 'title':
    case 'company':
    case 'location':
    case 'employmentType':
      return shown(job[field]);
    default:
      return '';
  }
}

/** Sort by the chosen rules, in order. Without any (and for ties), newest first. */
export function sortJobs(jobs: ParsedJob[], rules: SortRule[], columns: Column[]): ParsedJob[] {
  // Jobs are stored oldest first, so reversing also orders the ones added on the same day.
  const newest = [...jobs].reverse().sort((a, b) => b.parsedOn.localeCompare(a.parsedOn));
  if (rules.length === 0) return newest;

  // Stages and custom dropdowns sort in the order their options are listed.
  const optionOrder = (field: string) =>
    field === 'status'
      ? STATUS_OPTIONS
      : columns.find((c) => c.type === 'dropdown' && `custom:${c.name}` === field)?.options;

  return newest.sort((a, b) => {
    for (const { field, direction } of rules) {
      const [x, y] = [sortValue(a, field), sortValue(b, field)];
      if (x === y) continue;
      // Blanks go last whichever way the rest is sorted.
      if (!x) return 1;
      if (!y) return -1;
      const order = optionOrder(field);
      let result: number;
      if (order) result = order.indexOf(x) - order.indexOf(y);
      else if (field === 'dueDate' && x === 'rolling') result = -1;
      else if (field === 'dueDate' && y === 'rolling') result = 1;
      else result = x.localeCompare(y, undefined, { sensitivity: 'base' });
      if (result !== 0) return direction === 'desc' ? -result : result;
    }
    return 0;
  });
}

/** A stored date as cards show it: "Jan 2", plus the year when it isn't this one. */
export function shortDate(value: string, today: string | null): string {
  if (value === 'rolling') return 'Rolling';
  const date = new Date(`${value}T00:00:00`);
  // Anything that isn't a plain YYYY-MM-DD (older free-text values) is shown as typed.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(!today || today.slice(0, 4) === value.slice(0, 4) ? {} : { year: 'numeric' }),
  });
}

/** The due date for a card. It stands out in its last week, until the job's been applied to. */
export function dueLabel(
  job: ParsedJob,
  today: string | null
): { text: string; soon: boolean } | null {
  if (!job.dueDate) return null;
  if (job.dueDate === 'rolling') return { text: 'Due: rolling', soon: false };
  const day = shortDate(job.dueDate, today);
  const time = new Date(`${job.dueDate}T00:00:00`).getTime();
  if (!today || Number.isNaN(time)) return { text: `Due ${day}`, soon: false };
  const daysLeft = Math.round((time - new Date(`${today}T00:00:00`).getTime()) / 864e5);
  if (daysLeft < 0) return { text: `Was due ${day}`, soon: false };
  return { text: `Due ${day}`, soon: daysLeft <= 7 && boardColumn(job.status) === 'Saved' };
}

/** Whether the job's page has been tried yet. Jobs typed in by hand never had one to read. */
export function pageTried(job: ParsedJob): boolean {
  return job.verified !== PAGE_WAITING && job.verified !== MANUAL;
}

/** Whether reading the job's page could still fill something in. */
export function canReadPage(job: ParsedJob): boolean {
  if (!job.link) return false;
  return !pageTried(job) || job.verified === PAGE_UNREAD || job.title === UNKNOWN_TITLE;
}

/** What goes where the job title would, for a link whose page didn't give one. */
export function missingTitle(job: ParsedJob): string {
  if (!job.link) return '';
  const hasDetails = shown(job.location) || shown(job.employmentType) || job.notes;
  return hasDetails ? 'No job title' : 'No details yet';
}
