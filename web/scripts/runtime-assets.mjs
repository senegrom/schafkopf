/** Publishes the files of public/ that are on the list, the manifest with its words filled in, and the network with its runtime. */
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILES as NETWORK } from '../network/files.js';
import { fillJson } from './page-words.mjs';

const FILES = ['LICENSE.txt', 'apple-touch-icon.png', 'favicon-16x16.png', 'favicon-32x32.png', 'favicon.ico',
  'icons/schafkopf-192.png', 'icons/schafkopf-512.png', 'icons/schafkopf-512-maskable.png', 'manifest.webmanifest'];

export async function copyRuntimeAssets(source, output) {
  const there = (await readdir(source, { recursive: true, withFileTypes: true })).filter(entry => !entry.isDirectory())
    .map(entry => join(entry.parentPath, entry.name).slice(join(source, '/').length).replaceAll('\\', '/'));
  // The whole list is compared before anything is copied: a file left out here would be missing from the page, or from its licence.
  const wrong = [...FILES.filter(name => !there.includes(name)).map(name => `${name} is missing`),
    ...there.filter(name => !FILES.includes(name)).map(name => `${name} is not on the list`)];
  if (wrong.length) throw new Error(`public/: ${wrong.join(', ')}`);
  for (const name of FILES) {
    const target = join(output, name);
    await mkdir(dirname(target), { recursive: true });
    if (name === 'manifest.webmanifest') await writeFile(target, fillJson(await readFile(join(source, name), 'utf8')));
    else await copyFile(join(source, name), target);
  }
}

/** The network and its runtime, each as the page will check it. One that is hosted elsewhere has a whole address, and is not copied. */
export async function copyNetwork(output, files = NETWORK, folder = fileURLToPath(new URL('../', import.meta.url))) {
  for (const { url, bytes, sha256 } of Object.values(files)) {
    if (/^https:/.test(url)) continue;
    const data = await readFile(join(folder, url));
    if (data.length !== bytes || createHash('sha256').update(data).digest('hex') !== sha256) throw new Error(`${url} is not the file that network/files.js names`);
    await mkdir(dirname(join(output, url)), { recursive: true });
    await writeFile(join(output, url), data);
  }
}
