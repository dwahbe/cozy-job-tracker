'use client';

import { Suspense, lazy, useState } from 'react';
import { CalendarIcon } from 'lucide-react';
import { formatDateDisplay } from '@/lib/job-utils';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';

// The calendar is only fetched when someone reaches for a date.
const loadCalendar = () => import('./DayCalendar');
const preloadCalendar = () => {
  loadCalendar().catch(() => {});
};
// If it can't be fetched (offline, or a new version is out), say so here: letting the error out
// would take the whole page down.
const DayCalendar = lazy(() => loadCalendar().catch(() => ({ default: CalendarMissing })));

function CalendarMissing() {
  return (
    <p role="alert" className="w-[276px] p-4 text-sm">
      I couldn&apos;t load the calendar — reload the page and try again.
    </p>
  );
}

interface DueDatePickerProps {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  className?: string;
  /** Offer "Rolling basis" (no fixed date) under the calendar. */
  allowRolling?: boolean;
}

/** Picks a day, stored as YYYY-MM-DD (or "rolling", or empty). */
export function DueDatePicker({
  value,
  onChange,
  label,
  placeholder = '—',
  className = '',
  allowRolling = true,
}: DueDatePickerProps) {
  const [open, setOpen] = useState(false);
  const text = value ? formatDateDisplay(value) : placeholder;

  const choose = (next: string) => {
    setOpen(false);
    if (next !== value) onChange(next);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        onPointerEnter={preloadCalendar}
        onFocus={preloadCalendar}
        aria-label={`${label}: ${value ? text : 'not set'}`}
        className={`flex! cursor-pointer items-center justify-between gap-1.5 text-left ${className}`}
      >
        <span className="truncate">{text}</span>
        <CalendarIcon className="size-4 shrink-0 opacity-60" />
      </PopoverTrigger>
      <PopoverContent aria-label={label}>
        {/* The placeholder is the calendar's size, so the popover doesn't move once it loads. */}
        <Suspense fallback={<div className="h-80 w-[276px]" />}>
          <DayCalendar value={value} onPick={choose} />
        </Suspense>
        {(allowRolling || value) && (
          <div className="flex justify-between gap-2 border-t border-border p-2 text-sm font-medium">
            {allowRolling && (
              <button
                type="button"
                aria-pressed={value === 'rolling'}
                onClick={() => choose('rolling')}
                className="min-h-9 cursor-pointer rounded-lg px-2.5 hover:bg-accent-soft aria-pressed:bg-accent-soft aria-pressed:text-accent"
              >
                Rolling basis
              </button>
            )}
            {value && (
              <button
                type="button"
                onClick={() => choose('')}
                className="ml-auto min-h-9 cursor-pointer rounded-lg px-2.5 text-muted-2 hover:bg-accent-soft"
              >
                Clear
              </button>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
