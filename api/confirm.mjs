import { verifyToken, normalizeEmail } from './_lib/token.mjs';
import { confirmContact } from './_lib/resend.mjs';
import { siteOrigin } from './_lib/origin.mjs';
import { missingEnv } from './_lib/env.mjs';
import { confirmPage } from './_lib/confirm-page.mjs';

const REQUIRED_ENV = ['RESEND_API_KEY', 'NEWSLETTER_SECRET'];

export default async function handler(req, res) {
  // Redirect back into this same deployment, so a preview's confirmation round
  // trip can be tested without bouncing the user to production.
  const siteUrl = siteOrigin(req);
  const expired = () => res.redirect(302, `${siteUrl}/newsletter/link-expired/`);
  const page = (status, options) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    // The URL carries an email address and a token. Keep both out of Referer.
    res.setHeader('Referrer-Policy', 'no-referrer');
    return res.status(status).send(confirmPage(options));
  };

  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  // Checked before the token comparison. Without NEWSLETTER_SECRET, verifyToken
  // simply returns false — a misconfiguration that looks exactly like an
  // expired link.
  const missing = missingEnv(REQUIRED_ENV);
  if (missing.length > 0) {
    console.error('confirm misconfigured', { missing });
    return page(503, { failed: true });
  }

  const { e, x, t } = req.query ?? {};
  const email = normalizeEmail(e);

  if (!email || !x || !t) return expired();
  if (!verifyToken(email, x, t, process.env.NEWSLETTER_SECRET)) return expired();

  // Mail security scanners open every link in a message. Only the button's POST
  // counts as consent; opening the link changes nothing.
  if (req.method === 'GET') return page(200);

  try {
    await confirmContact({ email, apiKey: process.env.RESEND_API_KEY });
    return res.redirect(303, `${siteUrl}/newsletter/confirmed/`);
  } catch (err) {
    console.error('confirm failed', { message: err.message, status: err.status });
    return page(503, { failed: true });
  }
}
