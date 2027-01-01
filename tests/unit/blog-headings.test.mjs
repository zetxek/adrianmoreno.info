import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const BLOG_DIR = path.join(import.meta.dirname, '../../content/blog');

function stripFrontmatter(raw) {
  const lines = raw.split('\n');
  const delimiter = lines[0];
  if (delimiter !== '+++' && delimiter !== '---') {
    return raw;
  }
  const closingIndex = lines.slice(1).findIndex((line) => line === delimiter);
  if (closingIndex === -1) {
    return raw;
  }
  return lines.slice(closingIndex + 2).join('\n');
}

function findH1Lines(body) {
  const h1Lines = [];
  let inCodeBlock = false;
  for (const line of body.split('\n')) {
    if (line.startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) {
      continue;
    }
    if (/^#(?!#)\s/.test(line)) {
      h1Lines.push(line);
    }
  }
  return h1Lines;
}

const files = fs.readdirSync(BLOG_DIR).filter((f) => f.endsWith('.md'));

test('no blog post body contains an H1 heading', () => {
  assert.ok(files.length > 0, 'expected to find content/blog/*.md files');

  for (const file of files) {
    const raw = fs.readFileSync(path.join(BLOG_DIR, file), 'utf8');
    const body = stripFrontmatter(raw);
    const h1Lines = findH1Lines(body);
    assert.equal(
      h1Lines.length,
      0,
      `${file} has a body H1 line (the page layout already renders the title as H1): ${h1Lines.join(', ')}`,
    );
  }
});

test('no blog post body skips a heading level (title is H1)', () => {
  assert.ok(files.length > 100, `expected >100 content/blog/*.md files, found ${files.length}`);

  for (const file of files) {
    const raw = fs.readFileSync(path.join(BLOG_DIR, file), 'utf8');
    const body = stripFrontmatter(raw);
    const problems = [];
    let previous = 1;
    let inCodeBlock = false;
    for (const line of body.split('\n')) {
      if (line.startsWith('```')) {
        inCodeBlock = !inCodeBlock;
        continue;
      }
      if (inCodeBlock) {
        continue;
      }
      const match = /^(#{2,6})\s/.exec(line);
      if (match) {
        const level = match[1].length;
        if (level > previous + 1) {
          problems.push(`"${line}" jumps to h${level} after h${previous}`);
        }
        previous = level;
      }
    }
    assert.deepEqual(problems, [], `${file} has heading-level skips: ${problems.join('; ')}`);
  }
});

// The experience single template also renders the page title as <h1>, so an
// experience body that opens with an h3 skips a level (axe `heading-order`,
// WCAG 1.3.1). Same rule as the blog posts above.
const EXPERIENCE_DIR = path.join(import.meta.dirname, '../../content/experience');

test('no experience page body skips a heading level (title is H1)', () => {
 const pages = fs.readdirSync(EXPERIENCE_DIR).filter((f) => f.endsWith('.md') && !f.startsWith('_'));
 assert.ok(pages.length > 5, `expected >5 content/experience/*.md pages, found ${pages.length}`);

 for (const file of pages) {
 const raw = fs.readFileSync(path.join(EXPERIENCE_DIR, file), 'utf8');
 const body = stripFrontmatter(raw);
 const problems = [];
 let previous = 1;
 let inCodeBlock = false;
 for (const line of body.split('\n')) {
 if (line.startsWith('```')) {
 inCodeBlock = !inCodeBlock;
 continue;
 }
 if (inCodeBlock) {
 continue;
 }
 const match = /^(#{2,6})\s/.exec(line);
 if (match) {
 const level = match[1].length;
 if (level > previous + 1) {
 problems.push(`"${line}" jumps to h${level} after h${previous}`);
 }
 previous = level;
 }
 }
 assert.deepEqual(problems, [], `${file} has heading-level skips: ${problems.join('; ')}`);
 }
});
