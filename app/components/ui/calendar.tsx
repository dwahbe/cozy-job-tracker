'use client';

// From shadcn/ui, restyled with this app's colours and trimmed to picking a single day.
import { cn } from 'cn';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { DayPicker } from 'react-day-picker';

const NAV_BUTTON =
  'grid size-9 cursor-pointer place-items-center rounded-lg hover:bg-accent-soft aria-disabled:opacity-40';

export function Calendar({ className, ...props }: React.ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      showOutsideDays
      className={cn('w-fit p-3', className)}
      classNames={{
        months: 'relative',
        nav: 'absolute inset-x-0 top-0 flex justify-between',
        button_previous: NAV_BUTTON,
        button_next: NAV_BUTTON,
        month_caption: 'flex h-9 items-center justify-center text-sm font-bold',
        month_grid: 'mt-2 border-collapse',
        weekday: 'size-9 text-xs font-medium text-muted-2',
        day: 'p-0 text-center text-sm',
        day_button:
          'size-9 cursor-pointer rounded-lg font-medium hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent',
        today: '[&>button]:font-extrabold [&>button]:text-accent',
        outside: 'text-muted-3',
        selected:
          '[&>button]:bg-accent [&>button]:font-bold [&>button]:text-white! [&>button]:hover:bg-accent',
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === 'left' ? (
            <ChevronLeftIcon className="size-4" />
          ) : (
            <ChevronRightIcon className="size-4" />
          ),
      }}
      {...props}
    />
  );
}
