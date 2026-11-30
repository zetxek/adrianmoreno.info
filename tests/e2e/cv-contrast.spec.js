const { test, expect } = require('@playwright/test');

// The two CV layouts are the only pages on the site that carry their own palette
// (assets/scss/cv.scss) instead of the theme's, so nothing else guards them: axe found
// 37 color-contrast nodes across /cv/ + /cv/cover/ (4.13:1 teal on the sidebar, 4.39:1 and
// 4.01:1 white-on-teal softened by opacity) before the palette was corrected. Assert the
// *computed* contrast, not the colour values, so a future palette edit cannot slip below
// the 4.5:1 WCAG 1.4.3 AA floor without failing here.
const MIN_RATIO = 4.5;

const PALETTE = {
 '/cv/': { '.cv__title': 1, '.cv__updated': 1, '.cv__section-title': 5, '.cv-skills__label': 3, '.cv-info__list dt': 6, '.cv-edu__school': 2, '.cv-xp__company': 8, '.cv-cover__greeting': 0 },
 '/cv/cover/': { '.cv__title': 2, '.cv__updated': 2, '.cv__section-title': 6, '.cv-skills__label': 3, '.cv-info__list dt': 6, '.cv-edu__school': 2, '.cv-xp__company': 8, '.cv-cover__greeting': 1 },
};

// Removed from the page afterwards; resolution/rounding follows axe-core so the two agree.
const measure = (selectors) => {
 const parse = (str) => {
  const m = str.match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
  return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
 };
 const channel = (c) => {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
 };
 const luminance = (c) => 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
 const blend = (fg, bg) => ({
  r: fg.r * fg.a + bg.r * (1 - fg.a),
  g: fg.g * fg.a + bg.g * (1 - fg.a),
  b: fg.b * fg.a + bg.b * (1 - fg.a),
  a: 1,
 });
 const background = (el) => {
  const layers = [];
  for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
   const c = parse(getComputedStyle(node).backgroundColor);
   if (!c || c.a === 0) continue;
   layers.push(c);
   if (c.a === 1) break;
  }
  return layers.reverse().reduce((bg, layer) => blend(layer, bg), { r: 255, g: 255, b: 255, a: 1 });
 };

 return selectors.map((selector) => {
  const els = Array.from(document.querySelectorAll(selector));
  const ratios = els.map((el) => {
   const cs = getComputedStyle(el);
   const fg = parse(cs.color);
   fg.a *= parseFloat(cs.opacity);
   const bg = background(el);
   const ink = blend(fg, bg);
   const [hi, lo] = [luminance(ink), luminance(bg)].sort((a, b) => b - a);
   return Math.round(((hi + 0.05) / (lo + 0.05)) * 1000) / 1000;
  });
  return { selector, count: els.length, worst: ratios.length ? Math.min(...ratios) : null };
 });
};

for (const [route, expected] of Object.entries(PALETTE)) {
 test(`${route} CV palette clears WCAG AA text contrast`, async ({ page }) => {
  await page.goto(route);
  const measured = await page.evaluate(measure, Object.keys(expected));

  for (const { selector, count } of measured) {
   expect(`${selector}:${count}`).toBe(`${selector}:${expected[selector]}`);
  }

  for (const { selector, worst } of measured) {
   if (worst === null) continue;
   expect(worst, `${selector} on ${route}`).toBeGreaterThanOrEqual(MIN_RATIO);
  }
 });
}