import { readdirSync, readFileSync, statSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { analyze, type Options, type Report } from './analyze.js';

/** Folders never worth scanning. Pass them by name to scan them anyway. */
const SKIP = new Set(['node_modules', 'dist', 'build', 'out', 'coverage', '.git', '.next']);

const toPosix = (path: string) => sep === '/' ? path : path.replaceAll(sep, '/');

/**
 * Turns a glob into a regex that matches whole paths with forward slashes.
 * Supports `**`, `*`, `?` and `{a,b}`.
 *
 * @param glob - A pattern like `src/**\/*.css`.
 * @returns A regex to test relative paths against.
 */
export function globToRegExp(glob: string) {
  let source = '';
  for (let i = 0; i < glob.length; i += 1) {
    const char = glob[i]!;
    if (char === '*' && glob[i + 1] === '*') {
      // `**/` matches any number of folders, including none.
      source += glob[i + 2] === '/' ? '(?:.*/)?' : '.*';
      i += glob[i + 2] === '/' ? 2 : 1;
    } else if (char === '*') source += '[^/]*';
    else if (char === '?') source += '[^/]';
    else if (char === '{') {
      const end = glob.indexOf('}', i);
      if (end < 0) source += '\\{';
      else {
        source += `(?:${glob
          .slice(i + 1, end)
          .split(',')
          .map((part) => part.replace(/[.+^$()|[\]\\]/g, '\\$&'))
          .join('|')})`;
        i = end;
      }
    } else source += char.replace(/[.+^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${source}$`);
}

/**
 * Finds the .css files (CSS modules included) that `patterns` name. Folders are searched
 * deeply, skipping node_modules, dist, build, out, coverage, .git and .next.
 *
 * @param patterns - Files, folders or globs. Relative paths start at `cwd`. Empty means `cwd` itself.
 * @param cwd - The folder to resolve patterns from. Defaults to `process.cwd()`.
 * @returns Paths relative to `cwd`, sorted, with forward slashes.
 * @throws When a plain path (not a glob) doesn't exist.
 */
export function findCssFiles(patterns: string[], cwd = process.cwd()) {
  const found = new Set<string>();
  const scans = new Map<string, string[] | 'all'>();
  for (const pattern of patterns.length ? patterns : ['.']) {
    const path = toPosix(pattern);
    const wildcard = path.search(/[*?{]/);
    if (wildcard < 0) {
      const full = resolve(cwd, path);
      const stat = statSync(full, { throwIfNoEntry: false });
      if (!stat) throw new Error(`Not found: ${pattern}`);
      if (stat.isDirectory()) scans.set(full, 'all');
      else found.add(toPosix(relative(cwd, full)));
      continue;
    }

    // Only the part after the last literal folder needs pattern matching.
    const start = path.lastIndexOf('/', wildcard) + 1;
    const dir = resolve(cwd, path.slice(0, start));
    const filters = scans.get(dir) ?? [];
    if (filters !== 'all') {
      filters.push(path.slice(start));
      scans.set(dir, filters);
    }
  }

  function walk(dir: string, matches: (file: string, name: string) => boolean) {
    const prefix = dir.endsWith(sep) ? dir : dir + sep;
    const filters = scans.get(dir);
    scans.delete(dir);
    if (filters === 'all') matches = () => true;
    else if (filters) {
      const parent = matches;
      const names = new Set<string>();
      const expressions: RegExp[] = [];
      for (const glob of filters) {
        if (/^\*\*\/[^/*?{]+$/.test(glob)) names.add(glob.slice(3));
        else expressions.push(globToRegExp(glob));
      }
      matches = (file, name) => {
        if (names.has(name) || parent(file, name)) return true;
        const local = toPosix(file.slice(prefix.length));
        return expressions.some((pattern) => pattern.test(local));
      };
    }
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!SKIP.has(entry.name)) walk(prefix + entry.name, matches);
      } else if (entry.name.endsWith('.css')) {
        const file = prefix + entry.name;
        if (matches(file, entry.name)) found.add(toPosix(relative(cwd, file)));
      }
    }
  }

  // Walk parents first. Explicitly requested build folders still get their own turn.
  for (const dir of [...scans.keys()].sort()) {
    if (scans.has(dir) && statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
      walk(dir, () => false);
    }
  }
  return [...found].sort();
}

/**
 * Finds the files `patterns` name, reads them and runs `analyze`. This is what the CLI does.
 *
 * @param patterns - Files, folders or globs, as for `findCssFiles`.
 * @param options - `analyze`'s options, plus `cwd` to resolve patterns from.
 * @returns The report, with file paths relative to `cwd`.
 *
 * @example
 * ```ts
 * import { analyzeFiles, formatReport } from 'css-twins';
 *
 * const report = analyzeFiles(['src', 'styles/main.css'], { scale: [120, 200, 350] });
 * if (report.scorecard.componentCopies > 0) console.log(formatReport(report));
 * ```
 */
export function analyzeFiles(
  patterns: string[],
  options: Options & { cwd?: string } = {}
): Report {
  const cwd = options.cwd ?? process.cwd();
  const sources = findCssFiles(patterns, cwd).map((file) => ({
    file,
    css: readFileSync(resolve(cwd, file), 'utf8'),
  }));
  return analyze(sources, options);
}
