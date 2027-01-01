import { NextRequest, NextResponse } from 'next/server';
import { outcomeError, requireUserId, unauthorized, withBoard } from '@/lib/api-auth';
import { fetchPage } from '@/lib/fetchPage';
import { extractJob } from '@/lib/extractJob';
import { validateExtraction } from '@/lib/validateExtraction';
import { fillJobFromPage, markPageUnread } from '@/lib/job-updates';
import { getBoardOrDefault } from '@/lib/kv';
import { limited } from '@/lib/ratelimit';

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(request: NextRequest) {
  // For a saved job, notes that its page was tried, so the board doesn't keep trying it by itself.
  let markUnread: () => Promise<unknown> = async () => {};

  try {
    const userId = await requireUserId();
    if (!userId) return unauthorized();

    const blocked = await limited('parse', userId);
    if (blocked) return blocked;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    const { url, jobId } = body as { url?: unknown; jobId?: unknown };

    if (!url || typeof url !== 'string') {
      return NextResponse.json({ error: 'URL is required' }, { status: 400 });
    }

    // Validate URL format
    try {
      new URL(url);
    } catch {
      return NextResponse.json({ error: 'Invalid URL format' }, { status: 400 });
    }

    const savedJobId = typeof jobId === 'string' && jobId ? jobId : null;
    if (savedJobId) {
      // Fetching a page for a job that's been removed would be for nothing.
      const board = await getBoardOrDefault(userId);
      if (!board.jobs.some((job) => job.id === savedJobId)) {
        return NextResponse.json({ error: 'Job not found' }, { status: 404 });
      }
      markUnread = () => withBoard(userId, (fresh) => markPageUnread(fresh, savedJobId));
    }

    // Fetch the page
    const pageResult = await fetchPage(url);

    const shouldFailFast =
      !!pageResult.fetchError &&
      (pageResult.text.length === 0 ||
        pageResult.errorType === 'bot_protection' ||
        pageResult.errorType === 'http_error' ||
        pageResult.errorType === 'network_error');

    if (shouldFailFast) {
      await markUnread();
      return NextResponse.json(
        {
          error: pageResult.fetchError,
          errorType: pageResult.errorType,
          finalUrl: pageResult.finalUrl,
          fetchedAt: pageResult.fetchedAt,
        },
        { status: 422 }
      );
    }

    // Extract job data using OpenAI
    const extraction = await extractJob(
      pageResult.text,
      pageResult.title,
      pageResult.finalUrl,
      pageResult.structured
    );

    // Validate the extraction against source text
    const validatedJob = validateExtraction(
      extraction,
      pageResult.text,
      pageResult.fetchedAt,
      pageResult.finalUrl
    );

    // For a job that's already saved, write the details here rather than from the browser, so
    // they still land if the tab was closed while the page was being read.
    if (savedJobId) {
      const filled = await withBoard(userId, (board) =>
        fillJobFromPage(board, savedJobId, validatedJob, url)
      );
      if (!filled.ok) return outcomeError(filled);
      return NextResponse.json({ savedJob: filled.value });
    }

    return NextResponse.json({
      job: validatedJob,
      fetchWarning: pageResult.fetchError,
    });
  } catch (error) {
    console.error('Parse job error:', error);
    await markUnread().catch(() => {});
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to parse job' },
      { status: 500 }
    );
  }
}
