const { test, expect } = require('@playwright/test');

// static/js/books.js builds the book-detail dialog out of Bootstrap's modal
// classes, but the theme's curated Bootstrap import list (assets/scss/
// adritian.scss) ships only the components its own layouts use — so `.modal`,
// `.modal-dialog`, `.modal-backdrop` and `.btn-close` arrive only through the
// site's own assets/scss/books.scss. Without that import the dialog is an
// invisible ~400px-tall block at the very end of every book page (whose
// JS-injected empty <h2> axe reports as `empty-heading`), opening a book
// scrolls the page to the bottom instead of showing an overlay, and the close
// control renders as an unstyled ~16x6px stump with no icon.
//
// These assertions are the guard for that import: they check the component's
// behaviour (hidden until opened, fixed overlay, painted backdrop, visible
// close icon, Escape restores focus), never a hand-copied pixel value.

test.describe('Book detail dialog', () => {
 test('stays hidden on a book page until a card is opened', async ({ page }) => {
 await page.goto('/book/accelerate/');

 // The dialog is appended on load on every page that runs books.js; assert it
 // exists first so a wrong selector cannot turn this into a passing no-op.
 await expect(page.locator('.book-detail-modal')).toHaveCount(1);
 await expect(page.locator('.book-detail-modal')).toHaveCSS('display', 'none');

 // An un-styled dialog is a static block that adds dead space below the
 // footer: the page must end at the footer, not after a hidden panel.
 const overflow = await page.evaluate(() => {
 const footer = document.querySelector('footer');
 if (!footer) return null;
 return Math.round(document.documentElement.scrollHeight - (footer.getBoundingClientRect().bottom + window.scrollY));
 });
 expect(overflow).not.toBeNull();
 expect(overflow).toBeLessThan(120);
 });

 test('opens as a fixed overlay with a backdrop, title and close button', async ({ page }) => {
 await page.goto('/books/');

 const cards = page.locator('.book-card-link');
 expect(await cards.count()).toBeGreaterThan(10);

 const firstCard = cards.first();
 const cardTitle = (await firstCard.locator('.book-title').innerText()).trim();
 await firstCard.click();

 const modal = page.locator('.book-detail-modal');
 await expect(modal).toHaveClass(/show/);
 await expect(modal).toHaveCSS('position', 'fixed');
 await expect(modal).toHaveCSS('z-index', '1055');

 // The dialog is labelled by the book it opened, and the heading has text.
 await expect(modal.locator('#book-detail-title')).toHaveText(cardTitle);

 // And it covers the viewport instead of sitting in the document flow, where
 // Bootstrap's JS had to scroll the page down to reveal it.
 const modalBox = await modal.boundingBox();
 const viewport = page.viewportSize();
 expect(Math.round(modalBox.width)).toBe(viewport.width);
 expect(Math.round(modalBox.height)).toBe(viewport.height);

 // A painted backdrop (Bootstrap's `.modal-backdrop.show` is 0.5 black); an
 // un-styled `.modal-backdrop` div exists too, just with no sizes or fill.
 const backdrop = page.locator('.modal-backdrop');
 await expect(backdrop).toHaveCount(1);
 await expect(backdrop).toHaveCSS('opacity', '0.5');
 await expect(backdrop).toHaveCSS('background-color', 'rgb(0, 0, 0)');

 // The close control carries Bootstrap's SVG glyph; without `.btn-close` it
 // has no background image and collapses to a sliver.
 const close = modal.locator('.btn-close');
 await expect(close).toHaveCount(1);
 const closeBox = await close.boundingBox();
 expect(closeBox.width).toBeGreaterThanOrEqual(16);
 expect(closeBox.height).toBeGreaterThanOrEqual(16);
 const closeBg = await close.evaluate((el) => getComputedStyle(el).backgroundImage);
 expect(closeBg).toContain('data:image/svg+xml');

 // Bootstrap ignores Escape while the show transition is still running.
 await page.waitForTimeout(250);
 await page.keyboard.press('Escape');
 await expect(modal).toHaveCSS('display', 'none');
 await expect(page.locator('.modal-backdrop')).toHaveCount(0);
 await expect(firstCard).toBeFocused();
 });

 test('fills the screen on a narrow viewport', async ({ page }) => {
 // `.modal-fullscreen-sm-down` on the dialog: the component's responsive
 // variant, which only exists once the modal Sass is compiled in.
 await page.setViewportSize({ width: 390, height: 844 });
 await page.goto('/books/');

 const cards = page.locator('.book-card-link');
 expect(await cards.count()).toBeGreaterThan(10);
 await cards.first().click();

 const dialog = page.locator('.book-detail-modal .modal-dialog');
 await expect(dialog).toHaveCount(1);
 // Waits out the mobile "spine open" transition, which shows the dialog late.
 await expect(dialog).toBeVisible();

 const box = await dialog.boundingBox();
 expect(Math.round(box.width)).toBe(390);
 expect(Math.round(box.y)).toBeLessThanOrEqual(1);
 expect(Math.round(box.height)).toBeGreaterThanOrEqual(840);
 });
});