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
