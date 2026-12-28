// Run after building. Inputs and disk access stay outside the timed interval.
import { analyze } from './dist/index.js';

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
