import type { Column, ParsedJob } from '@/lib/markdown';
import { dueLabel, jobName, missingTitle, shortDate, shown } from '@/lib/job-board';
import { dropdownColorClass } from '@/lib/dropdown-colors';

interface JobTileProps {
  job: ParsedJob;
  columns: Column[];
  today: string | null;
  reading: boolean;
  showNotes?: boolean;
}

/** What a job looks like as a card, in the board and grid views. */
export function JobTile({ job, columns, today, reading, showNotes }: JobTileProps) {
  const due = dueLabel(job, today);
  const name = jobName(job);
  const title = shown(job.title) || missingTitle(job);
  const facts = [shown(job.location), shown(job.employmentType)].filter(Boolean).join(' · ');
  const tags = columns.flatMap((column) => {
    const value = job.customFields[column.name];
    if (!value || (column.type === 'checkbox' && value !== 'Yes')) return [];
    let text = `${column.name}: ${column.type === 'date' ? shortDate(value, today) : value}`;
    if (column.type === 'checkbox') text = `✓ ${column.name}`;
    // A dropdown's own words say enough ("High"), unless it's a bare yes or no.
    else if (column.type === 'dropdown' && !/^(yes|no)$/i.test(value)) text = value;
    return [{ name: column.name, text, color: dropdownColorClass(column.optionColors?.[value]) }];
  });

  return (
    <>
      <span className="job-company">{name}</span>
      {reading ? (
        <>
          <span className="block">Reading the page…</span>
          <span className="job-reading" aria-hidden="true" />
        </>
      ) : (
        <>
          {/* Without a company, the title is already the heading. */}
          {title !== name && <span className="block">{title}</span>}
          {facts && <span className="job-facts">{facts}</span>}
          {showNotes && job.notes && <span className="job-facts">{job.notes}</span>}
          {due && <span className={`job-facts ${due.soon ? 'job-due-soon' : ''}`}>{due.text}</span>}
          {tags.length > 0 && (
            <span className="mt-2 flex flex-wrap gap-1">
              {tags.map((tag) => (
                <span key={tag.name} title={tag.name} className={`job-tag ${tag.color}`}>
                  {tag.text}
                </span>
              ))}
            </span>
          )}
        </>
      )}
    </>
  );
}
