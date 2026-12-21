import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as schema from '../lib/application.ts';
import { checkAdmissionsBuild, receive } from '../lib/server/admissions.ts';

const sample = {
  id: 'ceb7eaed-dd88-4186-a629-e5bb6a856ac7', locale: 'en', websiteTrap: '',
  answers: {
    name: ' Sample ', email: 'sample@example.org', role: 'Founder',
    company: 'Test Project', stage: 'idea', pitch: 'Short explanation', progress: 'Tested an idea.',
    motivation: 'Curious.', japan: 'Meet potential partners.', availability: 'unsure',
    website: 'www.example.org', education: 'discard',
  },
  attribution: { utm_source: 'event', referrer: 'https://example.net/private?id=1', unwanted: 'discard' },
};

function request(input, headers = {}) {
  return new Request('https://mirai.example/api/applications', {
    method: 'POST', headers: { 'Content-Type': 'application/json', origin: 'https://mirai.example', ...headers },
    body: typeof input === 'string' ? input : JSON.stringify(input),
  });
}

test.beforeEach(t => {
  // Never inherit a developer's real credentials or permit network access.
  process.env = { NODE_ENV: 'production' };
  t.mock.method(globalThis, 'fetch', () => { throw Error('Unexpected fetch'); });
  t.mock.method(console, 'error', () => {});
});

test('rejects invalid envelopes, cross-origin requests, spam and oversized streams', async () => {
  for (const [status, payload, headers] of [
    [400, '{'], [400, null], [400, { ...sample, id: '../foo' }], [400, { ...sample, locale: 'jp' }],
    [400, { ...sample, websiteTrap: 'bot' }], [403, sample, { origin: 'https://other.example' }],
    [403, sample, { 'sec-fetch-site': 'cross-site' }], [415, sample, { 'Content-Type': 'text/plain' }],
    [413, sample, { 'Content-Length': '65537' }], [413, 'あ'.repeat(22000)],
  ]) {
    const response = await receive(request(payload, headers), schema);
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { ok: false });
  }
  const invalid = await receive(request({ ...sample, locale: 'ja', answers: {} }), schema);
  assert.equal(invalid.status, 422);
  assert.match((await invalid.json()).errors.name, /入力/);
  assert.equal(fetch.mock.callCount(), 0);
});

test('dev stores one private file for concurrent retries and never sends it', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'mirai-capture-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const dir = join(temp, 'inbox');
  Object.assign(process.env, {
    NODE_ENV: 'development', MIRAI_PREVIEW_DIR: dir,
    SUPABASE_URL: 'https://example.org', SUPABASE_SECRET_KEY: 'sb_secret_test',
  });
  const results = await Promise.all([sample, sample].map(input => receive(request(input), schema)));
  for (const result of results) assert.deepEqual(await result.json(), { ok: true, local: true });
  assert.deepEqual(await readdir(dir), [sample.id + '.json']);
  const path = join(dir, sample.id + '.json');
  const row = JSON.parse(await readFile(path));
  assert.equal(row.answers.name, 'Sample');
  assert.equal(row.answers.education, undefined);
  assert.equal(row.cohort, '2027-04');
  assert.deepEqual(row.attribution, { utm_source: 'event', referrer: 'https://example.net' });
  assert.equal((await stat(path)).mode & 0o777, 0o600);
  assert.equal((await stat(dir)).mode & 0o777, 0o700);
  const changed = { ...sample, answers: { ...sample.answers, name: 'Something else' } };
  assert.equal((await receive(request(changed), schema)).status, 409);
  assert.equal(JSON.parse(await readFile(path)).answers.name, 'Sample');
  assert.equal(fetch.mock.callCount(), 0);
});

test('production fails closed without storage, never returns provider errors or logs answers', async () => {
  const response = await receive(request(sample), schema);
  assert.equal(response.status, 503);
  assert.equal(fetch.mock.callCount(), 0);
  process.env.SUPABASE_URL = 'https://db.example.org';
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_mock';
  fetch.mock.mockImplementation(() => new Response('private provider error', { status: 500 }));
  const failed = await receive(request(sample), schema);
  assert.equal(failed.status, 503);
  assert.deepEqual(await failed.json(), { ok: false });
  assert.doesNotMatch(JSON.stringify(console.error.mock.calls.map(c => c.arguments)), /sample@|provider error/);
});

test('production only calls Supabase once per request and handles atomic save statuses', async () => {
  Object.assign(process.env, {
    SUPABASE_URL: 'https://db.example.org', SUPABASE_SECRET_KEY: 'sb_secret_mock', VERCEL: '1',
  });
  for (const [status, expected] of [['saved', 200], ['replay', 200], ['limited', 429], ['conflict', 409], ['unexpected', 503]]) {
    fetch.mock.mockImplementation(() => Response.json(status));
    const result = await receive(request(sample, { 'x-vercel-forwarded-for': '192.0.2.1' }), schema);
    assert.equal(result.status, expected);
    assert.deepEqual(await result.json(), { ok: expected === 200 });
  }
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url.href, 'https://db.example.org/rest/v1/rpc/receive_residency_application');
  assert.equal(options.headers.apikey, 'sb_secret_mock');
  assert.equal(options.headers.Authorization, undefined);
  assert.doesNotMatch(options.body, /192\.0\.2\.1|discard|websiteTrap|private/);
  const row = JSON.parse(options.body);
  assert.deepEqual(Object.keys(row).sort(), ['p_answers', 'p_attribution', 'p_id', 'p_locale', 'p_source']);
  assert.match(row.p_source, /^[a-f0-9]{64}$/);
  assert.equal(fetch.mock.callCount(), 5);
  for (const call of fetch.mock.calls) assert.equal(call.arguments[0].href, url.href);
});

test('invalid Supabase credentials and malformed project URLs fail before network access', async () => {
  for (const [url, key] of [
    ['http://db.example.org', 'sb_secret_mock'],
    ['https://db.example.org', 'sb_publishable_mock'],
    ['https://db.example.org/path', 'sb_secret_mock'],
    ['https://example.org@db.example.org', 'sb_secret_mock'],
    ['https://db.example.org?query', 'sb_secret_mock'],
  ]) {
    process.env.SUPABASE_URL = url;
    process.env.SUPABASE_SECRET_KEY = key;
    assert.equal((await receive(request(sample), schema)).status, 503);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('manual SQL export protects all current answers and attribution fields', async () => {
  const migration = new URL('../../supabase/migrations/0003_residency_applications.sql', import.meta.url);
  const sql = await readFile(migration, 'utf8');
  for (const key of schema.steps.flat()) {
    assert.ok(sql.includes("mirai_admin.csv_cell(answers->>'" + key + "') as " + key), key);
  }
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'referrer']) {
    assert.ok(sql.includes("mirai_admin.csv_cell(attribution->>'" + key + "') as " + key), key);
  }
});

test('only Vercel production builds require the Mirai project and a server secret', () => {
  for (const target of [undefined, 'development', 'preview']) {
    process.env.VERCEL_ENV = target;
    assert.doesNotThrow(checkAdmissionsBuild);
  }
  process.env.VERCEL_ENV = 'production';
  assert.throws(checkAdmissionsBuild, /SUPABASE_URL/);
  const production = 'https://amhqxzdttenhudslwizu.supabase.co';
  const secret = 'sb_secret_' + 'X'.repeat(30);
  process.env.SUPABASE_URL = production;
  assert.throws(checkAdmissionsBuild, /SUPABASE_SECRET_KEY/);
  for (const value of ['sb_publishable_invalid', 'sb_secret_', 'sb_secret_mock', secret + ' ', secret + '\n']) {
    process.env.SUPABASE_SECRET_KEY = value;
    assert.throws(checkAdmissionsBuild, { message: 'Production admissions require a server-only SUPABASE_SECRET_KEY. See ADMISSIONS.md.' });
  }
  process.env.SUPABASE_SECRET_KEY = secret;
  for (const url of ['invalid', 'https://other.supabase.co', production + '/rest/v1', production + '?key=' + secret]) {
    process.env.SUPABASE_URL = url;
    assert.throws(checkAdmissionsBuild, { message: 'Production admissions require the Mirai 2027 SUPABASE_URL. See ADMISSIONS.md.' });
  }
  for (const url of [production, production + '/']) {
    process.env.SUPABASE_URL = url;
    assert.doesNotThrow(checkAdmissionsBuild);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('Vercel Preview refuses a live database even when production credentials are inherited', async () => {
  const host = 'amhqxzdttenhudslwizu.supabase.co';
  process.env.VERCEL_ENV = 'preview';
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_' + 'X'.repeat(30);
  for (const url of ['https://' + host, 'https://' + host.toUpperCase() + '/', 'https://' + host + '.:443']) {
    process.env.SUPABASE_URL = url;
    assert.doesNotThrow(checkAdmissionsBuild);
    assert.equal((await receive(request(sample), schema)).status, 503);
  }
  assert.equal(fetch.mock.callCount(), 0);
  process.env.SUPABASE_URL = 'https://staging.supabase.co';
  fetch.mock.mockImplementation(() => Response.json('saved'));
  assert.equal((await receive(request(sample), schema)).status, 200);
  assert.equal(fetch.mock.callCount(), 1);
});
