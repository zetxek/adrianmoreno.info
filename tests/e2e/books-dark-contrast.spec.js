const { test, expect } = require('@playwright/test');

// The book pages carry their own muted grey (`#6c757d`) for the meta lines, and the
// in-page prev/next pager colours its label with the accent teal. Both are light-surface
// choices: on the dark scheme's #181818 / #1e1e1e surfaces they measured 3.78:1 and
// 3.67:1 (axe color-contrast, serious) on all 70 /book/* pages — 598 nodes — while the
// sibling author/date lines were already overridden to translucent white.
//
// The fix follows the existing idioms: the years join the `.book-author` group
// (rgba(255,255,255,.7) -> 9.12:1) and the pager label uses the theme's dark-mode link
// colour (`--bs-link-color`, #8dada9 -> 6.89:1) instead of the accent, which is a
// background colour on that surface. Assert the *computed* contrast rather than the
// colour values, so a future palette edit cannot slip back under the floor.
const MIN_RATIO = 4.5;

const CASES = [
  { url: '/books/', selectors: ['.book-year'] },
  { url: '/book/accelerate/', selectors: ['.book-year', '.book-single-year', '.book-pager-label'] },
];

// Resolution/rounding follows axe-core so the two agree.
const measure = (selector) => {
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

  const els = Array.from(document.querySelectorAll(selector));
  return els.map((el) => {
    const cs = getComputedStyle(el);
    const fg = parse(cs.color);
    fg.a *= parseFloat(cs.opacity);
    const bg = background(el);
    const ink = blend(fg, bg);
    const [hi, lo] = [luminance(ink), luminance(bg)].sort((a, b) => b - a);
    return Math.round(((hi + 0.05) / (lo + 0.05)) * 1000) / 1000;
  });
};

const schemeOf = () => document.documentElement.getAttribute('data-bs-theme');

for (const { url, selectors } of CASES) {
  test(`${url} book meta text clears WCAG AA contrast in both schemes`, async ({ page }) => {
    await page.addInitScript(() => { try { localStorage.theme = 'light'; } catch (e) {} });
    await page.goto(url);

    // A wrong selector must not be able to pass as a no-op.
    for (const selector of selectors) {
      await expect(page.locator(selector).first(), `${selector} on ${url}`).toBeVisible();
    }
    expect(await page.evaluate(schemeOf)).toBe('light');
    for (const selector of selectors) {
      const ratios = await page.evaluate(measure, selector);
      expect(ratios.length).toBeGreaterThan(0);
      for (const ratio of ratios) {
        expect(ratio, `${selector} in light mode on ${url}`).toBeGreaterThanOrEqual(MIN_RATIO);
      }
    }

    await page.addInitScript(() => { try { localStorage.theme = 'dark'; } catch (e) {} });
    await page.reload();
    for (const selector of selectors) {
      await expect(page.locator(selector).first(), `${selector} on ${url}`).toBeVisible();
    }
    expect(await page.evaluate(schemeOf)).toBe('dark');
    for (const selector of selectors) {
      const ratios = await page.evaluate(measure, selector);
      expect(ratios.length).toBeGreaterThan(0);
      for (const ratio of ratios) {
        expect(ratio, `${selector} in dark mode on ${url}`).toBeGreaterThanOrEqual(MIN_RATIO);
      }
    }
  });
}
