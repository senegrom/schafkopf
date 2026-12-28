import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copyNetwork, copyRuntimeAssets } from '../scripts/runtime-assets.mjs';
import { fillHtml, fillJson } from '../scripts/page-words.mjs';
import { PAGE } from '../src/lib/words.de.js';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));

/** The page's own public files in a folder a test may change. */
async function publicCopy(t) {
  const root = await mkdtemp(join(tmpdir(), 'schafkopf-assets-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = join(root, 'public'), output = join(root, 'dist');
  await cp(PUBLIC, source, { recursive: true });
  return { source, output };
}

test('every public file is published as it is, and the manifest with its words', async t => {
  const { source, output } = await publicCopy(t);
  await copyRuntimeAssets(source, output);
  for (const name of ['LICENSE.txt', 'favicon.ico', 'icons/schafkopf-512-maskable.png']) assert.deepEqual(await readFile(join(output, name)), await readFile(join(source, name)));
  const manifest = JSON.parse(await readFile(join(output, 'manifest.webmanifest'), 'utf8'));
  assert.deepEqual([manifest.name, manifest.short_name, manifest.description, manifest.lang], [PAGE.name, PAGE.name, PAGE.about, 'de']);
});

test('a file that is missing or that nobody has put on the list stops the build before anything is copied', async t => {
  const { source, output } = await publicCopy(t);
  await writeFile(join(source, 'icons/draft.png'), 'a draft');
  await rm(join(source, 'LICENSE.txt'));
  await assert.rejects(copyRuntimeAssets(source, output), /LICENSE\.txt is missing, icons\/draft\.png is not on the list/);
  await assert.rejects(readFile(join(output, 'favicon.ico')), { code: 'ENOENT' });
});

test('a word is written as its file needs it, and one that words.de.js does not have stops the build', t => {
  t.mock.property(PAGE, 'about', 'Unter & "Ober" <3');
  assert.equal(fillHtml('<meta content="{{about}}">'), '<meta content="Unter &amp; &quot;Ober&quot; &lt;3">');
  assert.deepEqual(JSON.parse(fillJson('{"about":"{{about}}"}')), { about: 'Unter & "Ober" <3' });
  assert.throws(() => fillHtml('{{nothing}}'), /words\.de\.js has no PAGE\.nothing/);
});

test('the network is published as the page will check it, and one that is hosted elsewhere is left there', async t => {
  const root = await mkdtemp(join(tmpdir(), 'schafkopf-network-')), output = join(root, 'dist');
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'network'));
  await writeFile(join(root, 'network/network-1.bin'), 'a network');
  const network = { url: 'network/network-1.bin', bytes: 9, sha256: createHash('sha256').update('a network').digest('hex') };
  const runtime = { url: 'https://elsewhere.invalid/runtime.wasm', bytes: 1, sha256: '00' };
  await copyNetwork(output, { network, runtime }, root);
  assert.equal(await readFile(join(output, 'network/network-1.bin'), 'utf8'), 'a network');
  await assert.rejects(copyNetwork(output, { network: { ...network, sha256: '00' } }, root), /network\/network-1\.bin is not the file that network\/files\.js names/);
});
