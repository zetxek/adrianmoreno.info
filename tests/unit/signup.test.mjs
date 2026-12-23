import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import subscribe from '../../api/subscribe.mjs';
import confirm from '../../api/confirm.mjs';
import { signToken } from '../../api/_lib/token.mjs';

const SITE = 'https://www.adrianmoreno.info';
const EMAIL = 'reader@example.com';
const real = { fetch: globalThis.fetch, env: { ...process.env }, error: console.error };

beforeEach(() => {
  Object.assign(process.env, {
    RESEND_API_KEY: 'k',
    RESEND_SEGMENT_ID: 'seg',
    NEWSLETTER_FROM: 'News <news@example.com>',
    NEWSLETTER_SECRET: 'secret',
    SITE_BASE_URL: SITE,
  });
  delete process.env.VERCEL_ENV;
  console.error = () => {};
});
afterEach(() => {
  globalThis.fetch = real.fetch;
  process.env = { ...real.env };
  console.error = real.error;
});

/** Stands in for Resend. `contact` is what is already stored, or null. */
function stubResend({ contact = null, down = false } = {}) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const method = init.method ?? 'GET';
    const { pathname } = new URL(url);
    calls.push({ method, path: pathname, body: init.body && JSON.parse(init.body) });
    if (down) return Response.json({ message: 'down' }, { status: 500 });
    if (method === 'GET' && !contact) return Response.json({ message: 'Contact not found' }, { status: 404 });
    if (method === 'GET') return Response.json(contact);
    return Response.json({ id: 'x' });
  };
  return calls;
}

function response() {
  return {
    headers: {},
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; return this; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    send(body) { this.body = body; return this; },
    redirect(code, url) { this.statusCode = code; this.location = url; return this; },
  };
}

async function signUp() {
  const res = response();
  await subscribe({ method: 'POST', headers: {}, body: { email: EMAIL } }, res);
  return res;
}

async function openLink(method, query) {
  const { token, expires } = signToken(EMAIL, 'secret');
  const res = response();
  await confirm({ method, headers: {}, query: query ?? { e: EMAIL, x: String(expires), t: token } }, res);
  return res;
}

const sentEmails = (calls) => calls.filter((c) => c.path === '/emails');
const contactWrites = (calls) => calls.filter((c) => c.path.startsWith('/contacts') && c.method !== 'GET');

test('a new address is stored as unsubscribed and sent a confirmation', async () => {
  const calls = stubResend();
  assert.equal((await signUp()).statusCode, 200);
  assert.equal(contactWrites(calls).length, 1);
  assert.equal(contactWrites(calls)[0].body.unsubscribed, true);
  assert.equal(sentEmails(calls).length, 1);
});

test('signing up again never changes an active subscriber', async () => {
  const calls = stubResend({ contact: { email: EMAIL, unsubscribed: false } });
  assert.equal((await signUp()).statusCode, 200);
  assert.deepEqual(contactWrites(calls), []);
  assert.equal(sentEmails(calls).length, 1);
});

test('a failed contact lookup is reported, not treated as a new address', async () => {
  const calls = stubResend({ down: true });
  assert.equal((await signUp()).statusCode, 503);
  assert.deepEqual(contactWrites(calls), []);
});

test('opening the link shows a button and does not subscribe', async () => {
  const calls = stubResend();
  const res = await openLink('GET');
  assert.equal(res.statusCode, 200);
  assert.match(res.body, /<form method="post">/);
  assert.deepEqual(calls, []);
});

test('pressing the button subscribes', async () => {
  const calls = stubResend();
  const res = await openLink('POST');
  assert.equal(res.location, `${SITE}/newsletter/confirmed/`);
  assert.equal(res.statusCode, 303);
  assert.equal(contactWrites(calls)[0].body.unsubscribed, false);
});

for (const method of ['GET', 'POST']) {
  test(`${method} with a bad token goes to link-expired`, async () => {
    const calls = stubResend();
    const res = await openLink(method, { e: EMAIL, x: '9999999999', t: 'forged' });
    assert.equal(res.location, `${SITE}/newsletter/link-expired/`);
    assert.deepEqual(calls, []);
  });
}

test('an outage offers a retry instead of claiming the link expired', async () => {
  stubResend({ down: true });
  const res = await openLink('POST');
  assert.equal(res.statusCode, 503);
  assert.equal(res.location, undefined);
  assert.match(res.body, /<form method="post">/);
  assert.match(res.body, /link is still valid/i);
});

test('missing configuration is an outage, not an expired link', async () => {
  delete process.env.NEWSLETTER_SECRET;
  const res = response();
  await confirm({ method: 'GET', headers: {}, query: { e: EMAIL, x: '9999999999', t: 'x' } }, res);
  assert.equal(res.statusCode, 503);
});
