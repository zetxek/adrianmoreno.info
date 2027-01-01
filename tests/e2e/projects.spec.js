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

  test('the header links to Projects, and Speaking stays in the footer', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('header nav a[href$="/projects/"]')).toHaveCount(1);
    await expect(page.locator('header nav a[href*="/public-speaking"]')).toHaveCount(0);
    await expect(page.locator('footer a[href*="/public-speaking"]')).toHaveCount(1);
  });

  test('/projects/ lists every project in order', async ({ page }) => {
    await page.goto('/projects/');
    await expect(page.locator('.project-card .card-title')).toHaveText([
      'Denmark How To',
      'Kayakhagen',
      'Teclas',
      'Adritian',
      'QR + Barcode for Garmin',
      'Translate Menu',
    ]);
  });

  test('the homepage lists projects after the experience section', async ({ page }) => {
    await page.goto('/');
    const links = page.locator('#side-projects a');
    await expect(links).toHaveText(['Denmark How To', 'Kayakhagen', 'Teclas', 'Adritian', 'All projects →']);
    await expect(page.locator('#experience-single ~ #side-projects')).toHaveCount(1);
  });
});
