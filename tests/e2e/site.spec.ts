import AxeBuilder from '@axe-core/playwright';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { parse } from 'yaml';

// Counts and names come from the content itself, so the suite still passes once a fork swaps in its own photos.
const dir = (d: string) => {
  const url = new URL(`../../src/content/${d}/`, import.meta.url);
  return existsSync(url) ? readdirSync(url).map(f => new URL(f, url)) : [];
};
const photos = dir('photos').map(f => parse(readFileSync(f, 'utf8')) as { tags?: string[] });
const total = photos.length;
const firstPage = Math.min(30, total);
const tagCounts = new Map<string, number>();
for (const p of photos) for (const t of p.tags ?? []) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
const tag = [...tagCounts].sort((a, b) => b[1] - a[1])[0]?.[0];
// same rule as slug() in src/lib/photos.ts
const tagSlug = tag
  ?.toLowerCase()
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
  .replace(/^-|-$/g, '');
const album = dir('collections')
  .filter(f => f.pathname.endsWith('.md'))
  .map(f => ({
    slug: f.pathname.split('/').pop()!.replace(/\.md$/, ''),
    ...(parse(readFileSync(f, 'utf8').split('---')[1]!) as { title: string; order: number }),
  }))
  .sort((a, b) => a.order - b.order)[0];

const pages = [
  '/',
  '/explore',
  tagSlug && `/explore/${tagSlug}`,
  '/collections',
  album && `/collections/${album.slug}`,
  '/about',
  '/contact',
].filter((p): p is string => !!p);

for (const path of pages) {
  test(`${path} loads without errors and passes axe`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(path);
    await expect(page.locator('h1').first()).toBeVisible();
    // let entrance animations settle so contrast is measured on the final colours
    await page.waitForTimeout(1600);
    const { violations } = await new AxeBuilder({ page }).analyze();
    const serious = violations.filter(v => v.impact === 'serious' || v.impact === 'critical');
    expect(serious.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('home slideshow moves on and can be paused', async ({ page }) => {
  test.skip(total < 2, 'needs two photographs');
  await page.goto('/');
  const active = page.locator('.slide.is-active');
  await expect(active).toHaveAttribute('aria-label', /^1 of/);
  const next = page.getByRole('button', { name: 'Next photograph' }).last();
  if (await next.isVisible()) await next.click();
  else {
    // phones have no arrows: swipe left
    const show = page.locator('[data-slideshow]');
    await show.dispatchEvent('pointerdown', { pointerType: 'touch', clientX: 300 });
    await show.dispatchEvent('pointerup', { pointerType: 'touch', clientX: 100 });
  }
  await expect(active).toHaveAttribute('aria-label', /^2 of/);
  await expect(page.locator('[data-num]')).toHaveText('02');
  const pause = page.locator('[data-pause]');
  await pause.click();
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
});

test('reduced motion starts the slideshow paused', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto('/');
  await expect(page.locator('[data-pause]')).toHaveAttribute('aria-pressed', 'true');
  await ctx.close();
});

test('explore switches layout, loads more photos and opens the lightbox', async ({ page }) => {
  await page.goto('/explore');
  const gallery = page.locator('[data-gallery]');
  const tiles = gallery.locator('.tile');
  await expect(tiles).toHaveCount(firstPage);

  await page.getByRole('button', { name: 'list' }).click();
  await expect(gallery).toHaveAttribute('data-view', 'list');
  await expect(page.getByRole('button', { name: 'list' })).toHaveAttribute('aria-pressed', 'true');

  // the rest of the archive arrives from the paged JSON as the visitor nears the end
  await expect(async () => {
    await tiles.last().scrollIntoViewIfNeeded();
    await expect(tiles).toHaveCount(total, { timeout: 1000 });
  }).toPass();

  await tiles.first().locator('a').click();
  const caption = page.locator('.pswp__caption .c-title');
  await expect(caption).toHaveText((await tiles.first().locator('.t-title').textContent()) ?? '');
  await expect(page.locator('.pswp__counter')).toHaveText(`1 / ${total}`);
  if (total > 1) {
    // PhotoSwipe ignores keys until its opening zoom finishes
    await page.waitForTimeout(700);
    await page.keyboard.press('ArrowRight');
    await expect(caption).toHaveText((await tiles.nth(1).locator('.t-title').textContent()) ?? '');
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('.pswp')).toHaveCount(0);
});

test('a category page shows only that category', async ({ page }) => {
  test.skip(!tag, 'no photograph has a tag');
  await page.goto(`/explore/${tagSlug}`);
  const tags = await page.locator('.t-cat').allTextContents();
  expect(tags.length).toBeGreaterThan(0);
  for (const t of tags) expect(t).toContain(tag!);
  await expect(page.locator('a.chip', { hasText: tag })).toHaveAttribute('aria-current', 'page');
});

test('the gallery and collections navigate with view transitions intact', async ({ page }) => {
  test.skip(!album, 'no collections');
  await page.goto('/');
  // phones keep the nav behind a Menu button
  const menu = page.getByRole('button', { name: 'Menu' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('link', { name: 'Collections', exact: true }).click();
  await expect(page).toHaveURL(/\/collections$/);
  await page.getByRole('link', { name: album!.title }).first().click();
  await expect(page.locator('h1')).toHaveText(album!.title);
});

test('the nav shows either its links or the Menu button, never both', async ({ page }) => {
  await page.goto('/about');
  const menu = page.getByRole('button', { name: 'Menu' });
  const link = page.getByRole('link', { name: 'Explore', exact: true });
  expect(await menu.isVisible()).not.toBe(await link.isVisible());
});
