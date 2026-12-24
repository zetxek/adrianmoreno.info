#!/usr/bin/env node
/**
 * Keeps one GitHub issue open while broadcasts wait for a human to press Send.
 * Resend is asked for the real status, so the issue closes by itself once every
 * draft is sent, scheduled or deleted. Nothing here sends a broadcast.
 */
import { pathToFileURL } from 'node:url';

import { requireEnv } from '../../api/_lib/env.mjs';
import { listBroadcasts } from '../../api/_lib/resend.mjs';

const LABEL = 'newsletter-draft';
const TIMEOUT_MS = 10_000;

function githubClient({ token, repo, apiUrl = 'https://api.github.com' }) {
  return async (method, path, body) => {
    const res = await fetch(`${apiUrl}/repos/${repo}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`GitHub ${method} ${path} failed with ${res.status}: ${await res.text()}`);
    return res.json();
  };
}

const escapeMarkdown = (s) => s.replace(/[\\`*_[\]<>]/g, '\\$&');

const listItem = (d) => `- [${escapeMarkdown(d.name)}](${d.url})`;

function issueContent(drafts) {
  return {
    title: `Newsletter waiting for you to press Send (${drafts.length})`,
    body:
      'These newsletters have not been sent. Review each one in Resend, then press Send or delete it:\n\n' +
      `${drafts.map(listItem).join('\n')}\n\n` +
      'This issue is checked daily and closes by itself when no drafts are left.',
  };
}

/** @returns {Promise<number>} how many drafts are waiting. */
export async function remind({ apiKey, token, repo, assignee, apiUrl }) {
  const github = githubClient({ token, repo, apiUrl });

  const { data } = await listBroadcasts({ apiKey });
  const drafts = data
    .filter((b) => b.status === 'draft')
    .map((b) => ({ name: b.name || 'Untitled draft', url: `https://resend.com/broadcasts/${b.id}` }));

  // Only people with triage access can add labels, so on this public repository
  // nobody else can open an issue that this script would mistake for its own.
  const [issue] = await github('GET', `/issues?state=open&labels=${LABEL}`);

  if (drafts.length === 0) {
    if (issue) await github('PATCH', `/issues/${issue.number}`, { state: 'closed', state_reason: 'completed' });
    return 0;
  }

  const content = issueContent(drafts);
  if (!issue) {
    await github('POST', '/issues', { ...content, labels: [LABEL], assignees: [assignee] });
    return drafts.length;
  }

  if (issue.title === content.title && issue.body === content.body) return drafts.length;

  // Editing an issue notifies nobody, so a draft that was not listed before
  // also gets a comment. Commented first: if it fails, the next run retries.
  const added = drafts.filter((d) => !issue.body?.includes(d.url));
  if (added.length > 0) {
    await github('POST', `/issues/${issue.number}/comments`, {
      body: `New draft waiting:\n\n${added.map(listItem).join('\n')}`,
    });
  }
  await github('PATCH', `/issues/${issue.number}`, content);
  return drafts.length;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    // GitHub Actions sets the last two on every run.
    const env = requireEnv(['RESEND_API_KEY', 'GITHUB_TOKEN', 'GITHUB_REPOSITORY', 'GITHUB_REPOSITORY_OWNER']);
    const count = await remind({
      apiKey: env.RESEND_API_KEY,
      token: env.GITHUB_TOKEN,
      repo: env.GITHUB_REPOSITORY,
      assignee: env.GITHUB_REPOSITORY_OWNER,
      apiUrl: process.env.GITHUB_API_URL,
    });
    console.log(count ? `Reminder issue open: ${count} draft(s) waiting.` : 'No drafts waiting.');
  } catch (err) {
    console.error(`Reminder failed: ${err.message}`);
    process.exit(1);
  }
}
