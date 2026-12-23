const { test, expect } = require('@playwright/test');

// static/js/books.js centres the active category pill in the horizontally
// scrolling nav, on load and while reading. It must only ever scroll the nav:
// the hero pushes the nav below the fold, so scrolling the pill into view
// also scrolled the page, and /books/ opened past its own hero.
test.describe('Books category nav', () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    test(`/books/ opens at the top of the page at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/books/');

      // The active pill proves the script has run; then give a smooth scroll
      // time to start before reading the position.
      await expect(page.locator('.book-nav-link.active')).toHaveCount(1);
      await page.waitForTimeout(500);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
    });
  }

  test('the nav follows the active category without moving the page', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/books/');

    const last = page.locator('.book-nav-link').last();
    await expect(last).not.toBeInViewport();

    const target = await page.evaluate(() => {
      const heading = [...document.querySelectorAll('h2.book-category')].pop();
      const top = Math.round(heading.getBoundingClientRect().top + window.scrollY - 200);
      window.scrollTo({ top, behavior: 'instant' });
      return Math.round(window.scrollY);
    });

    await expect(last).toHaveClass(/active/);
    await expect(last).toBeInViewport({ ratio: 0.9 });
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - target)).toBeLessThanOrEqual(1);
  });
});

test.describe('Books cinematic spotlight, search, and reading room', () => {
  test('breadcrumb clears the fixed header and hero spotlight switches cleanly with decoded cover images', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/books/');

    const clearance = await page.evaluate(() => {
      const header = document.getElementById('header');
      const crumb = document.querySelector('#breadcrumb-bar .breadcrumbs');
      if (!header || !crumb) return null;
      return crumb.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
    });
    expect(clearance).not.toBeNull();
    expect(clearance).toBeGreaterThanOrEqual(-2);

    const picks = page.locator('[data-hero-pick]');
    const totalPicks = await picks.count();
    expect(totalPicks).toBeGreaterThan(5);

    const thirdPick = picks.nth(2);
    const expectedTitle = await thirdPick.getAttribute('data-title');
    await thirdPick.click();

    await expect(page.locator('[data-hero-title]')).toHaveText(expectedTitle);
    await expect(page.locator('[data-hero-counter]')).toContainText('03 /');

    // Guard against URL-encoded srcset strings failing to load when switching hero covers.
    const heroImgLoaded = await page.evaluate(async () => {
      const img = document.querySelector('.book-hero-poster img');
      if (!img) return false;
      if (!img.complete) {
        await new Promise((resolve) => {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
        });
      }
      return img.complete && img.naturalWidth > 0;
    });
    expect(heroImgLoaded).toBe(true);

    // Clicking "Read note" opens the spotlighted book directly in the reading room dialog.
    await page.locator('[data-hero-cta]').click();
    const modal = page.locator('.book-detail-modal');
    await expect(modal).toHaveClass(/show/);
    await expect(modal.locator('#book-detail-title')).toHaveText(expectedTitle);

    // Next button / ArrowRight advances through the shelf inside the modal.
    await page.keyboard.press('ArrowRight');
    await expect(modal.locator('#book-detail-title')).not.toHaveText(expectedTitle);
  });

  test('search and filter toolbar narrows books live and resets cleanly', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/books/');

    await page.locator('[data-book-filter="featured"]').click();
    await expect(page.locator('#book-filter-status')).toBeVisible();
    await expect(page.locator('#book-filter-status')).toContainText('15 books');

    const search = page.locator('#book-search');
    await search.fill('Tony Fadell');
    await expect(page.locator('#book-filter-status')).toContainText('1 book');
    await expect(page.locator('[data-book-item]:not([hidden]) .book-title')).toHaveText(['Build']);

    await page.locator('[data-book-search-clear]').click();
    await page.locator('[data-book-filter="all"]').click();
    await expect(page.locator('#book-filter-status')).toBeHidden();
    expect(await page.locator('[data-book-item]:not([hidden])').count()).toBeGreaterThanOrEqual(70);
  });

  test('single book cover column stays sticky beside long reviews on desktop', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/book/accelerate/');

    const topBefore = await page.locator('.book-single-aside').evaluate((el) => el.getBoundingClientRect().top);
    await page.evaluate(() => window.scrollTo({ top: 260, behavior: 'instant' }));
    await page.waitForTimeout(100);
    const topAfter = await page.locator('.book-single-aside').evaluate((el) => el.getBoundingClientRect().top);

    expect(topBefore).toBeGreaterThan(50);
    expect(topAfter).toBeGreaterThan(50);
  });
});
