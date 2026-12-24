import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { remind } from '../../scripts/newsletter/remind.mjs';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

/** Stands in for Resend and for one repository's issues. */
function stub(broadcasts, { issue = null, githubStatus = 200 } = {}) {
  const state = { issue, writes: [] };
  globalThis.fetch = async (url, init = {}) => {
    const { hostname, pathname, searchParams } = new URL(url);
    if (hostname === 'api.resend.com') {
      assert.equal(pathname, '/broadcasts');
      return Response.json({ object: 'list', data: broadcasts });
    }
    assert.equal(hostname, 'api.github.com');
    if (githubStatus !== 200) return Response.json({ message: 'nope' }, { status: githubStatus });
    if (init.method === 'GET') {
      assert.equal(searchParams.get('labels'), 'newsletter-draft');
      return Response.json(state.issue ? [state.issue] : []);
    }
    const body = JSON.parse(init.body);
    state.writes.push({ method: init.method, path: pathname.replace('/repos/me/site', ''), body });
    if (init.method === 'POST' && pathname.endsWith('/issues')) state.issue = { number: 7, ...body };
    if (init.method === 'PATCH') state.issue = body.state === 'closed' ? null : { ...state.issue, ...body };
    return Response.json({});
  };
  return state;
}

const config = { apiKey: 'k', token: 't', repo: 'me/site', assignee: 'me' };
const draft = { id: 'b1', name: '2026-12-23 Tired [Teams]', status: 'draft' };
const second = { id: 'b4', name: 'Another', status: 'draft' };
const sent = { id: 'b2', name: 'Already out', status: 'sent' };
const scheduled = { id: 'b3', name: 'Going out later', status: 'scheduled' };

test('opens an issue assigned to the owner that links each unsent draft', async () => {
  const { writes } = stub([draft, sent, scheduled]);
  assert.equal(await remind(config), 1);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].path, '/issues');
  assert.deepEqual(writes[0].body.assignees, ['me']);
  assert.deepEqual(writes[0].body.labels, ['newsletter-draft']);
  assert.match(writes[0].body.body, /\[2026-12-23 Tired \\\[Teams\\\]\]\(https:\/\/resend\.com\/broadcasts\/b1\)/);
  assert.doesNotMatch(writes[0].body.body, /b2|b3/);
});

test('changes nothing while the same drafts are still waiting', async () => {
  const state = stub([draft]);
  await remind(config);
  await remind(config);
  assert.equal(state.writes.length, 1);
});

test('a new draft is added to the open issue and announced once', async () => {
  const { issue } = await openIssueFor([draft]);
  const { writes } = stub([draft, second], { issue });
  assert.equal(await remind(config), 2);
  assert.deepEqual(writes.map((w) => `${w.method} ${w.path}`), ['POST /issues/7/comments', 'PATCH /issues/7']);
  assert.match(writes[0].body.body, /b4/);
  assert.doesNotMatch(writes[0].body.body, /b1/);
  assert.match(writes[1].body.body, /b1[\s\S]*b4/);
});

test('a sent draft leaves the issue without a comment', async () => {
  const { issue } = await openIssueFor([draft, second]);
  const { writes } = stub([draft], { issue });
  await remind(config);
  assert.deepEqual(writes.map((w) => w.method), ['PATCH']);
});

test('closes the issue when every draft is sent or scheduled', async () => {
  const { issue } = await openIssueFor([draft]);
  const { writes } = stub([sent, scheduled], { issue });
  assert.equal(await remind(config), 0);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].body.state, 'closed');
});

test('stays silent when there are no drafts and no issue', async () => {
  const { writes } = stub([sent]);
  assert.equal(await remind(config), 0);
  assert.deepEqual(writes, []);
});

test('fails loudly when GitHub refuses', async () => {
  stub([draft], { githubStatus: 403 });
  await assert.rejects(remind(config), /403.*nope/);
});

async function openIssueFor(broadcasts) {
  const state = stub(broadcasts);
  await remind(config);
  return state;
}
