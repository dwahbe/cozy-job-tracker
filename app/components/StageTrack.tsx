import { STATUS_OPTIONS, boardColumn, statusColor } from '@/lib/job-utils';

interface StageTrackProps {
  name: string;
  status: string;
  disabled?: boolean;
  onMove: (status: string) => void;
}

/** The five stages in a line; click one to move the job there. */
export function StageTrack({ name, status, disabled, onMove }: StageTrackProps) {
  const at = STATUS_OPTIONS.indexOf(boardColumn(status));

  return (
    <div className="stage-grid stage-track" role="group" aria-label={`Where ${name} is at`}>
      {STATUS_OPTIONS.map((stage, i) => (
        <button
          key={stage}
          type="button"
          disabled={disabled}
          aria-label={stage}
          aria-pressed={i === at}
          onClick={() => onMove(stage)}
          className={`stage-step ${status !== 'Rejected' && i < at ? 'stage-step-past' : ''}`}
        >
          <span className={i === at ? statusColor(stage) : undefined}>{stage}</span>
        </button>
      ))}
    </div>
  );
}
