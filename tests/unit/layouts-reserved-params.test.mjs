/* Hugo 0.169 deprecates reading reserved front-matter fields through
   `.Params`. Layouts must use the Page methods (.Title, .Date, ...) instead.
   `.Site.Params.*` is site configuration and is fine. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const layouts = path.join(root, 'layouts');

const RESERVED =
  /(?<!Site)\.Params\.(?:title|date|description|draft|expirydate|keywords|lastmod|layout|linktitle|publishdate|slug|summary|translationkey|type|weight)\b/;

test('layouts do not read reserved front matter through .Params', () => {
  const files = fs
    .readdirSync(layouts, { recursive: true })
    .map((rel) => path.join(layouts, String(rel)))
    .filter((full) => full.endsWith('.html') && fs.statSync(full).isFile());

  assert.ok(files.length >= 30, `expected at least 30 layout files, scanned ${files.length}`);

  const offenders = [];
  for (const file of files) {
    fs.readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        const m = line.match(RESERVED);
        if (m) offenders.push(`${path.relative(root, file)}:${i + 1}: ${m[0]}`);
      });
  }

  assert.deepEqual(offenders, [], `reserved .Params lookups found:\n${offenders.join('\n')}`);
});
