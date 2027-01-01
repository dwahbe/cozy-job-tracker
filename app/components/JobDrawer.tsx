'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { Column, ParsedJob } from '@/lib/markdown';
import { UNKNOWN_TITLE } from '@/lib/job-utils';
import { canReadPage, jobName, pageTried } from '@/lib/job-board';
import { JobDetails } from './JobDetails';
import { StageTrack } from './StageTrack';

interface JobDrawerProps {
  job: ParsedJob;
  columns: Column[];
  focusTitle: boolean;
  onClose: () => void;
  onMove: (status: string) => void;
  onSave: (field: string, value: string) => Promise<boolean>;
  onReadAgain: () => void;
  onDelete: () => void;
}

/**
 * An open job beside the board or grid. The table edits in place, so there it only opens for a job
 * whose details still need filling in. Not modal, so the jobs behind it stay usable. Render with
 * key={job.id}.
 */
export function JobDrawer({
  job,
  columns,
  focusTitle,
  onClose,
  onMove,
  onSave,
  onReadAgain,
  onDelete,
}: JobDrawerProps) {
  const drawerRef = useRef<HTMLElement>(null);
  const name = jobName(job);
  const nothingFound = job.title === UNKNOWN_TITLE && job.link !== '' && pageTried(job);

  // Take focus on opening, unless they're in the middle of typing somewhere.
  useEffect(() => {
    if (!document.activeElement?.matches('input, textarea, select')) {
      drawerRef.current?.focus({ preventScroll: true });
    }
  }, []);

  const jobId = job.id;
  const close = useCallback(() => {
    // Leaving a field is what saves it, so leave it before the drawer goes.
    (document.activeElement as HTMLElement | null)?.blur();
    onClose();
    document.querySelector<HTMLElement>(`[data-job="${jobId}"] button`)?.focus();
  }, [jobId, onClose]);

  return (
    <aside
      ref={drawerRef}
      role="dialog"
      aria-label={name}
      tabIndex={-1}
      onKeyDown={(event) => {
        // An open menu or calendar takes Escape first.
        if (event.key === 'Escape' && !event.defaultPrevented) close();
      }}
      className="job-drawer"
    >
      <div className="flex items-start justify-between gap-4">
        <h2 className="job-company py-2">{name}</h2>
        <button type="button" onClick={close} className="job-drawer-close">
          Close
        </button>
      </div>
      <StageTrack name={name} status={job.status} onMove={onMove} />
      {nothingFound && (
        <p className="mb-4">
          I couldn&apos;t get the details from this page, but the link is saved. Fill in what you
          know.
        </p>
      )}
      <JobDetails
        job={job}
        columns={columns}
        focusTitle={focusTitle}
        onSave={onSave}
        onReadAgain={canReadPage(job) ? onReadAgain : undefined}
        onDelete={onDelete}
      />
    </aside>
  );
}
