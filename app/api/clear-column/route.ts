import { NextRequest, NextResponse } from 'next/server';
import { outcomeError, requireUserId, unauthorized, withBoard } from '@/lib/api-auth';
import { ok, unchanged } from '@/lib/outcome';
import { STATUS_OPTIONS, boardColumn } from '@/lib/job-utils';
import type { Job, TrashedJob } from '@/lib/kv';

export const runtime = 'nodejs';

/**
 * Move the given jobs from one board column to trash. The client sends the ids it was showing, so
 * jobs hidden by a search or added since the page loaded are never swept up; jobs that have moved
 * to another column in the meantime are left alone. Returns the ids that were actually trashed.
 */
export async function POST(request: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) return unauthorized();

    const body = await request.json().catch(() => null);
    const { status, jobIds } = (body ?? {}) as { status?: unknown; jobIds?: unknown };
    if (typeof status !== 'string' || !STATUS_OPTIONS.includes(status)) {
      return NextResponse.json({ error: 'A valid status is required' }, { status: 400 });
    }
    if (
      !Array.isArray(jobIds) ||
      jobIds.length === 0 ||
      !jobIds.every((id) => typeof id === 'string')
    ) {
      return NextResponse.json({ error: 'jobIds is required' }, { status: 400 });
    }
    const requested = new Set<string>(jobIds);

    const result = await withBoard<string[]>(userId, (board) => {
      const deletedAt = new Date().toISOString();
      const kept: Job[] = [];
      const trashed: TrashedJob[] = [];
      for (const job of board.jobs) {
        if (requested.has(job.id) && boardColumn(job.status) === status) {
          trashed.push({ ...job, deletedAt });
        } else {
          kept.push(job);
        }
      }
      if (trashed.length === 0) return unchanged<string[]>([]);

      board.jobs = kept;
      board.trash = [...trashed, ...(board.trash ?? [])];
      return ok(trashed.map((job) => job.id));
    });
    if (!result.ok) return outcomeError(result);

    return NextResponse.json({ success: true, jobIds: result.value });
  } catch (error) {
    console.error('Clear column error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to clear column' },
      { status: 500 }
    );
  }
}
