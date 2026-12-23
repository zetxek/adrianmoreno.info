const { test, expect } = require('@playwright/test');

// assets/scss/books.scss carries its own accent (`$book-accent`) instead of the theme's
// palette, and it was left on the pre-v1.14.1 primary #478079 after the theme moved to
// #41766f. On the 10 % tint the book-detail category badge uses as its background that
// measured 4.01:1 (axe color-contrast, serious) — below the 4.5:1 AA floor for its 12.8px
// text — on all 48 /book/* pages that render a category. Aligning the accent with the
// theme primary takes the badge to 4.56:1. Assert the *computed* contrast, not the colour
// values, so a future palette edit cannot slip back under the floor.
const MIN_RATIO = 4.5;

const BOOKS = ['/book/build/', '/book/accelerate/', '/book/team-topologies/'];
const SELECTOR = '.book-single-category';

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

for (const url of BOOKS) {
  test(`${url} category badge clears WCAG AA text contrast in both schemes`, async ({ page }) => {
    await page.addInitScript(() => { try { localStorage.theme = 'light'; } catch (e) {} });
    await page.goto(url);

    // A wrong selector must not be able to pass as a no-op.
    await expect(page.locator(SELECTOR)).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-bs-theme'))).toBe('light');
    const light = await page.evaluate(measure, SELECTOR);
    expect(light.length).toBe(1);
    expect(light[0], `${SELECTOR} in light mode on ${url}`).toBeGreaterThanOrEqual(MIN_RATIO);

    await page.addInitScript(() => { try { localStorage.theme = 'dark'; } catch (e) {} });
    await page.reload();
    await expect(page.locator(SELECTOR)).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-bs-theme'))).toBe('dark');
    const dark = await page.evaluate(measure, SELECTOR);
    expect(dark.length).toBe(1);
    expect(dark[0], `${SELECTOR} in dark mode on ${url}`).toBeGreaterThanOrEqual(MIN_RATIO);
  });
}
