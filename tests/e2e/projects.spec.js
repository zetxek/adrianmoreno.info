const { test, expect } = require('@playwright/test');

test.describe('Projects', () => {
  test('/projects/ lists Kayakhagen and links to its page', async ({ page }) => {
    await page.goto('/projects/');
    await expect(page.locator('h1')).toHaveText('Projects');

    await page.getByRole('link', { name: 'Kayakhagen', exact: true }).click();
    await expect(page).toHaveURL(/\/projects\/kayakhagen\/$/);
    await expect(page.locator('h1')).toHaveText('Kayakhagen');
    await expect(page.locator('.project-links a').first()).toHaveAttribute(
      'href',
      'https://kayakhagen.pages.dev'
    );
  });

  test('the footer links to /projects/', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('footer a[href$="/projects/"]')).toHaveCount(1);
  });
});
