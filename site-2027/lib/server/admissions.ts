import { createHmac, randomUUID } from 'node:crypto';
import { link, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { Answers, Attribution, Locale } from '../application';

type Schema = Pick<typeof import('../application'), 'validateAnswers' | 'normalizeAnswers' | 'normalizeAttribution'>;
type Application = { id: string; locale: Locale; answers: Answers; attribution: Attribution };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const limit = 64 * 1024;

function reply(status: number, extra: object = {}) {
  return Response.json({ ok: status === 200, ...extra }, { status, headers: { 'Cache-Control': 'no-store' } });
}

// Enforce the limit on the bytes actually received, including chunked requests.
async function readBody(request: Request) {
  if (Number(request.headers.get('content-length')) > limit) return reply(413);
  const reader = request.body?.getReader();
  if (!reader) return reply(400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return reply(413);
      }
      chunks.push(value);
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    return reply(400);
  }
}

// Dev has no integrations. Atomically link the completed file so concurrent
// retries can only ever see one complete submission, never a partial write.
async function preview(application: Application) {
  const dir = process.env.MIRAI_PREVIEW_DIR || join(homedir(), 'Library/Application Support/Mirai/residency-2027');
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const temp = join(dir, randomUUID() + '.tmp');
  const path = join(dir, application.id + '.json');
  const row = { ...application, cohort: '2027-04', created_at: new Date().toISOString() };
  try {
    await writeFile(temp, JSON.stringify(row, null, 2), { flag: 'wx', mode: 0o600 });
    await link(temp, path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    const existing = JSON.parse(await readFile(path, 'utf8'));
    if (JSON.stringify(existing.answers) !== JSON.stringify(application.answers)) return reply(409);
  } finally {
    await unlink(temp).catch(() => {});
  }
  return reply(200, { local: true });
}

const liveHost = 'amhqxzdttenhudslwizu.supabase.co';

// Config errors can reach the build log. Never include a supplied value in them.
function storageConfig() {
  const target = process.env.VERCEL_ENV;
  const endpoint = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (target === 'production') {
    const origin = 'https://' + liveHost;
    if (endpoint !== origin && endpoint !== origin + '/') {
      throw new Error('Production admissions require the Mirai 2027 SUPABASE_URL. See ADMISSIONS.md.');
    }
    if (!key || !/^sb_secret_[a-zA-Z0-9_-]{20,}$/.test(key)) {
      throw new Error('Production admissions require a server-only SUPABASE_SECRET_KEY. See ADMISSIONS.md.');
    }
  }
  const url = new URL(endpoint || '');
  if (target === 'preview' && url.hostname.replace(/\.$/, '') === liveHost) {
    throw new Error('Preview submissions cannot use the production admissions database.');
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' ||
      url.search || url.hash || !key?.startsWith('sb_secret_')) throw new Error('Invalid admissions storage config');
  return { url, key };
}

export function checkAdmissionsBuild() {
  if (process.env.VERCEL_ENV === 'production') storageConfig();
}

async function save(application: Application, request: Request) {
  const { url, key } = storageConfig();
  const result = await fetch(new URL('/rest/v1/rpc/receive_residency_application', url), {
    method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      p_id: application.id, p_locale: application.locale, p_answers: application.answers,
      p_attribution: application.attribution, p_source: sourceTag(request, key),
    }),
  });
  if (!result.ok) throw new Error('Admissions storage unavailable');
  return result.json();
}

// Only trust the deployment platform's header. Limit repeated submissions
// from one network without putting the actual address in the application.
function sourceTag(request: Request, key: string) {
  const address = process.env.VERCEL === '1' && request.headers.get('x-vercel-forwarded-for');
  if (!address) return null;
  return createHmac('sha256', key)
    .update('mirai-applications:' + new Date().toISOString().slice(0, 10) + ':' + address)
    .digest('hex');
}

export async function receive(request: Request, schema: Schema) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host') ?? new URL(request.url).host;
  const dev = process.env.NODE_ENV === 'development';
  if (origin && origin !== 'https://' + host && !(dev && origin === 'http://' + host)) return reply(403);
  if (request.headers.get('sec-fetch-site') === 'cross-site') return reply(403);
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return reply(415);
  }
  const input = await readBody(request);
  if (input instanceof Response) return input;
  if (!input || typeof input.id !== 'string' || !uuid.test(input.id) ||
      (input.locale !== 'en' && input.locale !== 'ja') ||
      (input.websiteTrap !== undefined && input.websiteTrap !== '')) return reply(400);

  const errors = schema.validateAnswers(input.answers, input.locale);
  if (Object.keys(errors).length) return reply(422, { errors });
  const application: Application = {
    id: input.id.toLowerCase(), locale: input.locale,
    answers: schema.normalizeAnswers(input.answers),
    attribution: schema.normalizeAttribution(input.attribution),
  };
  try {
    if (dev) return await preview(application);
    const status = await save(application, request);
    if (status === 'conflict') return reply(409);
    if (status === 'limited') return reply(429);
    if (status !== 'saved' && status !== 'replay') return reply(503);
    return reply(200);
  } catch {
    // Don't log submitted content, secrets or raw provider errors.
    console.error('Admissions capture unavailable');
    return reply(503);
  }
}
