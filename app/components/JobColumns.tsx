'use client';

import { useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { CollisionDetection, KeyboardCoordinateGetter } from '@dnd-kit/core';
import type { Column, ParsedJob } from '@/lib/markdown';
import { STATUS_OPTIONS, boardColumn, statusColor } from '@/lib/job-utils';
import { JobTile } from './JobTile';

interface JobColumnsProps {
  jobs: ParsedJob[];
  columns: Column[];
  today: string | null;
  openId: string | null;
  isSaving: (job: ParsedJob) => boolean;
  isReading: (job: ParsedJob) => boolean;
  onOpen: (jobId: string) => void;
  onMove: (job: ParsedJob, status: string) => void;
  onClear: (status: string, jobs: ParsedJob[]) => void;
}

/** The column under the cursor; for keyboard drags (no cursor), the one the card overlaps. */
const findColumn: CollisionDetection = (args) =>
  args.pointerCoordinates ? pointerWithin(args) : rectIntersection(args);

/** Left and right arrows jump a whole column. */
const nextColumn: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.code];
  if (!step) return;
  event.preventDefault();
  const at = STATUS_OPTIONS.indexOf(String(context.over?.id));
  const rect = context.droppableRects.get(STATUS_OPTIONS[at + step]);
  return rect ? { x: rect.left, y: currentCoordinates.y } : undefined;
};

export function JobColumns(props: JobColumnsProps) {
  const { jobs, columns, today, onMove } = props;
  const [dragging, setDragging] = useState<string | null>(null);
  const draggedJob = jobs.find((job) => job.id === dragging);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    // Hold briefly to drag, so a swipe still scrolls.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    // Space picks up and drops; Enter is left free to open the job.
    useSensor(KeyboardSensor, {
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
      coordinateGetter: nextColumn,
    })
  );

  return (
    <DndContext
      id="job-columns"
      sensors={sensors}
      collisionDetection={findColumn}
      onDragStart={({ active }) => setDragging(String(active.id))}
      onDragCancel={() => setDragging(null)}
      onDragEnd={({ over }) => {
        setDragging(null);
        if (draggedJob && over) onMove(draggedJob, String(over.id));
      }}
    >
      <div className="job-columns">
        {STATUS_OPTIONS.map((status) => (
          <StageColumn
            key={status}
            status={status}
            {...props}
            jobs={jobs.filter((job) => boardColumn(job.status) === status)}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>
        {draggedJob && (
          <div className="job-tile job-tile-lifted">
            <JobTile job={draggedJob} columns={columns} today={today} reading={false} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

function StageColumn({ status, jobs, onClear, ...rest }: JobColumnsProps & { status: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef}
      aria-label={status}
      className={`job-column ${isOver ? 'job-column-over' : ''}`}
    >
      <div className={`job-column-title ${statusColor(status)}`}>
        <h2>{status}</h2>
        <div className="flex items-center gap-1">
          {jobs.length > 0 && (
            <button
              type="button"
              onClick={() => onClear(status, jobs)}
              aria-label={`Clear ${status} column`}
              className="job-column-clear"
            >
              Clear
            </button>
          )}
          <span>{jobs.length}</span>
        </div>
      </div>
      <ul className="grid grid-cols-1 gap-2">
        {jobs.map((job) => (
          <DraggableTile key={job.id} job={job} {...rest} />
        ))}
      </ul>
    </section>
  );
}

type DraggableTileProps = Omit<JobColumnsProps, 'jobs' | 'onMove' | 'onClear'> & { job: ParsedJob };

function DraggableTile({
  job,
  columns,
  today,
  openId,
  isSaving,
  isReading,
  onOpen,
}: DraggableTileProps) {
  const saving = isSaving(job);
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({
    id: job.id,
    disabled: saving,
  });
  return (
    <li data-job={job.id}>
      <button
        ref={setNodeRef}
        type="button"
        {...attributes}
        {...listeners}
        disabled={saving}
        aria-pressed={undefined}
        aria-expanded={openId === job.id}
        onClick={() => onOpen(job.id)}
        className={`job-tile ${isDragging ? 'opacity-40' : ''}`}
      >
        <JobTile job={job} columns={columns} today={today} reading={isReading(job)} />
      </button>
    </li>
  );
}
