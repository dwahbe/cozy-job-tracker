'use client';

import { format, isValid, parse } from 'date-fns';
import { Calendar } from './ui/calendar';

const ISO_DAY = 'yyyy-MM-dd';

interface DayCalendarProps {
  value: string;
  onPick: (day: string) => void;
}

/** The calendar inside DueDatePicker. Loaded on demand: import it lazily. */
export default function DayCalendar({ value, onPick }: DayCalendarProps) {
  const parsed = parse(value, ISO_DAY, new Date());
  const selected = isValid(parsed) ? parsed : undefined;

  return (
    <Calendar
      mode="single"
      autoFocus
      selected={selected}
      defaultMonth={selected}
      // Picking the chosen day again reports undefined; keep it rather than clearing.
      onSelect={(day) => onPick(day ? format(day, ISO_DAY) : value)}
    />
  );
}
