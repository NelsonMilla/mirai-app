import { test, expect } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
import { emptyAnswers, questions, steps } from '../lib/application.ts';

const draftKey = 'mirai.residency.2027-04';
const api = '/api/applications';
const readDraft = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), draftKey);

test.beforeEach(async ({ context, baseURL }) => {
  await context.route('**/*', route =>
    new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
});

async function audit(page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const { violations } = await new AxeBuilder({ page })
    .exclude('nextjs-portal')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect.soft(violations.map(v => ({
    rule: v.id, nodes: v.nodes.map(n => [n.target, n.failureSummary]),
  }))).toEqual([]);
}

async function founder(page) {
  await page.locator('#name').fill('Aoi Test');
  await page.locator('#email').fill('aoi@example.org');
  await page.locator('#role').fill('Founder');
  await page.locator('#continue').click();
}

async function venture(page) {
  await page.locator('#company').fill('Sample Lab');
  await page.locator('#stage').selectOption('idea');
  await page.locator('#pitch').fill('A paper log to catch swaps in stem cell culture trays.');
  await page.locator('#progress').fill('I watched two lab techs. A trial showed labels need larger numbers.');
  await page.locator('#continue').click();
}

async function japan(page) {
  const fields = page.locator('#availability, #japan, #motivation, #referral');
  await expect(fields).toHaveCount(4);
  expect(await fields.evaluateAll(nodes => nodes.map(n => n.id)))
    .toEqual(['availability', 'japan', 'motivation', 'referral']);
  await expect(page.locator('#heading + p, #japan-hint, #motivation-hint')).toHaveCount(0);
  await page.locator('input[name="availability"][value="unsure"]').check();
  await page.locator('#japan').fill('Run one pilot in Kobe. Record how often a tray is misplaced.');
  await page.locator('#motivation').fill('I lost a month to a tray mix-up. I tested three label designs.');
  await page.locator('#continue').click();
}

async function localReceipt(page) {
  const submitted = page.waitForResponse(r => r.url().endsWith(api));
  await page.locator('#submit').click();
  const response = await submitted;
  expect(response.status()).toBe(200);
  expect(response.headers()['cache-control']).toContain('no-store');
  expect(await response.json()).toEqual({ ok: true, local: true });
  await expect(page.locator('#success')).toHaveText(/Preview saved|プレビューを保存しました/);
  expect(await readDraft(page)).toBeNull();
  return response.request().postDataJSON();
}

async function openApplication(page, path) {
  await expect(page.locator('a[href*="typeform"], a[href*="calendly"], iframe[src*="calendly"]')).toHaveCount(0);
  await expect(page.getByText(/Talk to us first|まずは相談する|Book a call/i)).toHaveCount(0);
  for (const section of ['header', '#top', '#cohort-0', '#apply']) {
    const apply = page.locator(`${section} a[href="${path}"]`);
    await expect(apply).toBeVisible();
    await expect(apply).not.toHaveAttribute('target', '_blank');
  }
  await page.locator(`header a[href="${path}"]`).click();
  await expect(page).toHaveURL(path);
}

for (const locale of ['en', 'ja']) {
  test(`${locale} application and review load neither PostHog nor Vercel Analytics`, async ({ page, baseURL }) => {
    // Exercise the route guard rather than the localhost analytics exemption.
    // Chromium resolves *.localhost to loopback. External requests stay blocked.
    const origin = `http://qa.localhost:${new URL(baseURL).port}`;
    await page.route(origin + '/**', route => route.continue());
    const analytics = new Set();
    page.on('request', request => {
      const { hostname, pathname } = new URL(request.url());
      if (hostname.endsWith('.posthog.com')) analytics.add('PostHog');
      if (hostname === 'va.vercel-scripts.com' || pathname.startsWith('/_vercel/insights/')) analytics.add('Vercel');
    });
    const prefix = locale === 'ja' ? '/jp' : '';
    await page.goto(origin + prefix + '/apply');
    await page.locator('#name').fill('Test Founder');
    await page.locator('#step-3').click();
    await expect(page.getByText('Test Founder', { exact: true })).toBeVisible();
    expect([...analytics]).toEqual([]);

    // Positive control: both scripts should be requested on the same host's homepage.
    await page.goto(origin + (prefix || '/'));
    await expect.poll(() => [...analytics].sort()).toEqual(['PostHog', 'Vercel']);
  });

  test(`${locale} examples appear as placeholders with persistent labels and leave the draft blank`, async ({ page }) => {
    await page.goto(locale === 'ja' ? '/jp/apply' : '/apply');
    for (const [index, fields] of steps.entries()) {
      await page.locator('#step-' + index).click();
      for (const field of fields) {
        const { type, label, placeholder, options } = questions[locale][field];
        if (options) continue;
        const input = page.locator(type === 'textarea' ? 'textarea#' + field : `input[type="${type}"]#${field}`);
        const caption = page.locator(`label[for="${field}"]`);
        await expect(caption).toBeVisible();
        await expect(caption).toContainText(label);
        await expect(input).toHaveAccessibleName(await caption.innerText());
        await expect(input).toHaveAttribute('placeholder', placeholder);
        await expect(input).toHaveValue('');
        await input.fill('My answer');
        await expect(caption).toBeVisible();
        await input.clear();
        await expect(page.locator(`#${field}:placeholder-shown`)).toBeVisible();
      }
    }
    await page.locator('#step-3').click();
    expect((await readDraft(page)).answers).toEqual(emptyAnswers);
    await expect(page.locator('dd em')).toHaveCount(10);
  });
}

test('English Apply, keyboard validation, review, export and a local-only submission', async ({ page, baseURL }) => {
  await page.goto('/?utm_source=partner&utm_campaign=april&private=ignore');
  await expect.poll(() => page.evaluate(() => sessionStorage.length)).toBeGreaterThan(0);
  await openApplication(page, '/apply');
  const writes = [];
  page.on('request', request => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method())) writes.push(request.url());
  });
  await expect(page.locator('#name')).toBeEditable();
  await expect(page.locator('header')).toBeVisible();
  await expect(page.locator('#start-application')).toBeHidden();
  await audit(page);

  await page.locator('#continue').press('Enter');
  await expect(page.locator('#name')).toBeFocused();
  await expect(page.locator('#name')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#name-error')).toBeVisible();
  await page.locator('#profile').fill('javascript:alert(1)');
  await page.locator('#continue').click();
  await expect(page.locator('#profile-error')).toBeVisible();
  await page.locator('#profile').fill('example.org/work');
  await founder(page);
  await expect(page.locator('#stage')).toBeVisible();
  await audit(page);
  await venture(page);
  await expect(page.locator('#japan')).toBeVisible();
  await audit(page);
  await japan(page);
  await expect(page.locator('#submit')).toBeVisible();
  await audit(page);
  await page.locator('#edit-1').click();
  await page.locator('#company').fill('Updated Lab');
  await page.locator('#step-3').click();
  await expect(page.getByText('Updated Lab', { exact: true })).toBeVisible();
  const file = page.waitForEvent('download');
  await page.locator('#download').click();
  expect(await readFile(await (await file).path(), 'utf8')).toContain('Updated Lab');

  expect(writes).toEqual([]);
  const sent = await localReceipt(page);
  expect(writes).toEqual([baseURL + api]);
  expect(sent).toMatchObject({ locale: 'en', answers: { company: 'Updated Lab', availability: 'unsure' } });
  expect(sent.attribution).toEqual({ utm_source: 'partner', utm_campaign: 'april' });
  // The intake endpoint accepts submissions only. Reviewers export from the database.
  const read = await page.request.get(api, { headers: { Accept: 'text/csv' }, maxRedirects: 0 });
  expect(read.status()).toBe(405);
  expect(await read.text()).not.toContain(sent.answers.email);
  await audit(page);
});

test('out-of-order draft, reload, language switch, cancel and confirm clear', async ({ page }) => {
  await page.goto('/apply');
  await page.locator('#step-2').click();
  await page.locator('#japan').fill('Start here');
  const draft = await readDraft(page);
  await page.reload();
  await expect(page.locator('#japan')).toHaveValue('Start here');
  await page.locator('a[href="/jp/apply"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page.locator('#japan')).toHaveValue('Start here');
  expect((await readDraft(page)).id).toBe(draft.id);
  await page.locator('#clear-draft').click();
  await page.locator('#cancel-clear').click();
  await expect(page.locator('#japan')).toHaveValue('Start here');
  await page.locator('#clear-draft').click();
  await page.locator('#confirm-clear').click();
  await expect(page.locator('#name')).toHaveValue('');
  expect(await readDraft(page)).toBeNull();
});

test('mobile welcome gives way to the form, skips returning drafts and returns on clear', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/apply');
  const start = page.locator('#start-application');
  const hero = page.locator('header');
  await expect(start).toBeVisible();
  await expect(hero).toBeVisible();
  await expect(page.locator('#name')).toBeHidden();
  await audit(page);
  await start.click();
  await expect(page.locator('#name')).toBeEditable();
  await expect(page.locator('#heading')).toBeFocused();
  await expect(hero).toBeHidden();
  await expect(start).toBeHidden();
  await page.locator('a[href="/jp/apply"]:visible').click();
  await expect(page.locator('#name')).toBeEditable();
  await expect(hero).toBeHidden();
  await page.locator('#step-2').click();
  await page.locator('#continue').click();
  await expect(page.locator('#availability')).toBeFocused();
  await page.locator('#japan').fill('Meet a Kobe research team');
  await page.reload();
  await expect(page.locator('#japan')).toHaveValue('Meet a Kobe research team');
  await expect(hero).toBeHidden();
  await page.locator('a[href="/apply"]:visible').click();
  await expect(page.locator('#japan')).toHaveValue('Meet a Kobe research team');
  await expect(start).toBeHidden();
  await page.locator('#clear-draft').click();
  await page.locator('#confirm-clear').click();
  await expect(start).toBeVisible();
  await expect(page.locator('#welcome-title')).toBeFocused();
  await expect(hero).toBeVisible();
  await expect(page.locator('#name')).toBeHidden();
  expect(await readDraft(page)).toBeNull();
});

test('Japanese phone flow survives an interrupted response and resends the same ID', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/jp');
  await openApplication(page, '/jp/apply');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page.locator('#start-application')).toBeVisible();
  await expect(page.locator('#name')).toBeHidden();
  await audit(page);
  await page.locator('#start-application').click();
  await expect(page.locator('#name')).toBeEditable();
  await expect(page.locator('header')).toBeHidden();
  await audit(page);
  await founder(page);
  await expect(page.locator('#pitch')).toBeVisible();
  await audit(page);
  await venture(page);
  await expect(page.locator('#japan')).toBeVisible();
  await audit(page);
  await japan(page);
  await expect(page.locator('#submit')).toBeVisible();
  await audit(page);

  // The server accepted a valid application, but the client never heard back.
  let original;
  await page.route(api, async route => {
    original = route.request().postDataJSON();
    expect((await route.fetch()).ok()).toBe(true);
    await route.abort();
  }, { times: 1 });
  await page.locator('#submit').click();
  await expect(page.locator('#submit-error')).toBeVisible();
  expect((await readDraft(page)).id).toBe(original.id);
  const retry = await localReceipt(page);
  expect(retry).toEqual(original);
  expect(retry.locale).toBe('ja');
  expect(retry.answers).toMatchObject({ profile: '', website: '', deck: '', referral: '' });
  await audit(page);
});

test('draft expiry and keyboard correction of an incomplete review', async ({ page }) => {
  await page.goto('/apply');
  await page.locator('#name').fill('Expired');
  await page.evaluate(key => {
    const draft = JSON.parse(localStorage.getItem(key));
    draft.savedAt = Date.now() - 31 * 86400_000;
    localStorage.setItem(key, JSON.stringify(draft));
  }, draftKey);
  await page.reload();
  await expect(page.locator('#name')).toBeEditable();
  await expect(page.locator('#name')).toHaveValue('');
  expect(await readDraft(page)).toBeNull();
  await page.locator('#step-3').press('Enter');
  await page.locator('#submit').press('Enter');
  await expect(page.locator('#name')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#email')).toBeFocused();
});

test('blocked storage keeps answers in memory and allows submission', async ({ page }) => {
  await page.addInitScript(() => {
    for (const key of ['localStorage', 'sessionStorage']) {
      Object.defineProperty(window, key, { get() { throw new DOMException('Denied', 'SecurityError'); } });
    }
  });
  await page.goto('/apply');
  await expect(page.getByText(/Saving unavailable/)).toBeVisible();
  await founder(page);
  await venture(page);
  await japan(page);
  await expect(page.getByText('Sample Lab', { exact: true })).toBeVisible();
  await page.locator('#submit').click();
  await expect(page.locator('#success')).toBeVisible();
});

test('tabs share current answers, preserve individual navigation and clear together', async ({ context, page }) => {
  await page.goto('/apply');
  await page.locator('#name').fill('Aoi');
  const second = await context.newPage();
  await second.goto('/jp/apply');
  await expect(second.locator('#name')).toHaveValue('Aoi');
  await second.locator('#step-1').click();
  await second.locator('#company').fill('Company');
  await expect(page.locator('#name')).toBeVisible();
  await page.locator('#name').fill('Aoi Test');
  await expect(second.locator('#company')).toHaveValue('Company');
  await second.locator('#step-0').click();
  await expect(second.locator('#name')).toHaveValue('Aoi Test');
  await page.locator('#clear-draft').click();
  await page.locator('#confirm-clear').click();
  await expect(second.locator('#name')).toHaveValue('');
  expect(await readDraft(second)).toBeNull();
});

test('editing after a lost response requires explicit confirmation of a new application', async ({ page }) => {
  await page.goto('/apply');
  await founder(page);
  await venture(page);
  await japan(page);
  const original = await readDraft(page);
  await page.route(api, async route => {
    expect((await route.fetch()).ok()).toBe(true);
    await route.abort();
  }, { times: 1 });
  await page.locator('#submit').click();
  await expect(page.locator('#submit-error')).toBeVisible();
  await page.locator('#edit-1').click();
  await page.locator('#company').fill('Revised Lab');
  await page.locator('#continue').click();
  const conflict = page.waitForResponse(r => r.url().endsWith(api));
  await page.locator('#submit').click();
  expect((await conflict).status()).toBe(409);
  await expect(page.locator('#submit')).toHaveText('Send revised application');
  expect((await readDraft(page)).id).toBe(original.id);
  const sent = await localReceipt(page);
  expect(sent.id).not.toBe(original.id);
  expect(sent.answers.company).toBe('Revised Lab');
});
