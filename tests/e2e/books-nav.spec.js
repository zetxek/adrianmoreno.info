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
    const expectedCover = await thirdPick.getAttribute('data-cover-1x');
    await thirdPick.click();

    await expect(page.locator('[data-hero-title]')).toHaveText(expectedTitle);
    await expect(page.locator('[data-hero-counter]')).toContainText('03 /');

    await expect(page.locator('.book-hero-poster img')).toHaveAttribute('src', expectedCover);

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

    // Next button / ArrowRight advances through the shelf inside the modal, in
    // grid order; a book listed in two categories counts once.
    const nextTitle = await page.evaluate((title) => {
      const titles = [...document.querySelectorAll('.book-card-link[data-book-trigger]')].map((t) => t.dataset.title);
      const unique = [...new Set(titles)];
      return unique[unique.indexOf(title) + 1];
    }, expectedTitle);
    await page.keyboard.press('ArrowRight');
    await expect(modal.locator('#book-detail-title')).toHaveText(nextTitle);

    // Closing returns to the control that opened the dialog, not the last book read.
    // Bootstrap focuses the dialog once it is open, and ignores Escape until then.
    await expect(modal).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
    await expect(page.locator('[data-hero-cta]')).toBeFocused();
  });

  test('search and filter toolbar narrows books live and resets cleanly', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/books/');

    const visibleCards = page.locator('[data-book-item]').filter({ visible: true });
    const visibleSections = page.locator('[data-book-section]').filter({ visible: true });
    const allCards = await visibleCards.count();
    const allSections = await visibleSections.count();
    expect(allCards).toBeGreaterThanOrEqual(70);

    await page.locator('[data-book-filter="featured"]').click();
    await expect(page.locator('#book-filter-status')).toBeVisible();
    await expect(page.locator('#book-filter-status')).toContainText('15 books');

    const search = page.locator('#book-search');
    await search.fill('Tony Fadell');
    await expect(page.locator('#book-filter-status')).toContainText('1 book');
    await expect(visibleCards.locator('.book-title')).toHaveText(['Build']);
    await expect(visibleSections).toHaveCount(1);

    await page.locator('[data-book-search-clear]').click();
    await page.locator('[data-book-filter="all"]').click();
    await expect(page.locator('#book-filter-status')).toBeHidden();
    await expect(visibleCards).toHaveCount(allCards);
    await expect(visibleSections).toHaveCount(allSections);
  });

  test('a category link reveals a section that the search has hidden', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/books/');
    const category = page.locator('[data-hero-cat]');
    const section = page.locator(`[data-book-section="${(await category.getAttribute('href')).slice(1)}"]`);

    await page.locator('#book-search').fill('zzzz');
    await expect(section).toBeHidden();
    await category.click();
    await expect(section.locator('h2')).toBeInViewport();
    await expect(page.locator('#book-search')).toHaveValue('');
  });

  test('a category link in the dialog closes it and moves focus to that category', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/books/');
    // "&" in the name: the link must use the heading id that Hugo generated.
    const heading = page.locator('h2.book-category', { hasText: 'Sport & performance' });
    await page.locator('[data-book-section]', { has: heading }).locator('.book-card-link').first().click();
    const modal = page.locator('.book-detail-modal');
    await expect(modal).toHaveClass(/show/);

    await modal.locator('.book-detail-cat', { hasText: 'Sport & performance' }).click();
    await expect(modal).toBeHidden();
    await expect(heading.locator('a')).toBeFocused();
    await expect(heading).toBeInViewport();
  });

  test('the dialog shows a note that contains only an image', async ({ page }) => {
    await page.goto('/books/');
    const card = page.locator('.book-card').first();
    await card.locator('template').evaluate((el) => { el.innerHTML = '<p><img src="/img/goodreads.svg" alt=""></p>'; });
    await card.locator('.book-card-link').click();
    await expect(page.locator('.book-detail-content img')).toHaveCount(1);
    await expect(page.locator('.book-detail-empty-note')).toHaveCount(0);
  });

  test('a cover that fails to load does not keep the previous spine color', async ({ page }) => {
    await page.goto('/books/');
    const spine = () => page.locator('.book-hero-poster [data-book-3d]').evaluate((el) => el.style.getPropertyValue('--spine-c1'));
    await expect.poll(spine).not.toBe('');
    const pick = page.locator('[data-hero-pick]').nth(2);
    await pick.evaluate((el) => {
      el.setAttribute('data-cover-1x', '/missing.webp');
      el.setAttribute('data-cover-2x', '/missing-2x.webp');
    });
    await pick.click();
    await expect.poll(spine).toBe('');
  });

  test('covers list each srcset width once', async ({ page }) => {
    await page.goto('/books/');
    const repeated = await page.locator('img[srcset]').evaluateAll((imgs) =>
      imgs.map((img) => img.srcset).filter((srcset) => {
        const widths = srcset.match(/\d+w/g) || [];
        return new Set(widths).size !== widths.length;
      }));
    expect(repeated).toEqual([]);
  });

  test('single book cover column stays sticky beside long reviews on desktop', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/book/accelerate/');

    const aside = page.locator('.book-single-aside');
    await expect(aside).toHaveCSS('position', 'sticky');
    const read = () => aside.evaluate((el) => {
      const column = el.parentElement.getBoundingClientRect();
      const rect = el.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, columnTop: column.top, columnBottom: column.bottom, stuckAt: parseFloat(getComputedStyle(el).top) };
    });

    // Two offsets past the threshold: the column moves, the cover does not.
    const columnTops = [];
    for (const y of [260, 340]) {
      await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
      await expect.poll(async () => { const r = await read(); return Math.abs(r.top - r.stuckAt); }).toBeLessThanOrEqual(1);
      const r = await read();
      expect(r.top).toBeGreaterThan(r.columnTop);
      expect(r.bottom).toBeLessThanOrEqual(r.columnBottom + 1);
      columnTops.push(r.columnTop);
    }
    expect(columnTops[0] - columnTops[1]).toBeGreaterThan(50);

    // At the end of the column the cover leaves with it.
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    const end = await read();
    expect(end.bottom).toBeLessThanOrEqual(end.columnBottom + 1);
  });
});
