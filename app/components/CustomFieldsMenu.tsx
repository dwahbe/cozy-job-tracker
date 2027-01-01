'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';
import type { Column } from '@/lib/markdown';
import { ColumnManager, useFieldForm } from './ColumnManager';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';

interface CustomFieldsMenuProps {
  columns: Column[];
  label: string;
  /** Go straight to the form for a new field, and close once it's added. */
  addOnly?: boolean;
  className?: string;
  children: ReactNode;
}

/** A button that opens the custom fields editor. */
export function CustomFieldsMenu({
  columns,
  label,
  addOnly = false,
  className,
  children,
}: CustomFieldsMenuProps) {
  const [open, setOpen] = useState(false);
  const form = useFieldForm();

  const changeOpen = (next: boolean) => {
    // Picks up where they left off; otherwise starts on the form or the list, whichever fits.
    if (next && !form.editing) form.setIsAdding(form.hasDraft || addOnly || columns.length === 0);
    setOpen(next);
  };

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger className={className} title={label} aria-label={label}>
        {children}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={label}
        className="max-h-(--radix-popover-content-available-height) w-[min(26rem,calc(100vw-16px))] overflow-y-auto p-4"
      >
        <ColumnManager
          columns={columns}
          form={form}
          onAdded={addOnly ? () => setOpen(false) : undefined}
        />
      </PopoverContent>
    </Popover>
  );
}
