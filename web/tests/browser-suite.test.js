/** Run the browser suite over stand-in scripts, without starting Chromium. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const suite = fileURLToPath(new URL('../scripts/browser-suite.mjs', import.meta.url));
const run = (args, script = suite) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });

/** A copy of the suite with stand-ins beside it: each exits with the code
 * given for its try, and writes its try's number into a picture in
 * test-results. */
async function standIns(t, exits) {
  const folder = await mkdtemp(join(tmpdir(), 'schafkopf-suite-')), copy = join(folder, 'scripts', 'browser-suite.mjs');
  t.after(() => rm(folder, { recursive: true, force: true }));
  await mkdir(join(folder, 'scripts'));
  await copyFile(suite, copy);
  for (const [name, codes] of Object.entries(exits)) {
    await writeFile(join(folder, 'scripts', name), `import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const tries = existsSync('${name}.tries') ? Number(readFileSync('${name}.tries', 'utf8')) + 1 : 1;
writeFileSync('${name}.tries', String(tries));
mkdirSync('test-results', { recursive: true });
writeFileSync('test-results/${name}.png', 'try ' + tries);
console.log('ran ${name}, try ' + tries);
process.exitCode = ${JSON.stringify(codes)}[tries - 1];
`);
  }
  return { copy, evidence: join(folder, 'test-results') };
}

test('every browser check in the folder runs, in the order of their names, and names choose among them', async t => {
  const checks = (await readdir(new URL('../scripts/', import.meta.url))).filter(name => name.endsWith('-check.mjs')).sort();
  assert.deepEqual(run(['--list']).stdout.split('\n').filter(Boolean), checks);
  const { copy } = await standIns(t, { 'b-check.mjs': [0], 'a-check.mjs': [0], 'check-icons.mjs': [1] });
  assert.equal(run(['--list'], copy).stdout, 'a-check.mjs\nb-check.mjs\n');
  assert.equal(run(['--list', 'b-check.mjs'], copy).stdout, 'b-check.mjs\n');
  const unknown = run(['no-such-check.mjs'], copy);
  assert.notEqual(unknown.status, 0);
  assert.match(unknown.stderr, /Not in the browser suite: no-such-check\.mjs/);
});

test('the shares of the suite are all of it, each script in one of them, and the two longest in different ones', async t => {
  const listed = (...args) => run(['--list', ...args]).stdout.split('\n').filter(Boolean), all = listed();
  for (const count of [1, 2, 3, 4]) {
    const shares = Array.from({ length: count }, (_, nth) => listed('--part', `${nth + 1}/${count}`));
    assert.deepEqual(shares.flat().sort(), all);
    for (const share of shares) assert.ok(share.length, `${count} shares, one of them empty`);
  }
  for (const count of [2, 3]) assert.ok(Array.from({ length: count }, (_, nth) => listed('--part', `${nth + 1}/${count}`)).every(share => !(share.includes('network-check.mjs') && share.includes('tip-check.mjs'))), `${count} shares`);
  const some = ['play-check.mjs', 'side-check.mjs', 'tally-check.mjs'];
  assert.deepEqual([...listed('--part', '1/2', ...some), ...listed('--part', '2/2', ...some)].sort(), some, 'of those that are named');
  const { copy } = await standIns(t, { 'a-check.mjs': [0], 'b-check.mjs': [1, 1], 'c-check.mjs': [0] });
  assert.deepEqual([run(['--part', '1/2'], copy), run(['--part', '2/2'], copy)].map(({ status, stdout }) => [status, stdout.match(/^ran .*/gm)]),
    [[0, ['ran a-check.mjs, try 1', 'ran c-check.mjs, try 1']], [1, ['ran b-check.mjs, try 1', 'ran b-check.mjs, try 2']]]);
  for (const part of ['0/3', '4/3', '3', '1/0', 'x/y', '-1/2']) {
    const refused = run(['--list', '--part', part]);
    assert.notEqual(refused.status, 0, part);
    assert.equal(refused.stdout, '', part);
  }
});

test('a failed script runs once more at the end, and fails the suite only if it fails again', async t => {
  const { copy, evidence } = await standIns(t, { 'a-check.mjs': [3, 3], 'b-check.mjs': [0], 'c-check.mjs': [1, 0] });
  // An earlier run's evidence: a picture the first stand-in writes over, and a first try of its own.
  await mkdir(join(evidence, 'first-try'), { recursive: true });
  await writeFile(join(evidence, 'first-try', 'earlier.png'), 'an earlier run');
  await writeFile(join(evidence, 'a-check.mjs.png'), 'an earlier run');
  await utimes(join(evidence, 'a-check.mjs.png'), new Date(2026, 0, 1), new Date(2026, 0, 1));
  const suiteRun = run([], copy);
  assert.equal(suiteRun.status, 1);
  assert.deepEqual(suiteRun.stdout.match(/^ran .*/gm), ['ran a-check.mjs, try 1', 'ran b-check.mjs, try 1', 'ran c-check.mjs, try 1',
    'ran a-check.mjs, try 2', 'ran c-check.mjs, try 2']);
  assert.match(suiteRun.stdout, /\n2\/3 browser scripts passed\nFLAKY c-check\.mjs: passed on its second try\n/);
  assert.deepEqual(suiteRun.stderr.match(/^FAIL .*/gm), ['FAIL a-check.mjs']);
  // The second tries' pictures are where every picture goes, and the first tries' are kept beside them.
  assert.deepEqual((await readdir(join(evidence, 'first-try'))).sort(), ['a-check.mjs.png', 'c-check.mjs.png']);
  for (const name of ['a-check.mjs', 'c-check.mjs']) {
    assert.equal(await readFile(join(evidence, 'first-try', `${name}.png`), 'utf8'), 'try 1', name);
    assert.equal(await readFile(join(evidence, `${name}.png`), 'utf8'), 'try 2', name);
  }
  assert.equal(await readFile(join(evidence, 'b-check.mjs.png'), 'utf8'), 'try 1');
});

test('a script that passes on its second try passes the suite, and is named as flaky', async t => {
  const { copy } = await standIns(t, { 'b-check.mjs': [0], 'c-check.mjs': [1, 0] });
  const suiteRun = run([], copy);
  assert.equal(suiteRun.status, 0, suiteRun.stderr);
  assert.match(suiteRun.stdout, /\n2\/2 browser scripts passed\nFLAKY c-check\.mjs: passed on its second try\n/);
  assert.doesNotMatch(suiteRun.stderr, /^FAIL /m);
});
