import Anthropic from '@anthropic-ai/sdk';

import { consumeScan, verifyToken } from './auth';
import { MEAL_SCHEMA, SYSTEM_PROMPT, parseAnalysis, toVisionResponse } from './analysis';

/**
 * Wait 'n Bite vision proxy.
 *
 * This exists for one reason: the model API key cannot ship inside the app.
 * Anything in the bundle can be extracted and spent by someone else, so the key
 * lives here and the app authenticates as its own user instead.
 *
 * Having a server also makes two other things honest:
 *  - the free-scan quota is counted in the database, where the client can't
 *    reset it;
 *  - Pro entitlement is checked before we spend money on inference.
 *
 * Deploy: `cd server && npm install && npx wrangler deploy`
 */

export interface Env {
  ANTHROPIC_API_KEY: string;
  SUPABASE_URL: string;
  /** Service-role key — server-only, never exposed to the app. */
  SUPABASE_SERVICE_KEY: string;
  /** Free AI scans per calendar month. */
  FREE_SCAN_LIMIT?: string;
  /** Comma-separated origins allowed to call this worker. */
  ALLOWED_ORIGINS?: string;
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') return cors(new Response(null, { status: 204 }), env, request);
    if (url.pathname === '/health') return cors(json({ ok: true }), env, request);
    if (url.pathname !== '/vision') return cors(json({ error: 'Not found' }, 404), env, request);
    if (request.method !== 'POST') return cors(json({ error: 'Method not allowed' }, 405), env, request);

    try {
      return cors(await handleVision(request, env), env, request);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unexpected error';
      // Never leak internals to the client; log for ourselves.
      console.error('[vision] failed', message);
      return cors(json({ error: 'Analysis failed' }, 500), env, request);
    }
  },
};

async function handleVision(request: Request, env: Env): Promise<Response> {
  // 1. Who is this? An unauthenticated request never reaches the model.
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Sign in to use AI scanning' }, 401);

  const user = await verifyToken(env, token);
  if (!user) return json({ error: 'Session expired' }, 401);

  // 2. Are they allowed another scan? Pro is unlimited; free users are metered
  //    in the database, atomically, before we spend anything.
  const limit = parseLimit(env.FREE_SCAN_LIMIT);
  if (!user.isPro) {
    const quota = await consumeScan(env, token, limit);
    if (!quota.allowed) {
      return json(
        { error: 'You’ve used your free scans this month', used: quota.used, limit: quota.limit },
        402,
      );
    }
  }

  // 3. Read the image.
  const form = await request.formData();
  const image = form.get('image');
  const hint = form.get('hint');
  // Workers' FormData yields File-like objects; duck-type rather than rely on a
  // global `File` constructor that isn't in the runtime's type surface.
  if (!isFileLike(image)) return json({ error: 'No image supplied' }, 400);

  const bytes = await image.arrayBuffer();
  if (bytes.byteLength > MAX_IMAGE_BYTES) {
    return json({ error: 'That photo is too large' }, 413);
  }

  const mediaType = mediaTypeOf(image);
  if (!mediaType) return json({ error: 'Unsupported image format' }, 415);

  // 4. Ask the model, constrained to the exact shape the app expects.
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

  const message = await client.messages.create({
    model: 'claude-opus-5',
    max_tokens: 4096,
    system: SYSTEM_PROMPT,
    tools: [MEAL_SCHEMA],
    tool_choice: { type: 'tool', name: 'report_meal' },
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: { type: 'base64', media_type: mediaType, data: toBase64(bytes) },
          },
          {
            type: 'text',
            text: typeof hint === 'string' && hint.trim()
              ? `Identify everything on the plate and estimate portions. The user says: ${hint.trim()}`
              : 'Identify everything on the plate and estimate portions.',
          },
        ],
      },
    ],
  });

  const toolUse = message.content.find((block) => block.type === 'tool_use');
  if (!toolUse || toolUse.type !== 'tool_use') {
    return json({ error: 'Could not read that photo' }, 422);
  }

  // Never forward model output to the app unchecked.
  const analysis = parseAnalysis(toolUse.input);
  if (!analysis) return json({ error: 'Could not read that photo' }, 422);

  return json(toVisionResponse(analysis));
}

/**
 * A misconfigured limit must not silently deny every free user, which is what
 * `Number('')` or `Number('five')` would do once NaN reached the comparison.
 */
function parseLimit(value: string | undefined, fallback = 5): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : fallback;
}

interface FileLike {
  type?: string;
  size?: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

function isFileLike(value: unknown): value is FileLike {
  return typeof (value as FileLike | null)?.arrayBuffer === 'function';
}

function mediaTypeOf(file: FileLike): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  const type = file.type?.toLowerCase() ?? '';
  if (type.includes('png')) return 'image/png';
  if (type.includes('webp')) return 'image/webp';
  if (type.includes('jpeg') || type.includes('jpg') || type === '') return 'image/jpeg';
  return null;
}

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  // Chunked so a large image doesn't blow the argument limit on spread.
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function cors(response: Response, env: Env, request: Request): Response {
  const allowed = (env.ALLOWED_ORIGINS ?? '*').split(',').map((o) => o.trim());
  const origin = request.headers.get('origin') ?? '';
  const value = allowed.includes('*') ? '*' : allowed.includes(origin) ? origin : '';

  const headers = new Headers(response.headers);
  if (value) headers.set('access-control-allow-origin', value);
  headers.set('access-control-allow-headers', 'authorization, content-type');
  headers.set('access-control-allow-methods', 'POST, OPTIONS');

  return new Response(response.body, { status: response.status, headers });
}
