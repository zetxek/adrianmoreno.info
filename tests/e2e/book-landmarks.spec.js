const { test, expect } = require('@playwright/test');

/**
 * `layouts/book/single.html` is one of the three layouts that re-implement
 * `<html><body>` instead of going through the theme's baseof, and the baseof is
 * what supplies `<main class="container">` on every other page. This one put its
 * content in a bare `<section id="book">`, so all 70 book pages shipped without a
 * main landmark: axe reported `landmark-one-main` (WCAG 1.3.1/2.4.1) on each of
 * them, plus `region` for every block outside the page's one named `<nav>` —
 * 29 nodes on /book/deep-work…/, 15 on /book/team-topologies/.
 *
 * The wrapper is now `<main id="book">`, keeping the id and the classes
 * `assets/scss/books.scss` and `static/js/books.js` key on. This spec is the
 * guard: count first, then assert the content actually lives inside it.
 */
const BOOKS = [
 '/book/accelerate/',
 '/book/team-topologies/',
 '/book/deep-work-rules-for-focused-success-in-a-distracted-world/',
];

test.describe('book detail landmarks', () => {
 for (const url of BOOKS) {
 test(`${url} exposes exactly one main landmark holding the book`, async ({ page }) => {
 await page.goto(url);

 // A wrong selector must not be able to pass as a no-op.
 await expect(page.locator('main')).toHaveCount(1);

 const main = page.locator('main#book');
 await expect(main).toHaveCount(1);

 // The title, the detail columns and the previous/next pager are inside it,
 // i.e. the landmark wraps the content and was not added beside it.
 expect(await main.locator('h1.book-single-title').count()).toBe(1);
 expect(await main.locator('#book-viewport').count()).toBe(1);
 expect(await main.locator('nav.book-pager').count()).toBe(1);

 // The skip link's target is unchanged: it still resolves once per page.
 await expect(page.locator('#main-content')).toHaveCount(1);
 });
 }
});
