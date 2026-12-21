# Mirai Tech City · April 2027 residency

[www.miraitech.city](https://www.miraitech.city) runs on Vercel. The Next.js 16
project root is `site-2027/`. Run these commands there with Node 22.18+.

```sh
npm ci
npm run dev      # http://localhost:4350
```

## Release checklist

1. Run `npm test`, `npm run typecheck`, `npm run test:e2e` and `npm run build`.
   Follow the [application review](./APPLICATION-REVIEW.md) in both languages.
2. Check the production Supabase settings and rehearse submissions on a separate
   staging database using [ADMISSIONS.md](./ADMISSIONS.md). Local development saves
   preview files only. Record the last working production deployment in Vercel.
3. [NelsonMilla/mirai-app](https://github.com/NelsonMilla/mirai-app) is upstream.
   Verify the reviewed release is on the Vercel-linked fork
   [nelsonFH/mirai-app-nv](https://github.com/nelsonFH/mirai-app-nv) on `main`.
   Confirm the production deployment succeeded for that fork commit and serves the live domain.
4. Check `/`, `/jp` and `/why-japan` on the live domain. Verify April 2027 and
   follow the English and Japanese Apply links to `/apply` and `/jp/apply`.

**Rollback** — Restore the recorded working deployment in Vercel and recheck
the domain, dates and application links. Keep submitted records in Supabase.
An older release may still advertise March or link to a previous form.

## Where things go

- **Residency copy and dates** live in `content/residency.ts` and
  `content/residency.ja.ts`. Check the application copy and
  `components/StructuredData.tsx` when changing the cohort.
- **Event photos:** put files in `public/img/2026/`, then list them in
  `content/site.ts` → `photos.items`, or attach one to a moment
  (`moments.items[n].photo`).
- **Missing content:** a `null` stat or an empty photo list shows as a dashed
  placeholder in `npm run dev` and is left out of production builds.
- **Speakers:** `content/speakers-2026.json` + `public/img/speakers/` are copied
  from `new-site/` by `npm run speakers:sync` (reads the sheet snapshot in
  `new-site/speakers-data.js`). Commit the output. The script fails if Joe
  Betts-LaCroix ever lands within 8 places of Aubrey de Grey.
- **Applications** use the native forms at `/apply` and `/jp/apply`. Both post to
  `/api/applications`. The footer contact is team@miraitech.city.

## Blog (Markdown in the repo)

Posts live in `content/posts/` as Markdown files. Published posts appear at
`/blog/<file-name>` after the release containing them reaches production.

1. Copy `content/posts/_template.md` to `content/posts/<url-slug>.md`.
2. Fill the frontmatter (`title`, `date`, `summary` are required; `author`,
   `company`, `cover`, `tags` optional) and write the body in Markdown (GFM).
3. Images go in `public/img/blog/<url-slug>/` and are referenced as
   `/img/blog/<url-slug>/photo.jpg`.
4. `draft: true` shows the post in `npm run dev` only. Remove it (or set
   `false`) to publish.
5. A missing required field fails the build with the file name, so a broken
   post never ships.

SEO, all built at build time from the frontmatter: per-post title, description,
canonical URL, Open Graph + Twitter cards (cover image, else the site image),
schema.org `BlogPosting` JSON-LD, `/sitemap.xml`, `/robots.txt` and an RSS feed
at `/blog/rss.xml`. Drafts are `noindex` and never reach the sitemap or feed.
Add `updated: YYYY-MM-DD` when you meaningfully edit a published post.

Design (borrowed moves, see `.impeccable/benchmarks/`): category tabs and a
lead story on `/blog`, numbered issues ("No. 03"), a full-bleed hero with the
category kanji, a sticky contents rail built from `##` headings, a reading bar,
numbered wide figures (`![alt](src "caption")` on its own line), pull quotes
from `>` blocks, a sign-off, author/company credits, and a "Next story" block.
Categories: Companies, Science, Residents, Kobe, News (`category:` frontmatter).

Files starting with `_` are ignored. Parsing is `gray-matter` + `marked` in
`lib/posts.ts`; pages are `app/blog/page.tsx` and `app/blog/[slug]/page.tsx`,
all generated at build time.

## SEO and redirects

- **Legacy redirects** in `next.config.ts` map older 2026 paths such as
  `/program/`, `/pricing/` and `/jp/summit-i/` to their new destinations.
- **Japanese** is available for the homepage and application. Both have English
  and Japanese language alternates. The blog, 2026 recap and Why Japan are English only.
- **Structured data** in `components/StructuredData.tsx` includes the 2026 events
  and the April 2027 residency with month precision.
- **Search Console:** set `GOOGLE_SITE_VERIFICATION` in Vercel to the token from
  the HTML-tag method; the meta tag appears on every page.
- **Speed:** Switzer is self-hosted from `app/fonts/` (ITF Free Font License, via
  `next/font/local`), and images in posts go through the Next image optimiser.

## Rules

- Self-contained: nothing under `site-2027/` may import or link to
  `../new-site` at runtime (Vercel deploys one folder). The sync script is the
  only thing that reads `new-site/`, at authoring time.
- Plain copy: literal titles and body, no jargon.
- Enable Web Analytics for the Vercel project. On marketing pages,
  `components/PostHog.tsx` sends `Apply Clicked` to PostHog and Vercel Web
  Analytics. Both services skip localhost and the full application flow at
  `/apply` and `/jp/apply`, including review.
- Check partner logo permissions before publishing. The Kobe logo approval
  ended December 15, 2026.
