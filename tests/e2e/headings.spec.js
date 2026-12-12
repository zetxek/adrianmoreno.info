const { test, expect } = require('@playwright/test');

const pages = ['/', '/experience/', '/home/'];

test.describe('Heading structure', () => {
  for (const path of pages) {
    test(`${path} has exactly one h1 and no h1 inside print-only experience descriptions`, async ({ page }) => {
      await page.goto(path);

      const h1Count = await page.evaluate(() => document.querySelectorAll('h1').length);
      expect(h1Count).toBe(1);

      const printDescriptionH1Count = await page.evaluate(
        () => document.querySelectorAll('.experience__description h1').length
      );
      expect(printDescriptionH1Count).toBe(0);
    });
  }

  test('/experience/ h1 is the page title "Experience"', async ({ page }) => {
    await page.goto('/experience/');

    const h1Text = await page.evaluate(() => document.querySelector('h1').textContent.trim());
    expect(h1Text).toBe('Experience');
  });
});

test.describe('Books page heading', () => {
  test('/books/ has exactly one h1 that names the page and labels its section', async ({ page }) => {
    await page.goto('/books/');

    // Count first, so a wrong selector cannot make the assertions below vacuous.
    const h1Count = await page.evaluate(() => document.querySelectorAll('h1').length);
    expect(h1Count).toBe(1);

    await expect(page.locator('h1')).toHaveAccessibleName('Books');

    // The h1 must be the first heading in document order: the page's 12 book
    // categories are <h2>, so a level-1 heading below them would be a skip.
    const firstHeading = await page.evaluate(() => {
      const h = document.querySelector('h1, h2, h3, h4, h5, h6, [role="heading"]');
      return h ? h.tagName + '#' + h.id : null;
    });
    expect(firstHeading).toBe('H1#books-title');

    // ...and the section must be labelled by it, otherwise the heading sits in
    // an unnamed <section> that is not exposed as a landmark.
    const labelling = await page.evaluate(() => {
      const section = document.getElementById('books');
      if (!section) return null;
      const id = section.getAttribute('aria-labelledby');
      const target = id ? document.getElementById(id) : null;
      return { id, tag: target ? target.tagName : null, text: target ? target.textContent.trim() : '' };
    });
    expect(labelling).not.toBeNull();
    expect(labelling.id).toBe('books-title');
    expect(labelling.tag).toBe('H1');
    expect(labelling.text).toBe('Books');
  });
});
