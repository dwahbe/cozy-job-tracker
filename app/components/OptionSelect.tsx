'use client';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';

interface Option<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
  /** A colour class (.dropdown-*, .status-*): shows the option as a coloured pill. */
  color?: string;
}

interface OptionSelectProps<T extends string> {
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  label: string;
  disabled?: boolean;
  className?: string;
  contentClassName?: string;
}

// The select treats an empty value as "nothing chosen", so blank options go by this name inside it.
const BLANK = '__blank__';

/** A dropdown over a list of options, used the way a native <select> would be. */
export function OptionSelect<T extends string>({
  value,
  options,
  onChange,
  label,
  disabled,
  className,
  contentClassName,
}: OptionSelectProps<T>) {
  const chosen = options.find((option) => option.value === value);

  return (
    <Select
      value={value || BLANK}
      onValueChange={(next) => onChange((next === BLANK ? '' : next) as T)}
      disabled={disabled}
    >
      <SelectTrigger aria-label={label} className={className}>
        <SelectValue>{chosen?.label ?? (value || '—')}</SelectValue>
      </SelectTrigger>
      <SelectContent className={contentClassName}>
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value || BLANK}
            disabled={option.disabled}
            textValue={option.label}
          >
            {option.color ? (
              <span className={`inline-block rounded-md px-2 py-0.5 ${option.color}`}>
                {option.label}
              </span>
            ) : (
              option.label
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
