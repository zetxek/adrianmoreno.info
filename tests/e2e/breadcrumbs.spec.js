const { test, expect } = require('@playwright/test');

// Every route that renders the theme's breadcrumb: one landing page per section
// plus a detail page per layout that re-implements <html><body> or overrides
// single.html. `/` renders no breadcrumb (nor a BreadcrumbList), so it is not here.
const routes = [
 '/blog/',
 '/blog/feedback-isnt-attack-its-a-gift/',
 '/books/',
 '/archive/',
 '/public-speaking/',
 '/public-speaking/2024-04-17-incidentio/',
 '/book/accelerate/',
 '/experience/',
 '/privacy/',
];

test.describe('Breadcrumbs', () => {
 for (const path of routes) {
 test(`${path} breadcrumb links have an accessible name`, async ({ page }) => {
 await page.goto(path);

 const links = page.locator('.breadcrumbs .breadcrumb-link');
 const count = await links.count();
 expect(count).toBeGreaterThanOrEqual(1);

 // A crumb whose label resolves to empty text renders a focusable link that
 // announces nothing (WCAG 2.4.4 / 4.1.2, axe `link-name`).
 for (let i = 0; i < count; i += 1) {
 await expect(links.nth(i)).toHaveAccessibleName(/\S/);
 }
 });

 test(`${path} breadcrumb texts are never empty`, async ({ page }) => {
 await page.goto(path);

 const texts = page.locator('.breadcrumbs .breadcrumb-text');
 const count = await texts.count();
 // Home + the current page at minimum; detail pages add their section.
 expect(count).toBeGreaterThanOrEqual(2);

 for (let i = 0; i < count; i += 1) {
 await expect(texts.nth(i)).toHaveText(/\S/);
 }
 });

 test(`${path} BreadcrumbList structured data names every item`, async ({ page }) => {
 await page.goto(path);

 const lists = await page.evaluate(() => {
 const found = [];
 for (const el of document.querySelectorAll('script[type="application/ld+json"]')) {
 let data;
 try {
 data = JSON.parse(el.textContent);
 } catch (error) {
 continue;
 }
 for (const node of Array.isArray(data) ? data : [data]) {
 if (node && node['@type'] === 'BreadcrumbList') {
 found.push((node.itemListElement || []).map((item) => item.name));
 }
 }
 }
 return found;
 });

 expect(lists.length).toBe(1);
 expect(lists[0].length).toBeGreaterThanOrEqual(2);

 for (const name of lists[0]) {
 expect(String(name || '').trim()).not.toBe('');
 }
 });
 }
});