'use client';

import { useState } from 'react';
import type { Column } from '@/lib/markdown';
import type { SortRule } from '@/lib/kv';
import { OptionSelect } from './OptionSelect';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';

export type { SortRule };

const DEFAULT_BUILTIN_FIELDS = [
  { id: 'parsedOn', label: 'Date added' },
  { id: 'dueDate', label: 'Due date' },
  { id: 'status', label: 'Status' },
  { id: 'title', label: 'Title' },
  { id: 'company', label: 'Company' },
  { id: 'location', label: 'Location' },
  { id: 'employmentType', label: 'Type' },
  { id: 'notes', label: 'Notes' },
];

const DIRECTIONS = [
  { value: 'asc', label: 'Ascending' },
  { value: 'desc', label: 'Descending' },
] as const;

interface SortBuilderProps {
  sorts: SortRule[];
  onSortsChange: (sorts: SortRule[]) => void;
  columns: Column[];
  builtinFields?: { id: string; label: string }[];
}

export function SortBuilder({
  sorts,
  onSortsChange,
  columns,
  builtinFields = DEFAULT_BUILTIN_FIELDS,
}: SortBuilderProps) {
  const [isOpen, setIsOpen] = useState(false);

  const allFields = [
    ...builtinFields,
    ...columns.map((c) => ({ id: `custom:${c.name}`, label: c.name })),
  ];

  const addSort = () => {
    const usedFields = new Set(sorts.map((s) => s.field));
    const available = allFields.find((f) => !usedFields.has(f.id));
    if (!available) return;
    onSortsChange([...sorts, { field: available.id, direction: 'asc' }]);
  };

  const removeSort = (index: number) => {
    onSortsChange(sorts.filter((_, i) => i !== index));
  };

  const updateSort = (index: number, update: Partial<SortRule>) => {
    onSortsChange(sorts.map((s, i) => (i === index ? { ...s, ...update } : s)));
  };

  const clearAll = () => {
    onSortsChange([]);
    setIsOpen(false);
  };

  const hasActiveSorts = sorts.length > 0;
  const canAddMore = sorts.length < allFields.length;

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger className={`sort-btn ${hasActiveSorts ? 'sort-btn-active' : ''}`}>
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M2 4h12M4 8h8M6 12h4"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
        <span className="sort-btn-label">Sort</span>
        {hasActiveSorts && <span className="sort-count">{sorts.length}</span>}
      </PopoverTrigger>

      <PopoverContent align="end" aria-label="Sort" className="sort-popover">
        {sorts.length === 0 ? (
          <div className="sort-empty">
            <p className="sort-empty-text">No sorts applied</p>
            <button onClick={addSort} className="sort-add-btn">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path
                  d="M6 2v8M2 6h8"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
              Add a sort
            </button>
          </div>
        ) : (
          <>
            <div className="sort-rules">
              {sorts.map((sort, index) => (
                <div key={index} className="sort-rule">
                  <span className="sort-rule-label">{index === 0 ? 'Sort by' : 'then'}</span>
                  <OptionSelect
                    label="Sort by"
                    value={sort.field}
                    options={allFields.map((f) => ({
                      value: f.id,
                      label: f.label,
                      disabled: sorts.some((s, i) => i !== index && s.field === f.id),
                    }))}
                    onChange={(field) => updateSort(index, { field })}
                    className="sort-field-select"
                  />
                  <OptionSelect
                    label="Order"
                    value={sort.direction}
                    options={DIRECTIONS}
                    onChange={(direction) => updateSort(index, { direction })}
                    className="sort-dir-select"
                  />
                  <button
                    onClick={() => removeSort(index)}
                    className="sort-remove-btn"
                    aria-label="Remove sort"
                  >
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                      <path
                        d="M3 3l6 6M9 3l-6 6"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
            <div className="sort-actions">
              {canAddMore ? (
                <button onClick={addSort} className="sort-add-btn">
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path
                      d="M6 2v8M2 6h8"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </svg>
                  Add a sort
                </button>
              ) : (
                <span />
              )}
              <button onClick={clearAll} className="sort-clear-btn">
                Delete sort{sorts.length > 1 ? 's' : ''}
              </button>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
