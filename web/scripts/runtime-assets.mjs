/** Publishes the files of public/ that are on the list, the manifest with its words filled in. */
import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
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
