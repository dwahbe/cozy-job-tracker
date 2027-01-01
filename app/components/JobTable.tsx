'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import type { Column, ParsedJob } from '@/lib/markdown';
import { CUSTOM_TEXT_MAX } from '@/lib/limits';
import { dropdownColorClass, dropdownOptions } from '@/lib/dropdown-colors';
import { STAGE_OPTIONS, jobName, missingTitle, shown } from '@/lib/job-board';
import { statusColor, toHref } from '@/lib/job-utils';
import { AutoHeightTextarea, SortableHeader } from './BoardTable';
import { CustomFieldsMenu } from './CustomFieldsMenu';
import { DueDatePicker } from './DueDatePicker';
import { DraftInput } from './JobField';
import { OptionSelect } from './OptionSelect';
import { showToast } from './Toast';

const BUILTIN_COLUMNS: Record<string, { label: string; name: string }> = {
  _title: { label: 'Title / Link', name: 'title' },
  _company: { label: 'Company', name: 'company' },
  _location: { label: 'Location', name: 'location' },
  _type: { label: 'Type', name: 'type' },
  _dueDate: { label: 'Due date', name: 'due' },
  _notes: { label: 'Salary / notes', name: 'notes' },
  _status: { label: 'Status', name: 'status' },
};

interface JobTableProps {
  jobs: ParsedJob[];
  columns: Column[];
  columnOrder: string[];
  highlightIds: string[];
  isSaving: (job: ParsedJob) => boolean;
  isReading: (job: ParsedJob) => boolean;
  onSave: (job: ParsedJob, fields: Record<string, string>) => Promise<boolean>;
  onMove: (job: ParsedJob, status: string) => void;
  onDelete: (job: ParsedJob) => void;
}

/** Every job as a row, edited in place. Drag the headings to rearrange the columns. */
export function JobTable({ jobs, columns, columnOrder, highlightIds, ...actions }: JobTableProps) {
  const { isSaving, onDelete } = actions;
  const router = useRouter();
  const [localOrder, setLocalOrder] = useState(columnOrder);

  useEffect(() => {
    setLocalOrder(columnOrder);
  }, [columnOrder]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = async ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const newOrder = arrayMove(
      localOrder,
      localOrder.indexOf(String(active.id)),
      localOrder.indexOf(String(over.id))
    );
    setLocalOrder(newOrder);
    try {
      const response = await fetch('/api/reorder-columns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ columnOrder: newOrder }),
      });
      if (!response.ok) throw new Error(`reorder-columns ${response.status}`);
      router.refresh();
    } catch (err) {
      console.error('Column order save failed:', err);
      showToast("Couldn't save the column order — please try again.");
      setLocalOrder(columnOrder);
    }
  };

  return (
    <DndContext
      id="job-table"
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <div className="table-wrapper">
        <table className="job-table">
          <thead>
            <tr>
              <SortableContext items={localOrder} strategy={horizontalListSortingStrategy}>
                {localOrder.map((id) => (
                  <SortableHeader
                    key={id}
                    id={id}
                    className={`th-${BUILTIN_COLUMNS[id]?.name ?? 'custom'}`}
                  >
                    {BUILTIN_COLUMNS[id]?.label ?? id}
                  </SortableHeader>
                ))}
              </SortableContext>
              <th className="th-date">Added</th>
              <th className="th-actions">
                <CustomFieldsMenu
                  columns={columns}
                  label="Add custom field"
                  addOnly
                  className="add-field-btn"
                >
                  <PlusIcon className="size-4" />
                </CustomFieldsMenu>
              </th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => (
              <tr
                key={job.id}
                data-job={job.id}
                inert={isSaving(job)}
                className={highlightIds.includes(job.id) ? 'row-highlight' : undefined}
              >
                {localOrder.map((id) => (
                  <td key={id} className={`td-${BUILTIN_COLUMNS[id]?.name ?? 'custom'}`}>
                    <JobCell
                      id={id}
                      job={job}
                      column={columns.find((column) => column.name === id)}
                      {...actions}
                    />
                  </td>
                ))}
                <td className="td-date">
                  <span className="date-text">{job.parsedOn}</span>
                </td>
                <td className="td-actions">
                  <button
                    type="button"
                    onClick={() => onDelete(job)}
                    className="delete-btn"
                    title="Move to trash"
                    aria-label={`Move ${jobName(job)} to trash`}
                  >
                    <Trash2Icon className="size-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </DndContext>
  );
}

type JobCellProps = Pick<JobTableProps, 'isReading' | 'onSave' | 'onMove'> & {
  id: string;
  job: ParsedJob;
  column?: Column;
};

function JobCell({ id, job, column, isReading, onSave, onMove }: JobCellProps) {
  const save = (field: string) => (value: string) => onSave(job, { [field]: value });

  switch (id) {
    case '_title':
      return isReading(job) ? (
        <>
          Reading the page…
          <span className="job-reading" aria-hidden="true" />
        </>
      ) : (
        <TitleCell job={job} onSave={(fields) => onSave(job, fields)} />
      );
    case '_company':
      return <TextCell label="Company" value={shown(job.company)} onSave={save('Company')} />;
    case '_location':
      return <TextCell label="Location" value={shown(job.location)} onSave={save('Location')} />;
    case '_type':
      return (
        <TextCell label="Type" value={shown(job.employmentType)} onSave={save('Employment Type')} />
      );
    case '_notes':
      return (
        <TextCell
          label="Salary / notes"
          value={job.notes}
          onSave={save('Notes')}
          className="notes-text"
        />
      );
    case '_dueDate':
      return (
        <DueDatePicker
          label="Due date"
          value={job.dueDate}
          onChange={save('Due Date')}
          className={`table-date ${job.dueDate ? '' : 'text-muted-3'}`}
        />
      );
    case '_status':
      return (
        <OptionSelect
          label="Status"
          value={job.status}
          options={STAGE_OPTIONS}
          onChange={(status) => onMove(job, status)}
          className={`board-select ${statusColor(job.status)}`}
          contentClassName="stage-options"
        />
      );
  }

  if (!column) return '—';
  const value = job.customFields[column.name] ?? '';
  switch (column.type) {
    case 'checkbox':
      return (
        <input
          type="checkbox"
          checked={value === 'Yes'}
          onChange={(event) => onSave(job, { [column.name]: event.target.checked ? 'Yes' : 'No' })}
          className="table-checkbox"
          aria-label={column.name}
        />
      );
    case 'dropdown':
      return (
        <OptionSelect
          label={column.name}
          value={value}
          options={dropdownOptions(column)}
          onChange={save(column.name)}
          className={`board-select ${dropdownColorClass(column.optionColors?.[value])}`}
        />
      );
    case 'date':
      return (
        <DueDatePicker
          label={column.name}
          value={value}
          onChange={save(column.name)}
          className={`table-date ${value ? '' : 'text-muted-3'}`}
        />
      );
    default:
      return (
        <DraftInput
          label={column.name}
          value={value}
          onSave={save(column.name)}
          maxLength={CUSTOM_TEXT_MAX}
          className="table-input"
        />
      );
  }
}

interface TextCellProps {
  label: string;
  value: string;
  onSave: (value: string) => void;
  className?: string;
}

/** Text that turns into an editor when clicked. Enter or leaving it saves; Escape doesn't. */
function TextCell({ label, value, onSave, className = '' }: TextCellProps) {
  const [draft, setDraft] = useState<string | null>(null);

  if (draft !== null) {
    const finish = () => {
      setDraft(null);
      if (draft !== value) onSave(draft);
    };
    return (
      <AutoHeightTextarea
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={finish}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            finish();
          } else if (event.key === 'Escape') setDraft(null);
        }}
        className="inline-edit"
        autoFocus
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => setDraft(value)}
      aria-label={`${label}: ${value || 'not set'}. Edit`}
      className={`-mx-1 cursor-pointer rounded px-1 text-left transition-colors hover:bg-black/5 ${value ? '' : 'text-muted-3'} ${className}`}
    >
      {value || '—'}
    </button>
  );
}

interface TitleCellProps {
  job: ParsedJob;
  onSave: (fields: Record<string, string>) => void;
}

/** The title opens the posting, so editing it and its link has a button of its own. */
function TitleCell({ job, onSave }: TitleCellProps) {
  const [draft, setDraft] = useState<{ title: string; link: string } | null>(null);
  const title = shown(job.title);

  if (draft) {
    const finish = () => {
      setDraft(null);
      const fields: Record<string, string> = {};
      if (draft.title !== title) fields.Title = draft.title;
      if (draft.link !== job.link) fields.Link = draft.link;
      if (Object.keys(fields).length > 0) onSave(fields);
    };
    const onKeyDown = (event: React.KeyboardEvent) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        finish();
      } else if (event.key === 'Escape') setDraft(null);
    };
    return (
      <div
        className="flex flex-col gap-1.5"
        onBlur={(event) => {
          // Moving between the two boxes isn't finishing.
          if (!event.currentTarget.contains(event.relatedTarget)) finish();
        }}
      >
        <AutoHeightTextarea
          value={draft.title}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          onKeyDown={onKeyDown}
          className="inline-edit"
          autoFocus
        />
        <input
          type="text"
          value={draft.link}
          onChange={(event) => setDraft({ ...draft, link: event.target.value })}
          onKeyDown={onKeyDown}
          placeholder="https://..."
          aria-label="Link"
          className="inline-edit w-full text-xs"
        />
      </div>
    );
  }

  const text = title || missingTitle(job) || '—';
  return (
    <div className="group/cell flex items-center gap-1.5">
      {job.link ? (
        <a href={toHref(job.link)} target="_blank" rel="noopener noreferrer" className="job-link">
          {text}
        </a>
      ) : (
        <span>{text}</span>
      )}
      <button
        type="button"
        onClick={() => setDraft({ title, link: job.link })}
        className="cursor-pointer rounded p-1 text-muted-3 opacity-0 transition-opacity group-hover/cell:opacity-100 hover:bg-black/5 focus-visible:opacity-100 pointer-coarse:opacity-100"
        aria-label="Edit title and link"
        title="Edit title & link"
      >
        <PencilIcon className="size-3" />
      </button>
    </div>
  );
}
