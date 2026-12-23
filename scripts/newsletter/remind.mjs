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

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const env = requireEnv(['RESEND_API_KEY', 'NEWSLETTER_FROM', 'NEWSLETTER_REMINDER_TO']);
    const count = await remind({
      apiKey: env.RESEND_API_KEY,
      from: env.NEWSLETTER_FROM,
      to: env.NEWSLETTER_REMINDER_TO,
    });
    console.log(count ? `Reminder sent: ${count} draft(s) waiting.` : 'No drafts waiting.');
  } catch (err) {
    console.error(`Reminder failed: ${err.message}`);
    process.exit(1);
  }
}
