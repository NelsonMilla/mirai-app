# April 2027 residency application review

Use invented details on the [English](http://localhost:4350/apply) and [Japanese](http://localhost:4350/jp/apply) previews. Keep the same hostname and browser profile so the draft follows you. If the site is stopped, run `npm run dev -- --hostname 127.0.0.1` from `site-2027`.

## Design benchmark

The [Oakvale public application demo](https://www.oakvaleinvest.com/apply/?mode=demo) is a useful comparison.

| Criterion | What to look for |
| --- | --- |
| Branding | Oakvale’s dark green, oak motif and bold type give it an identity. At Mirai, check that the Fuji photograph, gold progress marks and type feel continuous with the homepage and keep the questions legible. |
| Question UX | Oakvale’s preview, progress indicator and export help people plan. Six sections, an account and prepared materials add effort. Try Mirai in any order, with no account, documents or video. |
| Question quality | A specific next test reveals how someone thinks. For Mirai, look for first-hand work, persistence and a feasible experiment in Japan. Age, education and polished materials carry no weight. |

## Run through the form

1. **Enter from the site.** Open [the homepage with a test campaign](http://localhost:4350/?utm_source=review&utm_campaign=april) in a fresh tab. Check the opening and closing sections on both this page and [the Japanese homepage](http://localhost:4350/jp). Each should offer the application without a call booking link. Click **Apply** or **応募する**. On desktop, the form opens beside the Fuji photo in that tab. On a phone with no draft, tap **Start application** on the welcome screen. The questions should replace the photo.
2. **Try Japan first.** Select **Not sure yet** for April, then enter a goal for Japan. Motivation comes next, followed by the optional referral. Refresh and switch languages. Your section and answers should return directly, including on mobile. Edit a field in a second tab on the same origin. Check that the first tab updates. Try **Clear draft**, cancel it, then repeat and confirm. Both tabs should clear. On mobile, the welcome screen should return. Tap **Start application** again.
3. **Check errors and access.** Use Tab, Shift+Tab and Enter. Continue with required fields empty, then with a malformed email. Focus should land on the first invalid field, with a specific correction. Enter a name, `aoi@example.org` and a role. Leave all four optional fields blank. At 375 px wide, verify labels, focus, progress and action buttons stay visible without sideways scrolling. Check Japanese text wrapping on a phone as well.
4. **Review and revise.** Enter a project name and venture stage. Describe what you are building and what you have tried. Choose April availability, then answer the two short Japan questions. Check progress marks. On **Review**, edit one answer, return and download your answers. Confirm the revised text and the selected options in the text file.
5. **Interrupt submission.** In browser developer tools, set Network to Offline and submit. The form should retain every answer and display a retry message. Switch back to Online before retrying. Expect **Preview saved**. Reload to verify the draft has cleared.
6. **Check the local receipt.** In Finder press ⇧⌘G and paste `~/Library/Application Support/Mirai/residency-2027` (or use your configured `MIRAI_PREVIEW_DIR`). Open the newest JSON and verify one record with the edited answer, cohort `2027-04`, final language and campaign tags. Local previews stay on this computer. They do not appear in Supabase. Remove only your own test files after review.

## Check the admissions export

Use a configured staging project with fictional records. In the Supabase SQL Editor, run the [admin export query](./ADMISSIONS.md) for April 2027 and download the result as CSV. Verify one row per application. Check the edited text, Japanese characters, multiline answers, optional blanks and campaign fields. Check that the file excludes rate-limit identifiers. Restrict the downloaded file to the review team. The applicant’s **Download questions and answers** button only downloads that person’s answers as text.

## Calibrate decisions

**Candidate A** started with paper labels after noticing mixed-up sample trays. Two technicians missed the first version under a hood. The founder tried larger markings and wants to compare error counts with one Kobe lab.

**Candidate B** presents an impressive deck and promises to transform regenerative medicine worldwide. They offer no personal example, no result that affected their thinking and no specific goal beyond networking.

Advance A to a conversation. Ask B for one concrete example before deciding. For each candidate, record what they did themselves, how they adapted when progress stalled, why they kept going and what success in Japan would look like. Consider early venture fit and April availability separately. Give no points for pedigree, fundraising, job titles, English fluency or deck quality.

## Automated checks

From `site-2027` with Node 22.18+ and installed dependencies, run `npm run typecheck`, `npm test` and `npm run test:e2e`. Install the matching browser once with `npx playwright install chromium` if needed. The browser suite uses an isolated server on port 4351, a temporary home directory and local font fallbacks. With PostgreSQL tools available, run `bash tests/admissions-postgres.sh` for the database checks described in [ADMISSIONS.md](./ADMISSIONS.md).
