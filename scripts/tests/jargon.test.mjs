// Jargon check: every word a reader sees must be plain. Scans the UI strings in src/ (string literals,
// template text and JSX text, read with the TypeScript parser so code names and comments are ignored)
// and fails if any banned finance/insider word appears.
//
// Values that must match the data files exactly (e.g. the role "Main player" stored in themes.json) live
// in src/lib/dataKeys.ts, which is the one file skipped: those strings are never shown.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { uiStrings } from '../lib/uiStrings.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = path.join(ROOT, 'src');
const SKIP = new Set([path.join(SRC, 'lib', 'dataKeys.ts')]);

export const BANNED = [
  /traffic light/i,
  /main player/i,
  /side player/i,
  /basket/i,
  /\btheme/i,
  /normal day/i,
  /couldn['’]t check/i,
  /beat the market/i,
  /\bspot\b/i,
  /well[- ]timed/i,
  /poorly timed/i,
  /near bottom/i,
  /near top/i,
];

function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(e.name) && !SKIP.has(p) ? [p] : [];
  });
}

test('No jargon in any UI string under src/', () => {
  const hits = [];
  for (const f of files(SRC)) {
    for (const { line, text } of uiStrings(f)) {
      const bad = BANNED.find((re) => re.test(text));
      if (bad) hits.push(`${path.relative(ROOT, f)}:${line}  ${JSON.stringify(text.trim().slice(0, 90))}  (${bad})`);
    }
  }
  assert.equal(hits.length, 0, `Plain words only. Found:\n${hits.join('\n')}`);
});

test('The jargon check itself catches banned words', () => {
  const tmp = path.join(ROOT, 'scratch_tmp', 'jargon-probe.tsx');
  fs.mkdirSync(path.dirname(tmp), { recursive: true });
  fs.writeFileSync(tmp, "const a = 'Theme peak';\nconst b = <span>Well-timed buy</span>;\n// a theme in a comment is fine\nconst themeName = 1;\n");
  const found = uiStrings(tmp).filter(({ text }) => BANNED.some((re) => re.test(text)));
  fs.unlinkSync(tmp);
  assert.deepEqual(found.map((x) => x.line), [1, 2]);
});
