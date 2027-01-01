import { verifySession } from '@/lib/dal';
import { getBoardOrDefault, getColumnOrder, pruneTrash } from '@/lib/kv';
import { withBoard } from '@/lib/api-auth';
import { ok, unchanged } from '@/lib/outcome';
import { JobBoard } from '@/app/components/JobBoard';
import { TrashButton } from '@/app/components/TrashButton';
import { RefreshOnFocus } from '@/app/components/RefreshOnFocus';

export const dynamic = 'force-dynamic';

export default async function BoardPage() {
  const { userId } = await verifySession();

  const board = await getBoardOrDefault(userId);

  // Persist the prune with a compare-and-set write so it can't clobber a concurrent edit.
  if (pruneTrash(board)) {
    await withBoard(userId, (fresh) => (pruneTrash(fresh) ? ok() : unchanged()), {
      revalidate: false,
    });
  }

  return (
    <main className="board-page">
      <RefreshOnFocus />
      <JobBoard
        title={board.title}
        jobs={board.jobs}
        columns={board.columns}
        columnOrder={getColumnOrder(board)}
        initialSorts={board.sortPreference ?? []}
      />
      <div className="board-width">
        <TrashButton count={board.trash?.length ?? 0} />
      </div>
    </main>
  );
}

export function generateMetadata() {
  return {
    title: 'My board - cozy job tracker',
    description: 'Your personal job board',
  };
}
