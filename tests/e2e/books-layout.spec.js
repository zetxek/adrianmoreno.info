const { test, expect } = require('@playwright/test');

// Layout and feedback details of /books/ and /book/<slug>/ that static/js/books.js
// and assets/scss/books.scss own together.

const box = (page, selector) =>
  page.locator(selector).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
  });

test.describe('Books layout at 1280px', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
  });

  test('the parked prev/next panels cast no shadow into the page', async ({ page }) => {
    await page.goto('/book/accelerate/');
    const cards = page.locator('.book-scrollnav-overlay .book-pager-card');
    await expect(cards).toHaveCount(2);
    for (let i = 0; i < 2; i++) await expect(cards.nth(i)).toHaveCSS('box-shadow', 'none');
  });

  test('the pinned nav sits flush under the header, centred, on the page column', async ({ page }) => {
    await page.goto('/books/');
    await page.evaluate(() => window.scrollTo({ top: 2600, behavior: 'instant' }));
    await expect(page.locator('#book-nav')).toHaveClass(/is-pinned/);

    // The header animates its height for 0.35s after the scroll; the bar has to
    // follow it to the end, so let that start before polling.
    await page.waitForTimeout(600);
    await expect
      .poll(async () => {
        const gap = (await box(page, '#book-nav')).top - (await box(page, '#header')).bottom;
        return Math.abs(gap);
      }, { timeout: 10000 })
      .toBeLessThanOrEqual(1);

    const nav = await box(page, '#book-nav');
    const pill = await box(page, '.book-nav-link.active');
    expect(Math.abs(pill.top - nav.top - (nav.bottom - pill.bottom))).toBeLessThanOrEqual(2);

    const list = await box(page, '.book-nav-list');
    const column = await box(page, '.book-category');
    expect(Math.abs(list.left - column.left)).toBeLessThanOrEqual(2);
  });

  test('searching brings results into view, announces them, and counts in the singular', async ({ page }) => {
    await page.goto('/books/');
    const status = page.locator('#book-filter-status');

    await page.locator('#book-search').fill('Tony Fadell');
    await expect(page.locator('[data-book-section]:not([hidden]) .book-category-eyebrow')).toContainText(/1 book$/i);
    await expect(page.locator('[data-book-item]:not([hidden]) .book-cover').first()).toBeInViewport({ ratio: 0.5 });

    await page.locator('#book-search').fill('zzzz');
    await expect(status).toHaveText('No books match');
  });

  test('changing the spotlight announces the new book', async ({ page }) => {
    await page.goto('/books/');
    const pick = page.locator('[data-hero-pick]').nth(2);
    await pick.click();
    await expect(page.locator('[data-hero-live]')).toContainText(await pick.getAttribute('data-title'));
  });

  test('neighbouring small categories share a row and keep the grid card width', async ({ page }) => {
    await page.goto('/books/');
    const pair = page.locator('.book-section--compact');
    expect(await pair.count()).toBeGreaterThanOrEqual(2);
    const read = (l) => l.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top, width: el.querySelector('.book-item').getBoundingClientRect().width };
    });
    const a = await read(pair.nth(0));
    const b = await read(pair.nth(1));
    const full = await read(page.locator('.book-section:not(.book-section--compact)').first());
    expect(Math.abs(a.top - b.top)).toBeLessThanOrEqual(1);
    expect(Math.abs(a.width - full.width)).toBeLessThanOrEqual(1);

    // Both headings are level, so the pill has to follow the one asked for, also
    // when the page is already in place and does not scroll.
    for (const i of [0, 1, 0, 1]) {
      const id = await pair.nth(i).getAttribute('data-book-section');
      const pill = page.locator(`.book-nav-link[href="#${id}"]`);
      await pill.click();
      await page.waitForTimeout(900);
      await expect(pill).toHaveClass(/active/);
    }
  });
});

test('on a phone, search comes before the intro and the hero stays compact', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/books/');
  expect((await box(page, '.book-toolbar')).bottom).toBeLessThanOrEqual((await box(page, '.book-intro')).top);
  // The cover sits beside the title, not above it. Asserted as layout, because
  // absolute heights depend on the platform's fonts.
  const poster = await box(page, '.book-hero-poster');
  const title = await box(page, '.book-hero-title');
  expect(title.left).toBeGreaterThanOrEqual(poster.right);
  expect(title.top).toBeLessThan(poster.bottom);
});
