// Run after building. Each measurement excludes input setup.
import { deepStrictEqual } from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { analyze, findCssFiles } from './dist/index.js';

function measure(file, count, rule) {
  const css = Array.from({ length: count }, (_, i) => rule(i)).join('\n');
  const sources = [{ file, css }];
  const expected = JSON.stringify(analyze(sources));
  const times = Array.from({ length: 5 }, () => {
    const start = performance.now();
    const report = analyze(sources);
    const elapsed = performance.now() - start;
    if (JSON.stringify(report) !== expected) throw new Error('The report changed between runs');
    return elapsed;
  });
  console.log(file, times.sort((a, b) => a - b)[2], 'ms');
}

measure('many.css', 1500, i =>
  `.button${i}{padding:8px ${12 + i % 4}px;height:${32 + 4 * (i % 5)}px;color:var(--ink);background:var(--color-${String.fromCharCode(97 + i % 3)});border-radius:8px}`
);
measure('unique.css', 600, i =>
  `.card${i}{background:var(--bg-${i});color:var(--ink-${i});border-radius:${i + 1}px}`
);

const root = mkdtempSync(join(tmpdir(), 'css-twins-bench-'));
try {
  const names = Array.from({ length: 128 }, (_, i) => `unit-${String(i).padStart(3, '0')}.css`);
  const expected = names.map((name, i) => {
    const dir = `src/feature-${i % 32}`;
    mkdirSync(join(root, dir), { recursive: true });
    writeFileSync(join(root, dir, name), '.css { color: green; }');
    return `${dir}/${name}`;
  }).sort();

  for (const patterns of [['src/**/*.css'], names.map(name => `src/**/${name}`)]) {
    deepStrictEqual(findCssFiles(patterns, root), expected);
    const times = Array.from({ length: 14 }, () => {
      const start = performance.now();
      const files = findCssFiles(patterns, root);
      const elapsed = performance.now() - start;
      deepStrictEqual(files, expected);
      return elapsed;
    }).sort((a, b) => a - b);
    console.log(patterns.length, 'file patterns', (times[6] + times[7]) / 2, 'ms');
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
