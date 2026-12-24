import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { remind, reminderConfig } from '../../scripts/newsletter/remind.mjs';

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

test('treats the reminder recipient as optional', () => {
 const cfg = reminderConfig({ RESEND_API_KEY: 'k', NEWSLETTER_FROM: 'News <news@example.com>' });
 assert.equal(cfg.apiKey, 'k');
 assert.equal(cfg.from, 'News <news@example.com>');
 assert.equal(cfg.to, '');
});

test('treats a blank recipient as unset', () => {
 const cfg = reminderConfig({
 RESEND_API_KEY: 'k',
 NEWSLETTER_FROM: 'n@example.com',
 NEWSLETTER_REMINDER_TO: ' ',
 });
 assert.equal(cfg.to, '');
});

test('passes a configured recipient through', () => {
 const cfg = reminderConfig({
 RESEND_API_KEY: 'k',
 NEWSLETTER_FROM: 'n@example.com',
 NEWSLETTER_REMINDER_TO: 'owner@example.com',
 });
 assert.equal(cfg.to, 'owner@example.com');
});

test('still requires the values needed to reach Resend', () => {
 assert.throws(
 () => reminderConfig({ NEWSLETTER_REMINDER_TO: 'owner@example.com' }),
 /Missing environment variable\(s\): RESEND_API_KEY, NEWSLETTER_FROM/,
 );
});

// The workflow sets the variable to an empty string when the repository
// secret is absent, which is exactly how the daily run failed: the step
// exited 1 with "Missing environment variable(s): NEWSLETTER_REMINDER_TO".
const execFileAsync = promisify(execFile);
const remindScript = fileURLToPath(new URL('../../scripts/newsletter/remind.mjs', import.meta.url));

test('the CLI warns and exits 0 when the recipient secret is unset', async () => {
 const env = {
 ...process.env,
 RESEND_API_KEY: 'k',
 NEWSLETTER_FROM: 'News <news@example.com>',
 NEWSLETTER_REMINDER_TO: '',
 };
 const { stdout } = await execFileAsync(process.execPath, [remindScript], { env });
 assert.match(stdout, /::warning::NEWSLETTER_REMINDER_TO is not set/);
});
