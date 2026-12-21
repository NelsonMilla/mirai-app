#!/usr/bin/env bash
# Isolated integration test using a new local cluster and a private Unix socket only.
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d /tmp/mirai-postgres.XXXXXXXX)
trap 'pg_ctl -D "$work/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$work"' EXIT
initdb -E UTF8 -A trust -U mirai_test -D "$work/db" >/dev/null
pg_ctl -D "$work/db" -o "-h '' -k $work" -l "$work/log" -w start >/dev/null
env -i PATH="$PATH" psql -X -q -v ON_ERROR_STOP=1 -h "$work" -U mirai_test -d postgres <<'SQL'
create role anon;
create role authenticated;
create role service_role bypassrls;
-- Simulate a Supabase project where API roles receive default grants.
alter default privileges grant all on tables to anon, authenticated;
alter default privileges grant execute on functions to anon, authenticated;
\i ../supabase/migrations/0003_residency_applications.sql
\i ../supabase/migrations/0003_residency_applications.sql

do $$
declare
  api_role text;
begin
  foreach api_role in array array['anon','authenticated','service_role'] loop
    assert not has_schema_privilege(api_role, 'mirai_admin', 'usage');
    assert not has_table_privilege(api_role, 'mirai_admin.residency_applications_csv', 'select');
    assert not has_function_privilege(api_role, 'mirai_admin.csv_cell(text)', 'execute');
    if api_role <> 'service_role' then
      assert not has_table_privilege(api_role, 'residency_applications', 'select,insert,update,delete');
      assert not has_function_privilege(api_role, 'receive_residency_application(uuid,text,jsonb,jsonb,text)', 'execute');
    end if;
  end loop;
end $$;

set role service_role;
do $$
declare
  first_id uuid := gen_random_uuid();
  answers jsonb := '{"email":"founder@example.com","name":"青木","company":"=1+1","japan":"神戸で試験","deck":"https://example.com/pitch","motivation":"＠example"}';
begin
  assert receive_residency_application(first_id,'ja',answers,'{"utm_source":"+event"}','tag') = 'saved';
  assert receive_residency_application(first_id,'en',answers,'{}','tag') = 'replay';
  assert receive_residency_application(first_id,'ja',answers || '{"change":true}','{}','tag') = 'conflict';
  assert (select count(*) from residency_applications) = 1;
  for i in 1..2 loop
    assert receive_residency_application(gen_random_uuid(),'en',answers,'{}','tag') = 'saved';
  end loop;
  assert receive_residency_application(gen_random_uuid(),'en','{"email":"FOUNDER@example.com"}','{}',null) = 'limited';
  assert receive_residency_application(first_id,'en',answers,'{}','tag') = 'replay';
  for i in 1..17 loop
    assert receive_residency_application(gen_random_uuid(),'ja',jsonb_build_object('email', i),'{}','tag') = 'saved';
  end loop;
  assert receive_residency_application(gen_random_uuid(),'en','{"email":"test@example.com"}','{}','tag') = 'limited';
  assert (select count(*) from residency_applications) = 20;
end $$;

reset role;
do $$
declare
  r mirai_admin.residency_applications_csv;
  cell text;
begin
  select * into strict r from mirai_admin.residency_applications_csv where utm_source is not null;
  assert r.locale = 'ja' and r.name = '青木' and r.japan = '神戸で試験';
  assert r.deck = 'https://example.com/pitch' and r.website is null;
  assert r.company = chr(39) || '=1+1' and r.motivation = chr(39) || '＠example';
  assert r.utm_source = chr(39) || '+event';
  assert not (to_jsonb(r) ? 'source_tag');
  assert (select answers->>'company' from residency_applications where id = r.application_id) = '=1+1';
  foreach cell in array array['=','+','-','@','＝','＋','－','＠',chr(9),chr(10),chr(13),chr(65279),' '] loop
    assert left(mirai_admin.csv_cell(cell || '=SUM(1)'),1) = chr(39);
  end loop;
end $$;
SQL

# Exercise the real validation and production request logic. Substitute only
# the Supabase HTTP transport with psql connected to the reserved local socket.
env -i PATH="$PATH" node --input-type=module - "$work" <<'NODE'
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import * as schema from './lib/application.ts';
import { receive } from './lib/server/admissions.ts';

const socket = process.argv[2];
const sql = (input, variables = []) => execFileSync('psql', [
  '-XqtA', '-v', 'ON_ERROR_STOP=1', '-h', socket, '-U', 'mirai_test', '-d', 'postgres', ...variables,
], { input, encoding: 'utf8' }).trim();

Object.assign(process.env, {
  NODE_ENV: 'production', SUPABASE_URL: 'https://test.invalid', SUPABASE_SECRET_KEY: 'sb_secret_mock',
});
globalThis.fetch = async (url, options) => {
  assert.equal(url.href, 'https://test.invalid/rest/v1/rpc/receive_residency_application');
  const status = sql(`
    set role service_role;
    select public.receive_residency_application(
      p_id => (p->>'p_id')::uuid, p_locale => p->>'p_locale', p_answers => p->'p_answers',
      p_attribution => p->'p_attribution', p_source => p->>'p_source'
    ) from (select :'payload'::jsonb p) req;
  `, ['-v', 'payload=' + options.body]);
  return Response.json(status);
};

const id = crypto.randomUUID();
const answers = {
  name: '佐藤', email: 'sato@example.jp', role: 'Founder', profile: 'example.jp/work', company: 'Lab',
  stage: 'idea', pitch: 'A "trial", with two\nlines.', progress: 'An early interview.', deck: 'example.jp/deck',
  availability: 'unsure', japan: '神戸で試したい。', motivation: '＝example', referral: 'Event',
};
async function submit(changes = {}) {
  const request = new Request('https://mirai.invalid/api/applications', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, locale: 'ja', answers: { ...answers, ...changes }, attribution: { utm_campaign: 'spring' } }),
  });
  return (await receive(request, schema)).status;
}
assert.equal(await submit(), 200);
assert.equal(await submit(), 200);
assert.equal(await submit({ role: 'CEO' }), 409);
const filter = "from mirai_admin.residency_applications_csv where email = 'sato@example.jp'";
const row = JSON.parse(sql('select row_to_json(r) from (select * ' + filter + ') r;'));
assert.equal(row.application_id, id);
assert.equal(row.utm_campaign, 'spring');
for (const [field, value] of Object.entries(schema.normalizeAnswers(answers))) {
  assert.equal(row[field], field === 'motivation' ? "'" + value : value);
}
const csv = sql('copy (select * ' + filter + ') to stdout with (format csv, header, force_quote *);');
assert.ok(csv.includes('"A ""trial"", with two\nlines."'));
assert.ok(csv.includes('神戸で試したい。'));
NODE
echo "Postgres admissions tests passed"
