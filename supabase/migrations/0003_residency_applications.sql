-- Only the admissions server can submit. No browser role can read or write.
begin;

create table if not exists public.residency_applications (
  id uuid primary key,
  cohort text not null default '2027-04',
  created_at timestamptz not null default now(),
  locale text not null check (locale in ('en', 'ja')),
  answers jsonb not null check (jsonb_typeof(answers) = 'object' and answers ? 'email'),
  attribution jsonb not null check (jsonb_typeof(attribution) = 'object'),
  source_tag text
);
create index if not exists residency_applications_recent on public.residency_applications(created_at);

alter table public.residency_applications enable row level security;
revoke all on public.residency_applications from public, anon, authenticated, service_role;
grant select, insert, update (source_tag) on public.residency_applications to service_role;

create or replace function public.receive_residency_application(
  p_id uuid, p_locale text, p_answers jsonb, p_attribution jsonb, p_source text
) returns text language plpgsql security invoker set search_path = '' as $$
declare
  previous jsonb;
  cutoff timestamptz := now() - interval '1 hour';
begin
  -- A short transaction lock keeps quota checks and inserts atomic at intake volume.
  perform pg_advisory_xact_lock(27042027);
  select answers into previous from public.residency_applications where id = p_id;
  if found then
    return case when previous = p_answers then 'replay' else 'conflict' end;
  end if;
  update public.residency_applications set source_tag = null where created_at < cutoff and source_tag is not null;
  if (select count(*) from public.residency_applications where created_at >= cutoff
        and lower(answers->>'email') = lower(p_answers->>'email')) >= 3 or
     (p_source is not null and (select count(*) from public.residency_applications
        where created_at >= cutoff and source_tag = p_source) >= 20) then
    return 'limited';
  end if;
  insert into public.residency_applications(id, locale, answers, attribution, source_tag)
    values (p_id, p_locale, p_answers, p_attribution, p_source);
  return 'saved';
end;
$$;
revoke all on function public.receive_residency_application(uuid,text,jsonb,jsonb,text) from public, anon, authenticated;
grant execute on function public.receive_residency_application(uuid,text,jsonb,jsonb,text) to service_role;

-- SQL Editor export for the database owner. Keep this schema out of the Data API.
create schema if not exists mirai_admin;
revoke all on schema mirai_admin from public, anon, authenticated, service_role;

-- Protect spreadsheet imports, including full-width Japanese formula prefixes.
-- Only change exported cells. Use a proper CSV writer to escape quotes and separators.
create or replace function mirai_admin.csv_cell(value text)
returns text language sql immutable strict security invoker set search_path = '' as $$
  select case when value ~ '^[[:space:][:cntrl:]]' or value ~ '^[=+@＝＋－＠-]'
                or left(value,1) in (chr(65279),chr(8203),chr(160),chr(12288))
    then chr(39) || value else value end
$$;
revoke all on function mirai_admin.csv_cell(text) from public, anon, authenticated, service_role;

create or replace view mirai_admin.residency_applications_csv with (security_invoker = true) as
select id as application_id, cohort,
       to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as submitted_at_utc,
       locale,
       mirai_admin.csv_cell(answers->>'name') as name,
       mirai_admin.csv_cell(answers->>'email') as email,
       mirai_admin.csv_cell(answers->>'role') as role,
       mirai_admin.csv_cell(answers->>'profile') as profile,
       mirai_admin.csv_cell(answers->>'company') as company,
       mirai_admin.csv_cell(answers->>'stage') as stage,
       mirai_admin.csv_cell(answers->>'pitch') as pitch,
       mirai_admin.csv_cell(answers->>'progress') as progress,
       mirai_admin.csv_cell(answers->>'website') as website,
       mirai_admin.csv_cell(answers->>'deck') as deck,
       mirai_admin.csv_cell(answers->>'availability') as availability,
       mirai_admin.csv_cell(answers->>'japan') as japan,
       mirai_admin.csv_cell(answers->>'motivation') as motivation,
       mirai_admin.csv_cell(answers->>'referral') as referral,
       mirai_admin.csv_cell(attribution->>'utm_source') as utm_source,
       mirai_admin.csv_cell(attribution->>'utm_medium') as utm_medium,
       mirai_admin.csv_cell(attribution->>'utm_campaign') as utm_campaign,
       mirai_admin.csv_cell(attribution->>'utm_content') as utm_content,
       mirai_admin.csv_cell(attribution->>'utm_term') as utm_term,
       mirai_admin.csv_cell(attribution->>'referrer') as referrer
from public.residency_applications;
revoke all on mirai_admin.residency_applications_csv from public, anon, authenticated, service_role;
commit;
