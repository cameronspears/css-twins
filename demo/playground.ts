// The browser playground. It imports only the pure analyzer, which never touches the disk.
import { analyze, type Cluster, type Report, type Source, type ValueCount } from '../src/analyze.js';

const SAMPLE = `/* @file styles/tokens.css */
:root {
  --radius: 10px;
  --fast: 150ms;
  --ease-out: cubic-bezier(0.2, 0.8, 0.2, 1);
}

.btn {
  height: 40px;
  padding: 0 16px;
  border-radius: var(--radius);
  background: #2563eb;
  color: #fff;
  font-weight: 600;
  transition: background var(--fast) var(--ease-out);
}

.card {
  padding: 20px;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.1);
}

@keyframes fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

/* @file components/Header.module.css */
.ctaButton {
  height: 40px;
  padding: 0 18px;
  border-radius: 10px;
  background: #2563eb;
  color: #fff;
  font-weight: 600;
  transition: background 160ms ease-out;
}

@keyframes appear {
  0% { opacity: 0; }
  100% { opacity: 1; }
}

/* @file components/Pricing.module.css */
.planCard {
  padding: 20px;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 1px 4px rgb(0 0 0 / 0.1);
}

.featureCard {
  padding: 20px 22px;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.1);
}

.buyButton {
  height: 40px;
  padding: 0 16px;
  border-radius: 10px;
  background: #2563eb;
  color: #fff;
  font-weight: 600;
  transition: background 150ms cubic-bezier(0.25, 0.8, 0.25, 1);
}
`;

const MARKER = /^\/\*[ \t]*@file[ \t]+(\S+)[ \t]*\*\/[ \t]*(?:\n|$)/gm;
type EditorSource = Source & { start: number };

// Line 1 of each file starts just after its marker in the editor.
function toSources(text: string): EditorSource[] {
  const sources: EditorSource[] = [];
  let start = 0;
  let file = 'input.css';
  for (const marker of text.matchAll(MARKER)) {
    const css = text.slice(start, marker.index);
    if (start || css.trim()) sources.push({ file, css, start });
    file = marker[1]!;
    start = marker.index + marker[0].length;
  }
  const css = text.slice(start);
  if (start || css.trim()) sources.push({ file, css, start });
  return sources;
}

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!);

const percent = (value: number) => `${Math.round(value * 100)}%`;

const howMany = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function group(cluster: Cluster) {
  const dot = cluster.family === 'Animation' ? '' : '.';
  const members = cluster.members
    .map((member) => `<li><code>${dot}${escape(member.name)}</code> in ${escape(member.file)}</li>`)
    .join('');
  const use = cluster.use
    ? `<p>Use <code>.${escape(cluster.use.name)}</code> from ${escape(cluster.use.file)} (${percent(cluster.use.similarity)} alike).</p>`
    : '';
  return `<h3>${escape(cluster.family)}, ${percent(cluster.similarity)} alike</h3><ul>${members}</ul>${use}`;
}

const list = (values: ValueCount[], notes = new Map<string, string>()) =>
  `<ul>${values
    .map(
      ({ value, count }) =>
        `<li><code>${escape(value)}</code> ×${count}${notes.get(value) ?? ''}</li>`
    )
    .join('')}</ul>`;

function render(report: Report, files: EditorSource[]) {
  const { scorecard: score, timing, states } = report;
  const summary = [
    howMany(score.componentCopies, 'component copy', 'component copies'),
    howMany(score.animationCopies, 'animation copy', 'animation copies'),
    howMany(score.strayTimings, 'stray timing', 'stray timings'),
    howMany(timing.similarEasings.length, 'similar easing', 'similar easings'),
  ];
  const sections = [`<p>${summary.slice(0, -1).join(', ')} and ${summary.at(-1)}.</p>`];
  if (report.components.length) {
    sections.push(`<h2>Components that are almost the same</h2>${report.components.map(group).join('')}`);
  }
  if (report.animations.length) {
    sections.push(`<h2>Animations that do the same thing</h2>${report.animations.map(group).join('')}`);
  }
  if (!report.components.length && !report.animations.length) {
    sections.push(`<p class="muted">No twins found. Try copying a rule and changing a value by a pixel.</p>`);
  }
  if (timing.durations.length) {
    // Without a timing scale, each flagged duration has exactly one use.
    const notes = new Map<string, string>();
    for (const { value, file, line, column } of timing.straySources ?? []) {
      const matches = files.filter((source) => source.file === file);
      const label = `${escape(file)}:${line}`;
      const link = matches.length === 1
        ? `<button type="button" value="${escape(value)}" data-start="${matches[0]!.start}" data-line="${line}" data-column="${column}">${label}</button>`
        : label;
      notes.set(value, `, used once · ${link}`);
    }
    sections.push(`<h2>Timings</h2>${list(timing.durations, notes)}`);
  }
  if (timing.easings.length) {
    const similar = timing.similarEasings
      .map(({ a, b, distance }) => `<p>Nearly the same curve: <code>${escape(a)}</code> and <code>${escape(b)}</code> (${distance} apart).</p>`)
      .join('');
    sections.push(`<h2>Easings</h2>${list(timing.easings)}${similar}`);
  }
  for (const [name, values] of [
    ['Press effects', states.press],
    ['Focus rings', states.focus],
    ['Disabled looks', states.disabled],
  ] as const) {
    if (values.length > 1) sections.push(`<h2>${name}</h2>${list(values)}`);
  }
  return sections.join('');
}

const editor = document.getElementById('css') as HTMLTextAreaElement;
const output = document.getElementById('report') as HTMLElement;
const threshold = document.getElementById('threshold') as HTMLInputElement;
const thresholdValue = document.getElementById('threshold-value') as HTMLElement;
const reset = document.getElementById('reset') as HTMLButtonElement;

function update() {
  thresholdValue.textContent = percent(Number(threshold.value));
  const sources = toSources(editor.value);
  try {
    const report = analyze(sources, {
      threshold: Number(threshold.value),
      // One unsplit file can't be both the copies and the shared kit.
      ...(sources.length === 1 ? { isShared: () => false } : {}),
    });
    output.innerHTML = render(report, sources);
  } catch (error) {
    output.innerHTML = `<p class="muted">Can't read that CSS yet: ${escape((error as Error).message)}</p>`;
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
const later = () => {
  clearTimeout(timer);
  output.querySelectorAll('button').forEach((button) => { button.disabled = true; });
  timer = setTimeout(update, 200);
};

editor.value = SAMPLE;
editor.addEventListener('input', later);
output.addEventListener('click', (event) => {
  const button = event.target;
  if (!(button instanceof HTMLButtonElement)) return;
  const { start, line, column } = button.dataset;
  const text = editor.value;
  let at = Number(start);
  for (let n = 1; n < Number(line); n++) at = text.indexOf('\n', at) + 1;
  at += Number(column) - 1;
  const declaration = text.slice(at).split(/[;}]/, 1)[0]!;
  const duration = [...declaration.matchAll(/(?<![\w.-])\d*\.?\d+m?s\b/g)].find(([token]) =>
    parseFloat(token) * (token.endsWith('ms') ? 1 : 1000) === parseFloat(button.value)
  );
  if (duration) at += duration.index;
  editor.focus({ preventScroll: true });
  editor.setSelectionRange(at, at + (duration?.[0] ?? declaration).length);
  const row = text.slice(0, at).split('\n').length - 1;
  // The editor and the page scroll independently. Keep the selection visible in both.
  const style = getComputedStyle(editor);
  const middle = parseFloat(style.paddingTop) + (row + 0.5) * parseFloat(style.lineHeight);
  editor.scrollTop = middle - editor.clientHeight / 2;
  window.scrollBy(0, editor.getBoundingClientRect().top + middle - editor.scrollTop - window.innerHeight / 2);
});
threshold.addEventListener('input', update);
reset.addEventListener('click', () => {
  editor.value = SAMPLE;
  threshold.value = '0.8';
  update();
});
update();
