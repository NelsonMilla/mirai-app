import { test, expect } from '@playwright/test';

const article = '/blog/eightsix-science';
const speaker = '/2026#speaker-daniel_burger';
const site = 'https://www.miraitech.city';

test.beforeEach(async ({ context, baseURL }) => {
  await context.route('**/*', route =>
    new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
});

test.describe('Server-rendered interview', () => {
  test.use({ javaScriptEnabled: false });

  test('credits the author and interviewee and links each question in JSON-LD', async ({ page }) => {
    await page.goto(article);
    const data = await page.locator('script[type="application/ld+json"]').allTextContents();
    const post = data.map(text => JSON.parse(text)).find(item => item['@type'] === 'BlogPosting');
    expect(post).toMatchObject({
      genre: 'Interview',
      author: { '@type': 'Person', name: 'Nelson Milla' },
      contributor: { '@id': site + speaker },
    });
    expect(post.about).toContainEqual(expect.objectContaining({
      '@type': 'Person', '@id': site + speaker, name: 'Daniel Burger',
    }));

    const headings = await page.locator('.prose h2').evaluateAll(nodes =>
      nodes.map(h => ({ id: h.id, name: h.textContent })));
    expect(headings).toHaveLength(10);
    expect(new Set(headings.map(h => h.id).filter(Boolean)).size).toBe(10);
    expect(post.hasPart).toMatchObject(headings.map(({ id, name }) => ({
      '@type': 'WebPageElement', name, url: site + article + '#' + id,
    })));
  });

  test('interview credits and the speaker card link to each other', async ({ page }) => {
    await page.goto(article);
    const credit = page.locator('.postCredits').getByRole('link', { name: 'Daniel Burger' });
    await expect(credit).toHaveAttribute('href', speaker);
    await credit.click();
    await expect(page).toHaveURL(speaker);
    const back = page.locator('#speaker-daniel_burger').getByRole('link', { name: /Daniel Burger/ });
    await expect(back).toHaveAttribute('href', article);
  });
});

test('a direct question link stays in view as earlier photos load', async ({ page, context }) => {
  await page.goto(article);
  const hash = await page.locator('.prose h2 a').last().getAttribute('href');
  const fresh = await context.newPage();
  const images = Promise.withResolvers();
  await fresh.route('**/*', async route => {
    if (route.request().resourceType() === 'image') await images.promise;
    await route.fallback();
  });
  const photos = fresh.locator('.prose figure img');
  try {
    await fresh.goto(article + hash, { waitUntil: 'domcontentloaded' });
    await expect(photos).toHaveCount(2);
    expect(await photos.evaluateAll(list => list.every(img => img.clientHeight > 0))).toBe(true);
  } finally {
    images.resolve();
  }
  await photos.evaluateAll(list => Promise.all(list.map(img => {
    img.loading = 'eager';
    return img.decode();
  })));
  await expect(fresh.locator('.prose h2:target')).toBeInViewport();
});

test('Copy link keeps only explicit question fragments and drops query parameters', async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { async writeText(text) { window.copiedURL = text; } },
    });
  });
  const tracked = article + '?utm_source=test';
  await page.goto(tracked);
  const question = await page.locator('.prose h2 a').first().getAttribute('href');
  for (const hash of ['', question, '#main']) {
    await page.goto(tracked + hash);
    await page.locator('.byline .copyLink').click();
    await expect.poll(() => page.evaluate(() => window.copiedURL))
      .toBe(baseURL + article + (hash === question ? hash : ''));
  }
});
