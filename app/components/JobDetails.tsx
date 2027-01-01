'use client';

import type { Column, ParsedJob } from '@/lib/markdown';
import { MANUAL, formatDateDisplay, toHref } from '@/lib/job-utils';
import { pageTried, shown } from '@/lib/job-board';
import { dropdownColorClass, dropdownOptions } from '@/lib/dropdown-colors';
import { CUSTOM_TEXT_MAX, LINK_MAX, NOTES_MAX, TEXT_FIELD_MAX } from '@/lib/limits';
import { DueDatePicker } from './DueDatePicker';
import { TextField } from './JobField';
import { OptionSelect } from './OptionSelect';

interface JobDetailsProps {
  job: ParsedJob;
  columns: Column[];
  focusTitle: boolean;
  onSave: (field: string, value: string) => Promise<boolean>;
  /** Only offered while the page could still fill something in. */
  onReadAgain?: () => void;
  onDelete: () => void;
}

export function JobDetails({
  job,
  columns,
  focusTitle,
  onSave,
  onReadAgain,
  onDelete,
}: JobDetailsProps) {
  const empty = job.link && !onReadAgain ? 'Not on the page' : '';
  const save = (field: string) => (value: string) => onSave(field, value);

  return (
    <div className="job-details">
      <TextField
        label="Job"
        value={shown(job.title)}
        onSave={save('Title')}
        maxLength={TEXT_FIELD_MAX}
        required
        autoFocus={focusTitle}
        className="col-span-2"
      />
      <TextField
        label="Company"
        value={shown(job.company)}
        onSave={save('Company')}
        maxLength={TEXT_FIELD_MAX}
        required
        className="col-span-2"
      />
      <TextField
        label="Location"
        value={shown(job.location)}
        onSave={save('Location')}
        maxLength={TEXT_FIELD_MAX}
        placeholder={empty}
      />
      <TextField
        label="Type"
        value={shown(job.employmentType)}
        onSave={save('Employment Type')}
        maxLength={TEXT_FIELD_MAX}
        placeholder={empty}
      />
      <div className="job-field col-span-2">
        Due date
        <DueDatePicker
          label="Due date"
          value={job.dueDate}
          onChange={save('Due Date')}
          className="job-input"
        />
      </div>
      <TextField
        label="Link"
        value={job.link}
        onSave={save('Link')}
        maxLength={LINK_MAX}
        placeholder="https://..."
        className="col-span-2"
      />
      <TextField
        label="Salary / notes"
        value={job.notes}
        onSave={save('Notes')}
        maxLength={NOTES_MAX}
        placeholder={empty}
        multiline
        className="col-span-2"
      />

      {columns.map((column) => {
        const value = job.customFields[column.name] ?? '';
        switch (column.type) {
          case 'checkbox':
            return (
              <label key={column.name} className="job-field">
                {column.name}
                <span className="flex min-h-11 items-center">
                  <input
                    type="checkbox"
                    checked={value === 'Yes'}
                    onChange={(event) => onSave(column.name, event.target.checked ? 'Yes' : 'No')}
                    className="size-6 accent-accent"
                  />
                </span>
              </label>
            );
          case 'dropdown':
            return (
              <div key={column.name} className="job-field">
                {column.name}
                {/* A value whose option was since removed still shows on the button. */}
                <OptionSelect
                  label={column.name}
                  value={value}
                  options={dropdownOptions(column)}
                  onChange={save(column.name)}
                  className={`job-input ${dropdownColorClass(column.optionColors?.[value])}`}
                />
              </div>
            );
          case 'date':
            return (
              <div key={column.name} className="job-field col-span-2">
                {column.name}
                <DueDatePicker
                  label={column.name}
                  value={value}
                  onChange={save(column.name)}
                  className="job-input"
                />
              </div>
            );
          default:
            return (
              <TextField
                key={column.name}
                label={column.name}
                value={value}
                onSave={save(column.name)}
                maxLength={CUSTOM_TEXT_MAX}
              />
            );
        }
      })}

      <div className="job-actions">
        {job.link && (
          <a href={toHref(job.link)} target="_blank" rel="noopener noreferrer">
            Open the posting
          </a>
        )}
        {onReadAgain && (
          <button type="button" onClick={onReadAgain}>
            {pageTried(job) ? 'Read the page again' : 'Read the page'}
          </button>
        )}
        <button type="button" onClick={onDelete}>
          Delete
        </button>
      </div>
      <p className="col-span-full text-sm text-(--ink-soft)">
        Added {formatDateDisplay(job.parsedOn)}
        {/* Verified: the page backed up the title and company. Typed-in jobs have no page. */}
        {job.verified !== MANUAL && (job.verified === 'Yes' ? ' · ✓ Verified' : ' · ⚠ Partial')}
      </p>
    </div>
  );
}
