#!/usr/bin/env node
/**
 * Emails the site owner about broadcasts still waiting for a human to press
 * Send. Resend is asked for the real status, so the reminder stops by itself
 * once a draft is sent, scheduled or deleted. Nothing here sends a broadcast.
 */
import { pathToFileURL } from 'node:url';

import { escapeHtml } from '../../api/_lib/emails.mjs';
import { requireEnv } from '../../api/_lib/env.mjs';
import { listBroadcasts, sendEmail } from '../../api/_lib/resend.mjs';

/** @returns {Promise<number>} how many drafts are waiting. */
export async function remind({ apiKey, from, to }) {
  const { data } = await listBroadcasts({ apiKey });
  const drafts = data
    .filter((b) => b.status === 'draft')
    .map((b) => ({ name: b.name || 'Untitled draft', url: `https://resend.com/broadcasts/${b.id}` }));

  if (drafts.length === 0) return 0;

  const intro = 'These newsletters have not been sent. Review each one, then press Send or delete it:';
  const outro = 'This reminder repeats daily until no drafts are left.';

  await sendEmail({
    apiKey,
    from,
    to,
    subject: `Newsletter waiting for you to press Send (${drafts.length})`,
    text: `${intro}\n\n${drafts.map((d) => `- ${d.name}\n  ${d.url}`).join('\n')}\n\n${outro}`,
    html:
      `<p>${intro}</p><ul>` +
      drafts.map((d) => `<li><a href="${escapeHtml(d.url)}">${escapeHtml(d.name)}</a></li>`).join('') +
      `</ul><p>${outro}</p>`,
  });
  return drafts.length;
}

/**
 * Resolves the reminder's configuration from the environment.
 *
 * The recipient is deliberately optional: when `NEWSLETTER_REMINDER_TO` is
 * unset the caller skips the reminder — a configuration gap, not a failure —
 * so a site that has not configured it still has a green workflow.
 *
 * @throws {MissingEnvError} when a value needed to reach Resend is unset.
 * @returns {{apiKey: string, from: string, to: string}}
 */
export function reminderConfig(env = process.env) {
 const { RESEND_API_KEY: apiKey, NEWSLETTER_FROM: from } = requireEnv(
 ['RESEND_API_KEY', 'NEWSLETTER_FROM'],
 env,
 );
 return { apiKey, from, to: (env.NEWSLETTER_REMINDER_TO || '').trim() };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
 try {
 const { apiKey, from, to } = reminderConfig();
 if (!to) {
 // The reminder is a courtesy and the rest of the workflow already
 // ran, so an unset recipient must not fail the run. GitHub renders
 // the `::warning::` command as an annotation, so it stays visible.
 console.log(
 '::warning::NEWSLETTER_REMINDER_TO is not set — skipping the draft reminder. Add it as a repository secret to be reminded about unsent drafts.',
 );
 process.exit(0);
 }
 const count = await remind({ apiKey, from, to });
 console.log(count ? `Reminder sent: ${count} draft(s) waiting.` : 'No drafts waiting.');
 } catch (err) {
 console.error(`Reminder failed: ${err.message}`);
 process.exit(1);
 }
}
