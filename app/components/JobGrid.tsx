import type { Column, ParsedJob } from '@/lib/markdown';
import { STAGE_OPTIONS, jobName } from '@/lib/job-board';
import { statusColor } from '@/lib/job-utils';
import { JobTile } from './JobTile';
import { OptionSelect } from './OptionSelect';

interface JobGridProps {
  jobs: ParsedJob[];
  columns: Column[];
  today: string | null;
  openId: string | null;
  isSaving: (job: ParsedJob) => boolean;
  isReading: (job: ParsedJob) => boolean;
  onOpen: (jobId: string) => void;
  onMove: (job: ParsedJob, status: string) => void;
}

/** Every job as a card. Click one to open it; its stage can be changed right on the card. */
export function JobGrid({
  jobs,
  columns,
  today,
  openId,
  isSaving,
  isReading,
  onOpen,
  onMove,
}: JobGridProps) {
  return (
    <ul className="job-grid">
      {jobs.map((job) => (
        <li key={job.id} data-job={job.id} className="job-tile">
          <button
            type="button"
            disabled={isSaving(job)}
            aria-expanded={openId === job.id}
            onClick={() => onOpen(job.id)}
            className="job-tile-open"
          >
            <JobTile job={job} columns={columns} today={today} reading={isReading(job)} showNotes />
          </button>
          <OptionSelect
            label={`Where ${jobName(job)} is at`}
            value={job.status}
            options={STAGE_OPTIONS}
            disabled={isSaving(job)}
            onChange={(status) => onMove(job, status)}
            className={`job-stage-select ${statusColor(job.status)}`}
            contentClassName="stage-options"
          />
        </li>
      ))}
    </ul>
  );
}
