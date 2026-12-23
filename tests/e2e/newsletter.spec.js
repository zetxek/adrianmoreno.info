const { test, expect } = require('@playwright/test');

test.describe('newsletter signup', () => {
  test('the form renders on the newsletter page', async ({ page }) => {
    await page.goto('/newsletter/');
    const form = page.locator('form[id^="rad-subscription"]').first();
    await expect(form).toBeVisible();
    await expect(form).toHaveAttribute('action', '/api/subscribe');
  });

  test('every form on the page is wired up, not just the first', async ({ page }) => {
    // /newsletter/ renders the block twice: its own, plus the footer. Only the
    // first was initialised before, leaving the footer form silently dead.
    await page.goto('/newsletter/');
    const forms = page.locator('form[id^="rad-subscription"]');
    const count = await forms.count();
    expect(count).toBeGreaterThan(1);

    for (let i = 0; i < count; i++) {
      await expect(forms.nth(i).locator('.rad-subscription-website')).toHaveCount(1);
    }
  });

  test("each instance also gets the site's own styling, not just the legacy-id one", async ({ page }) => {
    // assets/css/custom.css styles the newsletter button and the pill's focus
    // state. The theme suffixes the ids of whichever instance would otherwise
    // collide (PR #635), so any rule keyed on one exact id silently skips the
    // suffixed instance — which is how the page's own form lost its button
    // styling and its focus ring. Both copies have to come out identical.
    await page.goto('/newsletter/');

    const forms = page.locator('form[id^="rad-subscription"]');
    const groups = page.locator('.rad-subscription-group');
    expect(await forms.count()).toBe(2);
    expect(await groups.count()).toBe(2);

    // The ring is the theme's primary colour, which the theme may retune
    // (v1.14.1 darkened it for WCAG AA), so read it rather than hardcode it.
    const primaryRgb = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--bs-primary-rgb').trim(),
    );

    for (let i = 0; i < 2; i++) {
      const submit = forms.nth(i).locator('[id$="-submit"]');
      await expect(submit).toHaveCSS('background-color', 'rgb(255, 255, 255)');
      await expect(submit).toHaveCSS('color', 'rgb(0, 0, 0)');

      await forms.nth(i).locator('[id$="-email"]').focus();
      await expect(groups.nth(i)).toHaveCSS('border-color', `rgba(${primaryRgb}, 0.6)`);
    }
  });

  test('no id on the page is duplicated', async ({ page }) => {
    // Theme PR #635 fixed exactly this: rendering the newsletter block twice
    // used to emit the same ids twice. This page is the one place a
    // first-party site does that, so it's the place to guard the regression.
    await page.goto('/newsletter/');
    const ids = await page.locator('[id]').evaluateAll((elements) => elements.map((el) => el.id));
    const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
    expect(duplicates).toEqual([]);
  });

  test("the footer's form keeps the legacy unsuffixed ids for backwards compatibility", async ({ page }) => {
    // The theme suffixes the page's own block with "-content" but
    // deliberately leaves the footer's copy (always last in the document)
    // unsuffixed, so sites already embedding the old markup keep working.
    await page.goto('/newsletter/');
    const legacyForm = page.locator('form[id^="rad-subscription"]').last();
    await expect(legacyForm).toHaveAttribute('id', 'rad-subscription');
    await expect(legacyForm.locator('[id="rad-subscription-email"]')).toHaveCount(1);
    await expect(legacyForm.locator('[id="rad-subscription-submit"]')).toHaveCount(1);
  });

  test('the last form on the page can submit successfully', async ({ page }) => {
    await page.goto('/newsletter/');
    await page.route('**/api/subscribe', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }),
    );

    const form = page.locator('form[id^="rad-subscription"]').last();
    await form.locator('[id="rad-subscription-email"]').fill('reader@example.com');
    await form.locator('[id="rad-subscription-submit"]').click();

    await expect(form).toBeHidden();
  });

  test('the note renders a real privacy link, not escaped markup', async ({ page }) => {
    // The theme escapes newsletter_note, so the markup showed up as literal
    // "<a href='/privacy/'>privacy notice</a>" text on the page. Guards the
    // layouts/partials/newsletter.html override that fixes it.
    await page.goto('/');
    const note = page.locator('[id="emailHelp"]').first();
    await expect(note).toBeVisible();
    await expect(note).not.toContainText('<a href');

    const link = note.locator('a[href="/privacy/"]');
    await expect(link).toHaveCount(1);
    await expect(link).toHaveText(/privacy notice/i);
  });

  test('the privacy link in the note actually resolves', async ({ page }) => {
    await page.goto('/');
    await page.locator('[id="emailHelp"]').first().locator('a[href="/privacy/"]').click();
    await expect(page).toHaveURL(/\/privacy\/$/);
    await expect(page.locator('h1').first()).toContainText(/privacy/i);
  });

  test('outcome panels are live regions so results are announced', async ({ page }) => {
    // Comes from the theme (v1.10.2+). Asserted here because this site's
    // subscribe flow depends on it: the panels are only revealed after a
    // fetch, so without live-region semantics a screen reader user gets no
    // feedback at all.
    await page.goto('/newsletter/');

    const success = page.locator('[id="rad-subscription-success"]').first();
    await expect(success).toHaveAttribute('role', 'status');
    await expect(success).toHaveAttribute('aria-live', 'polite');

    const fail = page.locator('[id="rad-subscription-fail"]').first();
    await expect(fail).toHaveAttribute('role', 'alert');
    await expect(fail).toHaveAttribute('aria-live', 'assertive');
  });

  test('the honeypot exists and is not perceivable by a user', async ({ page }) => {
    await page.goto('/newsletter/');
    const honeypot = page.locator('.rad-subscription-website').first();
    await expect(honeypot).toHaveCount(1);

    // Deliberately NOT toBeHidden(). The honeypot is positioned off-screen at
    // 1x1 with opacity 0 rather than display:none, because many bots skip
    // display:none fields — and Playwright counts an off-screen 1x1 element as
    // "visible". Assert the properties that actually keep it away from humans
    // and assistive technology.
    await expect(honeypot).toHaveAttribute('aria-hidden', 'true');
    await expect(honeypot).toHaveAttribute('tabindex', '-1');

    const box = await honeypot.boundingBox();
    expect(box.x).toBeLessThan(0);
  });

  test('an invalid email is rejected before any request is made', async ({ page }) => {
    await page.goto('/newsletter/');

    let requested = false;
    await page.route('**/api/subscribe', (route) => {
      requested = true;
      route.fulfill({ status: 200, body: '{"ok":true}' });
    });

    await page.locator('#rad-subscription-email').first().fill('not-an-email');
    await page.locator('#rad-subscription-submit').first().click();

    await page.waitForTimeout(300);
    expect(requested).toBe(false);
  });

  test('an address the server rejects gets a specific message, not the generic one', async ({ page }) => {
    // "user@ss" clears the browser's native type="email" check (which does
    // not require a dot in the domain) but fails the server's stricter
    // regex, so it reaches the API and comes back 400 invalid_email. That
    // case must not read like a server outage the visitor should retry.
    await page.goto('/newsletter/');

    await page.route('**/api/subscribe', (route) =>
      route.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"invalid_email"}' }),
    );

    const form = page.locator('form[id^="rad-subscription"]').last();
    await form.locator('[id="rad-subscription-email"]').fill('user@ss');
    await form.locator('[id="rad-subscription-submit"]').click();

    const fail = page.locator('[id="rad-subscription-fail"]').first();
    await expect(fail).toBeVisible();
    await expect(fail).toContainText(/valid email address/i);
    await expect(fail).not.toContainText(/something went wrong/i);
  });

  test('a pending signup uses a neutral Sending label', async ({ page }) => {
    await page.goto('/newsletter/');

    let releaseResponse;
    let markRequestStarted;
    const requestStarted = new Promise((resolve) => {
      markRequestStarted = resolve;
    });
    await page.route('**/api/subscribe', (route) => {
      markRequestStarted();
      return new Promise((release) => {
        releaseResponse = () => {
          route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
          release();
        };
      });
    });

    const submit = page.locator('#rad-subscription-submit').first();
    await page.locator('#rad-subscription-email').first().fill('reader@example.com');
    await submit.click();
    await requestStarted;

    const loadingLabel = submit.locator('.rad-subscription-submit-label');
    await expect(loadingLabel).toHaveText('Sending…');
    await expect(submit).toBeDisabled();
    await expect(submit).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(submit).not.toHaveCSS('color', 'rgba(0, 74, 255, 0.5)');

    releaseResponse();
    await expect(page.locator('#rad-subscription-success').first()).toBeVisible();
  });

  test('a successful signup reveals the confirmation message', async ({ page }) => {
    await page.goto('/newsletter/');

    await page.route('**/api/subscribe', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{"ok":true}',
      }),
    );

    await page.locator('#rad-subscription-email').first().fill('reader@example.com');
    await page.locator('#rad-subscription-submit').first().click();

    await expect(page.locator('#rad-subscription-success').first()).toBeVisible();
    await expect(page.locator('form[id^="rad-subscription"]').last()).toBeHidden();
  });

  test('a server error reveals the error message and leaves the form usable', async ({ page }) => {
    await page.goto('/newsletter/');

    await page.route('**/api/subscribe', (route) =>
      route.fulfill({ status: 503, body: '{"error":"temporarily_unavailable"}' }),
    );

    const form = page.locator('form[id^="rad-subscription"]').last();
    await form.locator('[id="rad-subscription-email"]').fill('reader@example.com');
    await form.locator('[id="rad-subscription-submit"]').click();

    const fail = page.locator('[id="rad-subscription-fail"]').first();
    await expect(fail).toBeVisible();

    // The form must survive a failure — the visitor needs it to retry. The
    // theme hides it on both outcomes, which would strand them here.
    await expect(form).toBeVisible();
    await expect(form.locator('[id="rad-subscription-submit"]')).toBeEnabled();

    // And the message must sit outside the pill, or it is squeezed in beside
    // the input inside a fixed 56px-tall rounded container.
    await expect(fail).not.toHaveClass(/d-none/);
    const insidePill = await fail.evaluate(
      (el) => el.closest('.rad-subscription-group') !== null,
    );
    expect(insidePill).toBe(false);
  });

  test('a retry after an error clears the previous message', async ({ page }) => {
    await page.goto('/newsletter/');

    let attempt = 0;
    await page.route('**/api/subscribe', (route) => {
      attempt += 1;
      route.fulfill(
        attempt === 1
          ? { status: 503, body: '{"error":"temporarily_unavailable"}' }
          : { status: 200, contentType: 'application/json', body: '{"ok":true}' },
      );
    });

    const form = page.locator('form[id^="rad-subscription"]').last();
    await form.locator('[id="rad-subscription-email"]').fill('reader@example.com');
    await form.locator('[id="rad-subscription-submit"]').click();
    await expect(page.locator('[id="rad-subscription-fail"]').first()).toBeVisible();

    await form.locator('[id="rad-subscription-submit"]').click();
    await expect(page.locator('[id="rad-subscription-success"]').first()).toBeVisible();
    await expect(page.locator('[id="rad-subscription-fail"]').first()).toBeHidden();
  });

  test('clicking submit again while an error is showing does not blank it first', async ({ page }) => {
    // The handler used to hide the error panel unconditionally at the start
    // of every submit, before the request even went out. Against a fast
    // response that hide-then-show collapsed into a single-frame blink —
    // visible as "flashing" on repeated clicks. It must never disappear
    // between an already-visible error and its (possibly identical) replacement.
    await page.goto('/newsletter/');
    await page.route('**/api/subscribe', (route) =>
      route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"temporarily_unavailable"}' }),
    );

    const form = page.locator('form[id^="rad-subscription"]').last();
    await form.locator('[id="rad-subscription-email"]').fill('reader@example.com');
    const submit = form.locator('[id="rad-subscription-submit"]');
    await submit.click();
    await expect(page.locator('[id="rad-subscription-fail"]').first()).toBeVisible();

    const wentHidden = await page.evaluate(() => {
      return new Promise((resolve) => {
        const fail = document.querySelectorAll('[id="rad-subscription-fail"]')[0];
        let hidden = false;
        const observer = new MutationObserver(() => {
          if (fail.classList.contains('d-none')) hidden = true;
        });
        observer.observe(fail, { attributes: true, attributeFilter: ['class'] });
        document.querySelectorAll('[id="rad-subscription-submit"]')[0].click();
        setTimeout(() => {
          observer.disconnect();
          resolve(hidden);
        }, 400);
      });
    });

    expect(wentHidden).toBe(false);
  });

  test('the landing pages render their content', async ({ page }) => {
    // These pages need `type: "blog"` in their frontmatter. The site's
    // layouts/_default/single.html is an intentionally empty stub that exists
    // only to suppress a Hugo warning, so an untyped page renders blank.
    await page.goto('/newsletter/confirmed/');
    await expect(page.locator('h1').first()).toContainText(/subscribed/i);
    await expect(page.locator('body')).toContainText(/on the list/i);

    await page.goto('/newsletter/link-expired/');
    await expect(page.locator('h1').first()).toContainText(/didn/i);
    await expect(page.locator('body')).toContainText(/expire after 48 hours/i);

    await page.goto('/privacy/');
    await expect(page.locator('h1').first()).toContainText(/privacy/i);
    await expect(page.locator('body')).toContainText(/GDPR/);
  });

  test('long-form articles invite readers to subscribe, separately from the footer form', async ({ page }) => {
    await page.goto('/blog/your-next-team-never-gets-tired/');
    await page.route('**/api/subscribe', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }),
    );

    const invite = page.locator('.newsletter-invite');
    await expect(invite).toHaveCount(1);
    await invite.locator('input[type="email"]').fill('reader@example.com');
    await invite.getByRole('button', { name: 'Subscribe' }).click();

    await expect(invite.getByRole('status')).toBeVisible();
    await expect(invite.locator('form')).toBeHidden();
    await expect(page.locator('form#rad-subscription')).toBeVisible();

    const ids = await page.locator('[id]').evaluateAll((elements) => elements.map((el) => el.id));
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
  });

  test('the article invitation keeps its email field inside the card on a narrow phone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/blog/your-next-team-never-gets-tired/');
    const form = await page.locator('.newsletter-invite form').boundingBox();
    const input = await page.locator('.newsletter-invite input[type="email"]').boundingBox();
    expect(input.x + input.width).toBeLessThanOrEqual(form.x + form.width + 1);
  });

  test('imported LinkedIn shares carry no invitation', async ({ page }) => {
    await page.goto('/archive/');
    const share = await page.locator('main a[href*="/blog/2"], a[href*="/blog/2"]').first().getAttribute('href');
    await page.goto(share);
    await expect(page.locator('#blog-post-title')).toBeVisible();
    await expect(page.locator('.newsletter-invite')).toHaveCount(0);
  });
});
