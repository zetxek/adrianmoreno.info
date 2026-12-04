const { test, expect } = require('@playwright/test');

test.describe('/cv page', () => {
  test('renders header, all experience entries, and sidebar', async ({ page }) => {
    await page.goto('/cv/');

    await expect(page.locator('.cv__name')).toHaveText('Adrián Moreno Peña');
    await expect(page.locator('.cv__title')).toHaveText('Engineering Leader');

    const fullEntries = page.locator('.cv-xp__item:not(.cv-xp__item--compact)');
    await expect(fullEntries).toHaveCount(5);

    const compactEntries = page.locator('.cv-xp__item--compact');
    await expect(compactEntries).toHaveCount(3);

    await expect(page.locator('.cv__summary')).toContainText('19 years');
    await expect(page.locator('.cv__qr')).toBeVisible();
    await expect(page.locator('.cv__footer')).toContainText('Last updated');

    await expect(page.locator('.cv__sidebar')).toContainText('Information');
    await expect(page.locator('.cv__sidebar')).toContainText('Education');
    await expect(page.locator('.cv__sidebar')).toContainText('Courses');

    await expect(page.locator('.cv__sidebar')).toContainText('info@adrianmoreno.info');
    await expect(page.locator('.cv__sidebar')).toContainText('Master in Projects Management');

    await page.screenshot({ path: 'test-results/cv.png', fullPage: true });
  });

  test('cover variant renders both pages', async ({ page }) => {
    await page.goto('http://localhost:1313/cv/cover/');

    await expect(page.locator('.cv-cover__greeting')).toContainText('Hello, nice to meet');
    await expect(page.locator('.cv-cover__sidebar')).toContainText('Key highlights');
    await expect(page.locator('.cv-cover__signature')).toHaveText('Adrián Moreno Peña');

    const pages = page.locator('main.cv');
    await expect(pages).toHaveCount(2);

    await expect(page.locator('main.cv').nth(1)).toContainText('Work experience');

    await page.screenshot({ path: 'test-results/cv-cover.png', fullPage: true });
  });

    // WCAG 2.5.8 (Target Size Minimum, AA): the three icon-only links in the
    // Information block are pointer targets with no inline-text exception, so
    // each needs a 24 x 24 px hit box - while the glyph stays 3.6mm and the row
    // keeps its line-height, or the printed CV spills onto an extra page.
    test('sidebar icon links have a 24px target that costs no layout', async ({ page }) => {
        await page.goto('/cv/');

        const icons = page.locator('.cv-info__links a');
        await expect(icons).toHaveCount(3);
        for (let i = 0; i < 3; i++) {
            const box = await icons.nth(i).boundingBox();
            expect(box.width).toBeGreaterThanOrEqual(24);
            expect(box.height).toBeGreaterThanOrEqual(24);
        }

        // The hit box grows around the glyph; the glyph itself is unchanged.
        await expect(page.locator('.cv-info__icon')).toHaveCount(3);
        const glyph = await page.locator('.cv-info__icon').first().boundingBox();
        expect(glyph.height).toBeLessThan(16);

        // 13.6px of row, not 24px: the enlarged box is offset by a negative margin.
        const row = await page.locator('.cv-info__links').boundingBox();
        expect(row.height).toBeLessThan(20);

        // Explicit allowlist of the two axe `target-size` nodes that remain: the
        // tel:/mailto: links are the text of their own <dd>, i.e. the inline-text
        // exception. Asserting them here means losing one is not silent.
        await expect(page.locator('.cv-info__list a[href^="tel:"]')).toHaveCount(1);
        await expect(page.locator('.cv-info__list a[href^="mailto:"]')).toHaveCount(1);
    });
});
