const { test, expect } = require('@playwright/test');

// WCAG 2.1 1.4.1 (Use of Colour, level A): a link that sits inside a run of
// text and is set apart from it by colour alone is not distinguishable without
// colour perception. On the CV pages the palette renders `.cv-xp__company` in
// $teal-ink inside the surrounding sentence, so the anchor needs a non-colour
// cue — the underline. The guard reads the computed value rather than the
// stylesheet, so a future rule that re-declares `text-decoration: none` on a
// more specific selector cannot quietly undo it.
const ROUTES = ['/cv/', '/cv/cover/'];
const COMPANY_ANCHORS = 8;

for (const route of ROUTES) {
 test(`${route} inline company links carry a non-colour cue`, async ({ page }) => {
  await page.goto(route);

  // Count first: a selector that matches nothing must not pass as a no-op.
  const anchors = page.locator('a.cv-xp__company');
  await expect(anchors).toHaveCount(COMPANY_ANCHORS);

  for (let i = 0; i < COMPANY_ANCHORS; i++) {
   const anchor = anchors.nth(i);
   const name = (await anchor.textContent()).trim();
   const decoration = await anchor.evaluate((el) => getComputedStyle(el).textDecorationLine);
   expect(decoration, `"${name}" on ${route}`).toContain('underline');
  }
 });
}