# April 2027 admissions

Production stores applications in Supabase. Applicants get an on-screen confirmation after the database accepts the submission. Reviewers can manually export a CSV. There is no automated forwarding or email.

## Local review

Follow the [manual checklist](./APPLICATION-REVIEW.md) with fictional information. `npm run dev` always saves to a private folder on the server computer, even if Supabase credentials are present. Find the preview files in `~/Library/Application Support/Mirai/residency-2027` or set `MIRAI_PREVIEW_DIR` to an isolated directory outside the site. Browser drafts are separate and are cleared on submission or discarded when reopened after 30 days of inactivity.

Run `npm test` and `npm run typecheck` with Node 22.18+. To verify real database writes locally, install the PostgreSQL 16 binaries on PATH and run this from `site-2027`.

```sh
bash tests/admissions-postgres.sh
```

This starts a fresh, temporary PostgreSQL cluster on a private Unix socket, applies the migration twice and removes the cluster after testing. It checks access controls, quotas, duplicate and revised submissions, and CSV export including Japanese text, formula prefixes, quotes and multiline answers. The test passes a fictional application through the production request handler and substitutes a local SQL call for the Supabase HTTP transport. It never uses an existing database or contacts a hosted service.

## Hosted database and deployment

[Mirai 2027](https://supabase.com/dashboard/project/amhqxzdttenhudslwizu) is in Tokyo. Its project reference is `amhqxzdttenhudslwizu`. [Migration 0003](../supabase/migrations/0003_residency_applications.sql) was applied as `20261221181555 residency_applications`. A hosted rollback test verified access controls, submission, duplicate handling and the Japanese CSV export. It left no test rows.

1. In Vercel team `nelsonfhs-projects`, project `mirai-app`, scope both variables to **Production**. Set `SUPABASE_URL=https://amhqxzdttenhudslwizu.supabase.co` and set `SUPABASE_SECRET_KEY` to a server secret from [API Keys](https://supabase.com/dashboard/project/amhqxzdttenhudslwizu/settings/api-keys). Keep the key out of Git and browser code. Leave Vercel system environment variables enabled so the site can identify the deployment environment.
2. Run a fresh production build after configuring or rotating the key. With `VERCEL_ENV=production`, Next.js stops the build if the project URL differs or the secret is missing or malformed. This offline check only validates format. It cannot detect a revoked key or a Supabase outage. Keep the public schema available to the Data API and leave `mirai_admin` unexposed.
3. Preview builds work without credentials. Preview submissions cannot target the live project. With no separate staging configuration, submitting on Preview returns HTTP 503 and preserves the draft. For an end-to-end rehearsal, apply migration 0003 to a dedicated test database, scope its own URL and key to Preview, submit fictional answers over HTTPS and check the export below.

The ignored `site-2027/.env.production.local` stays on this computer. Only add the live key there if local production runs should write to the real project. `npm run dev` always uses local preview files.

A failed or unconfigured production connection returns HTTP 503. The form keeps the draft for retry. The same application UUID and normalized answers can be resubmitted without creating another row. Editing after an interrupted response requires confirmation before a new application is submitted.

The database accepts up to three new applications per email per hour. Vercel deployments also limit a daily source tag to 20 per hour. The tag is derived from a [platform header](https://vercel.com/docs/headers/request-headers#x-vercel-forwarded-for) and cleared during a subsequent intake after an hour. Configure edge rate limiting for the public intake route.

## Export a CSV

Only database administrators should run this query. In the [Mirai 2027 SQL Editor](https://supabase.com/dashboard/project/amhqxzdttenhudslwizu/sql/new) as `postgres`, check the expected row count, then run the second query separately and download the result as CSV. Use UTF-8 and verify that the downloaded record count matches. If your client limits rows, export smaller date ranges or use PostgreSQL's `\copy` command below.

```sql
select count(*) from mirai_admin.residency_applications_csv where cohort = '2027-04';

select * from mirai_admin.residency_applications_csv
where cohort = '2027-04'
order by submitted_at_utc, application_id;
```

With an authorized `psql` session, run this single line from a private folder outside the repo. Choose a fresh filename for each export.

```sql
\copy (select * from mirai_admin.residency_applications_csv where cohort = '2027-04' order by submitted_at_utc, application_id) to 'mirai-april-2027.csv' with (format csv, header, encoding 'UTF8', force_quote *)
```

| Group | Exported columns |
| --- | --- |
| Submission | `application_id`, `cohort`, `submitted_at_utc`, `locale` |
| Founder | `name`, `email`, `role`, `profile` |
| Venture | `company`, `stage`, `pitch`, `progress`, `website`, `deck` |
| Japan | `availability`, `japan`, `motivation`, `referral` |
| Attribution | `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `referrer` |

For later imports, use `application_id` as the submission key. Separate applications can share an email. `profile`, `website` and `deck` are optional URLs. `availability` uses `yes`, `unsure` or `no`. Both languages use the same stage codes. The export excludes the source tag.

The export view prefixes potential spreadsheet formulas with an apostrophe, including full-width Japanese variants. Stored answers remain unchanged. Import all fields as text with formula evaluation disabled. Use a proper CSV parser for quoted fields and line breaks. Avoid opening and resaving the file in a spreadsheet before import, as this can [remove formula protections](https://owasp.org/www-community/attacks/CSV_Injection). Limit access to the exported file, treat applicant links as untrusted and delete local copies after use.
