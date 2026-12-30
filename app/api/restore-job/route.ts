import { NextRequest, NextResponse } from 'next/server';
import { outcomeError, requireUserId, unauthorized, withBoard } from '@/lib/api-auth';
import { fail, ok } from '@/lib/outcome';

export const runtime = 'nodejs';

/** Restore one job (`jobId`) or several at once (`jobIds`, used to undo clearing a column). */
export async function POST(request: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) return unauthorized();

    const body = await request.json().catch(() => null);
    const { jobId, jobIds } = (body ?? {}) as { jobId?: unknown; jobIds?: unknown };
    const ids: unknown[] = Array.isArray(jobIds) ? jobIds : [jobId];
    if (ids.length === 0 || !ids.every((id) => typeof id === 'string' && id)) {
      return NextResponse.json({ error: 'jobId or jobIds is required' }, { status: 400 });
    }
    const requested = new Set(ids);

    const result = await withBoard(userId, (board) => {
      if (!board.trash || board.trash.length === 0) return fail(404, 'Trash is empty');

      const restored = board.trash.filter((j) => requested.has(j.id));
      if (restored.length === 0) return fail(404, 'Job not found in trash');

      board.trash = board.trash.filter((j) => !requested.has(j.id));
      board.jobs.unshift(...restored.map(({ deletedAt: _, ...job }) => job));
      return ok();
    });
    if (!result.ok) return outcomeError(result);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Restore job error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to restore job' },
      { status: 500 }
    );
  }
}
