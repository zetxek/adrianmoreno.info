// E2E specs must use relative URLs, so that Playwright's configured `baseURL`
// (and therefore PLAYWRIGHT_BASE_URL) decides which server is tested.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const e2eDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'e2e');
const specs = readdirSync(e2eDir).filter((name) => /\.spec\.(js|ts)$/.test(name));
const read = (name) => readFileSync(join(e2eDir, name), 'utf8');

test('the e2e spec files are found', () => {
  assert.ok(specs.length >= 15, `expected at least 15 spec files, found ${specs.length}`);
});

test('no e2e spec hardcodes the default dev server URL', () => {
  const offenders = specs.filter((name) => read(name).includes('http://localhost:1313'));
  assert.deepEqual(offenders, []);
});

test('the homepage spec navigates relative to baseURL', () => {
  const source = read('homepage.spec.js');
  assert.ok(source.includes("page.goto('/')"), "expected page.goto('/')");
  assert.ok(!source.includes('localhost:1313'), 'unexpected localhost:1313');
});
