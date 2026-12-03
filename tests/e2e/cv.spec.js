const { test, expect } = require('@playwright/test');

test.describe('/cv page', () => {
  test('renders header, all experience entries, and sidebar', async ({ page }) => {
    await page.goto('/cv/');

    await expect(page.locator('main > .cv')).toHaveCount(1);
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

  test('cover variant renders both pages in one main landmark', async ({ page }) => {
  await page.goto('/cv/cover/');

    await expect(page.locator('.cv-cover__greeting')).toContainText('Hello, nice to meet');
    await expect(page.locator('.cv-cover__sidebar')).toContainText('Key highlights');
    await expect(page.locator('.cv-cover__signature')).toHaveText('Adrián Moreno Peña');

    // One document holding two A4 sheets: exactly one main landmark, with both parts inside it.
    await expect(page.locator('main')).toHaveCount(1);
    const sheets = page.locator('main > .cv');
    await expect(sheets).toHaveCount(2);
    await expect(sheets.nth(0)).toHaveClass(/cv--cover/);
    await expect(sheets.nth(1)).toContainText('Work experience');

    // The two sidebars are complementary landmarks, so their accessible names must differ.
    const sidebars = page.locator('aside');
    await expect(sidebars).toHaveCount(2);
    await expect(sidebars.nth(0)).toHaveAccessibleName('Key highlights');
    await expect(sidebars.nth(1)).toHaveAccessibleName('Skills, information and education');

    await page.screenshot({ path: 'test-results/cv-cover.png', fullPage: true });
  });
});
