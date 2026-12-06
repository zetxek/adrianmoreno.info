const { test, expect } = require('@playwright/test');

// `/public-speaking/` renders its own <html>/<body> (like /books/ and /archive/),
// with entry cards produced by layouts/public-speaking/summary.html. Before this
// spec existed the page had no h1 at all, its entries started at h5 (so the
// document's highest heading was level 5), and its <section> carried no
// accessible name — so nothing on the page sat inside a landmark.
test.describe('Public speaking list page', () => {
  test('/public-speaking/ has one h1 that names the page and labels its section', async ({ page }) => {
    await page.goto('/public-speaking/');

    const h1 = page.locator('h1');
    await expect(h1).toHaveCount(1);
    await expect(h1).toHaveAccessibleName('Public speaking');

    // The h1 must come first in document order: the entries below are h2, so an
    // h1 placed after them would leave the top of the page without a title.
    const firstHeading = await page.evaluate(() => {
      const h = document.querySelector('h1, h2, h3, h4, h5, h6, [role="heading"]');
      return h ? h.tagName + '#' + h.id : null;
    });
    expect(firstHeading).toBe('H1#public-speaking-title');

    // ...and the section must be labelled by it, otherwise the heading sits in an
    // unnamed <section> that assistive tech does not expose as a region.
    const labelling = await page.evaluate(() => {
      const section = document.getElementById('books');
      if (!section) return null;
      const id = section.getAttribute('aria-labelledby');
      const target = id ? document.getElementById(id) : null;
      return {
        id,
        tag: target ? target.tagName : null,
        text: target ? target.textContent.trim() : '',
      };
    });
    expect(labelling).not.toBeNull();
    expect(labelling.id).toBe('public-speaking-title');
    expect(labelling.tag).toBe('H1');
    expect(labelling.text).toBe('Public speaking');
  });

  test('/public-speaking/ entry titles are h2 and the heading levels never skip', async ({ page }) => {
    await page.goto('/public-speaking/');

    const titles = page.locator('.book-category-content .title');
    const titleCount = await titles.count();
    // Count first, so a broken selector cannot turn the assertions below into a
    // silent no-op.
    expect(titleCount).toBeGreaterThan(5);

    // Every entry title is a level-2 heading rendered at h5 size via the class —
    // the template must not go back to <h5>, which skipped three levels.
    await expect(page.locator('.book-category-content h2.title')).toHaveCount(titleCount);
    await expect(page.locator('.book-category-content h5')).toHaveCount(0);
    await expect(page.locator('.book-category-content h6')).toHaveCount(0);

    // The meta line under each title (duration/date) is not a heading.
    await expect(page.locator('.book-category-content p.h6')).toHaveCount(titleCount);

    const levels = await page.evaluate(() =>
      [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((h) => Number(h.tagName[1]))
    );
    expect(levels.length).toBeGreaterThan(titleCount);
    expect(levels[0]).toBe(1);
    for (let i = 1; i < levels.length; i++) {
      expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
    }
  });
});
