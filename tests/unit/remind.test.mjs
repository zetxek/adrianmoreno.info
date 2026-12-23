import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { remind } from '../../scripts/newsletter/remind.mjs';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

function stubResend(broadcasts, { emailStatus = 200 } = {}) {
  const emails = [];
  globalThis.fetch = async (url, init = {}) => {
    const { pathname } = new URL(url);
    if (pathname === '/broadcasts') return Response.json({ object: 'list', data: broadcasts });
    if (pathname === '/emails') {
      emails.push(JSON.parse(init.body));
      return Response.json(emailStatus === 200 ? { id: 'e1' } : { message: 'nope' }, { status: emailStatus });
    }
    throw new Error(`unexpected request ${pathname}`);
  };
  return emails;
}

const config = { apiKey: 'k', from: 'News <news@example.com>', to: 'owner@example.com' };
const draft = { id: 'b1', name: '2026-12-23 Tired & <Teams>', status: 'draft' };
const sent = { id: 'b2', name: 'Already out', status: 'sent' };
const scheduled = { id: 'b3', name: 'Going out later', status: 'scheduled' };

test('emails the owner a link to each unsent draft', async () => {
  const emails = stubResend([draft, sent, scheduled]);
  assert.equal(await remind(config), 1);
  assert.equal(emails.length, 1);
  assert.equal(emails[0].to, 'owner@example.com');
  assert.match(emails[0].text, /https:\/\/resend\.com\/broadcasts\/b1/);
  assert.doesNotMatch(emails[0].text, /b2|b3/);
});

test('escapes draft names in the HTML', async () => {
  const emails = stubResend([draft]);
  await remind(config);
  assert.match(emails[0].html, /Tired &amp; &lt;Teams&gt;/);
});

test('stays silent when every draft is sent or scheduled', async () => {
  const emails = stubResend([sent, scheduled]);
  assert.equal(await remind(config), 0);
  assert.equal(emails.length, 0);
});

test('fails loudly when the reminder cannot be sent', async () => {
  stubResend([draft], { emailStatus: 422 });
  await assert.rejects(remind(config), /nope/);
});
