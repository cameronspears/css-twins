# Changelog

## December 28, 2026

I retired css-twins and closed the hosted demo. Version 0.2.0 was the final
release. Existing installs need no changes. See the [install instructions](README.md#install)
if you need another copy.

## 0.2.0

See [where each flagged timing comes from](README.md#find-where-a-timing-comes-from).
The report shows the file, line, column, and number of uses. If several rules use the same
variable, the report points to its definition once. Use `--json` for the full list.

## 0.1.2

Use a full path to a file or folder, or include wildcards in the path. When searches
overlap, css-twins reads each folder once. See the [timings](README.md#finding-files) and
[path checks](test/analyze.test.ts).

## 0.1.1

Repeated styles now share comparisons. Copies still count when choosing
the closest match. See the [scan times and test cases](README.md#scan-time).

## 0.1.0 (2026-11-24)

First release.

- `css-twins [paths or globs...]` scans `.css` files and CSS modules and prints a short report.
- Finds components that are almost the same (buttons, cards, headings, inputs, chips, menus, labels), animations that do the same thing, stray timings, easings that are nearly the same curve, and states with more than one look.
- Points each group at the shared class it could become. Shared files are the ones with `:root` tokens, or whatever `--shared` names.
- `--json`, `--threshold`, `--scale`, `--shared`, `--config` and `css-twins.config.json`.
- `--fail-on` and `--baseline` for CI, with exit codes 0, 1 and 2.
- Color in a terminal, off with `NO_COLOR` or `--no-color`, on with `FORCE_COLOR`.
- Library: `analyze`, `analyzeFiles`, `formatReport`, `compare` and friends, with types and docs.
- A browser playground in `demo/`.
