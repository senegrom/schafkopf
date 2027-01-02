/** Runs the browser checks: every script here whose name ends in -check.mjs.
 * Each process retains its own browser/context lifecycle and failure evidence.
 * Every script runs, whichever failed before it. At the end each failed script
 * runs once more, and only one that fails again fails the suite; one that
 * passes on its second try is named as FLAKY. What a failed script wrote to
 * test-results on its first try is kept in test-results/first-try.
 * Names run only those scripts, and --list prints what would run. Of all of
 * them, or of those named, --part 2/3 runs the second of three shares that take
 * about the same time, for machines beside each other:
 *   node scripts/browser-suite.mjs [--list] [--part 2/3] [script.mjs ...] */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const here = fileURLToPath(new URL('./', import.meta.url));
const scripts = readdirSync(here).filter(name => name.endsWith('-check.mjs')).sort();
const { values: { list, part }, positionals: named } = parseArgs({ allowPositionals: true, options: { list: { type: 'boolean' }, part: { type: 'string', default: '1/1' } } });
const unknown = named.filter(name => !scripts.includes(name));
if (unknown.length) throw new Error(`Not in the browser suite: ${unknown.join(', ')}`);

// How many minutes a script takes on GitHub's machines; one that is not here, about one.
const MINUTES = { 'network-check.mjs': 7, 'tip-check.mjs': 7, 'real-table-check.mjs': 4, 'side-check.mjs': 4, 'price-check.mjs': 3, 'tally-check.mjs': 3, 'play-check.mjs': 2, 'review-check.mjs': 2 };
const minutes = script => MINUTES[script] ?? 1;
/** One of so many shares of these scripts: the longest first, each goes to the share that has least to do. */
function shareOf(all) {
  const [nth, count] = part.split('/').map(Number);
  if (!/^[1-9]\/[1-9]$/.test(part) || nth > count) throw new Error(`Not a part: ${part}`);
  const shares = Array.from({ length: count }, () => ({ takes: 0, scripts: [] }));
  for (const script of [...all].sort((a, b) => minutes(b) - minutes(a))) {
    const share = shares.reduce((least, one) => (one.takes < least.takes ? one : least));
    share.takes += minutes(script);
    share.scripts.push(script);
  }
  return shares[nth - 1].scripts.sort();
}
const chosen = shareOf(named.length ? scripts.filter(script => named.includes(script)) : scripts);

if (list) {
  for (const script of chosen) console.log(script);
} else {
  const web = fileURLToPath(new URL('../', import.meta.url)), evidence = join(web, 'test-results');
  /** Runs one script, and says whether it passed. */
  const passes = script => {
    const run = spawnSync(process.execPath, [join(here, script)], { cwd: web, stdio: 'inherit' });
    if (run.error) console.error(run.error);
    return !run.error && !run.signal && run.status === 0;
  };
  /** When each file in test-results was last written, by its name. */
  const written = () => new Map(existsSync(evidence) ? readdirSync(evidence, { withFileTypes: true })
    .filter(entry => entry.isFile()).map(({ name }) => [name, statSync(join(evidence, name)).mtimeMs]) : []);
  // Each script that failed, with the files its first try wrote.
  const failed = new Map();
  let before = written();
  for (const script of chosen) {
    console.log(`\n== Browser regression: ${script}`);
    const passed = passes(script), after = written();
    if (!passed) failed.set(script, [...after.keys()].filter(name => after.get(name) !== before.get(name)));
    before = after;
  }
  // The first tries' pictures and reports show the failures, and the second
  // tries would write over them, so they move to first-try, in place of an
  // earlier run's.
  if (failed.size) {
    const firstTry = join(evidence, 'first-try');
    rmSync(firstTry, { recursive: true, force: true });
    mkdirSync(firstTry, { recursive: true });
    for (const name of new Set([...failed.values()].flat())) renameSync(join(evidence, name), join(firstTry, name));
  }
  const flaky = [], broken = [];
  for (const script of failed.keys()) {
    console.log(`\n== Browser regression: ${script}, second try`);
    (passes(script) ? flaky : broken).push(script);
  }
  console.log(`\n${chosen.length - broken.length}/${chosen.length} browser scripts passed`);
  for (const script of flaky) console.log(`FLAKY ${script}: passed on its second try`);
  for (const script of broken) console.error(`FAIL ${script}`);
  if (broken.length) process.exitCode = 1;
}
