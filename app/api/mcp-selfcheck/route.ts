// TEMPORARY, preview only: runs an MCP handshake in-process with a dummy identity.
// Calls initialize and tools/list only, so no board data is read. Removed before merge.
import { createMcpHandler, withMcpAuth } from 'mcp-handler';
import { toolDefinitions } from '../[transport]/tools';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const handler = withMcpAuth(
  createMcpHandler(
    (server) => {
      for (const tool of toolDefinitions) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (server as any).registerTool(tool.name, tool.config, tool.handler);
      }
    },
    { serverInfo: { name: 'cozy-job-tracker', version: '0.1.0' } },
    { basePath: '/api', disableSse: true }
  ),
  async (_req, t) =>
    t === 'selfcheck' ? { token: t, clientId: 'selfcheck', scopes: ['board:read'] } : undefined,
  { required: true }
);

async function call(method: string, params: unknown) {
  const req = new Request('https://selfcheck.invalid/api/mcp', {
    method: 'POST',
    headers: {
      authorization: 'Bearer selfcheck',
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      handler(req).then(async (res) => {
        const text = await res.text();
        const line = text.split('\n').find((l) => l.startsWith('data:'));
        const body = JSON.parse(line ? line.slice(5) : text);
        return {
          status: res.status,
          error: body.error?.message,
          server: body.result?.serverInfo,
          protocol: body.result?.protocolVersion,
          tools: body.result?.tools?.map((t: { name: string }) => t.name),
        };
      }),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve({ status: 0, error: 'no answer within 8s' }), 8000);
      }),
    ]);
  } catch (e) {
    return { status: 0, error: String(e) };
  } finally {
    clearTimeout(timer);
  }
}

export async function GET() {
  if (process.env.VERCEL_ENV !== 'preview') return new Response('Not found', { status: 404 });
  const initialize = await call('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'selfcheck', version: '0' },
  });
  const toolsList = await call('tools/list', {});
  return Response.json({ sha: process.env.VERCEL_GIT_COMMIT_SHA, initialize, toolsList });
}
