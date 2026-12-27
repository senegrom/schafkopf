/** Content-addressed inventory of the actual production output, written into its service worker. The networks and their runtime are on a list of their own: only
 * those who play against a network load them, and the page keeps them by itself (src/lib/kept-files.js). So are the pictures of the sets of cards, as a
 * player needs only those of the cards he has chosen; but the first set, which everybody has who has not chosen, comes with the game. */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, relative, resolve } from 'node:path';
import { FILES as NETWORK } from '../network/files.js';
import { SETS } from '../src/cards/sets.js';
import { filesOf } from '../src/lib/card-pictures.js';
import { copyNetwork, copyRuntimeAssets } from './runtime-assets.mjs';

const PICTURES = /^assets\/(whole|figures|signs)-[^/]+\.webp$/, hashOf = data => createHash('sha256').update(data).digest('hex');

export async function buildOffline(root, network = NETWORK) {
  const files = (await readdir(root, { recursive: true, withFileTypes: true })).filter(entry => !entry.isDirectory())
    .map(entry => relative(root, join(entry.parentPath, entry.name)).replaceAll('\\', '/')).filter(url => url !== 'sw.js' && !url.startsWith('network/')).sort();
  for (const needed of [/^index\.html$/, /^assets\/schafkopf_bg-[^/]+\.wasm$/]) if (!files.some(url => needed.test(url))) throw new Error(`Offline build has no file ${needed}`);
  const entries = await Promise.all(files.map(async url => {
    const data = await readFile(join(root, url));
    return { url, hash: hashOf(data), bytes: data.length };
  }));
  const worker = await readFile(new URL('../src/offline/service-worker.js', import.meta.url), 'utf8');
  const first = await Promise.all(filesOf(SETS[0]).map(async url => hashOf(await readFile(new URL(url))))), isLater = ({ url, hash }) => PICTURES.test(url) && !first.includes(hash);
  const always = entries.filter(entry => !isLater(entry)), later = entries.filter(isLater), played = Object.entries(network).map(([name, { url, bytes, sha256 }]) => ({ name, url, hash: sha256, bytes }));
  const lists = { OFFLINE_SITE: always, OFFLINE_LATER: later, OFFLINE_NETWORK: played };
  await writeFile(join(root, 'sw.js'), Object.entries(lists).reduce((text, [name, list]) => text.replace(`/* ${name} */ null`, JSON.stringify(list)), worker));
  return { always, later };
}

/** Which of these modules' packages LICENSE.txt does not name: their notice has to go out with the page. */
export function unnamed(modules, licence) {
  const packages = new Set(modules.map(id => /.*\/node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(id.replaceAll('\\', '/'))?.[1]).filter(Boolean));
  return [...packages].filter(name => !licence.toLowerCase().includes(`\n  - ${name.toLowerCase()}`));
}

/** Stops a build with a package that LICENSE.txt does not name. A worker is built by itself, and so has this check of its own. */
export function namedPackages() {
  let licence;
  return {
    name: 'schafkopf-named-packages', apply: 'build',
    configResolved(config) { licence = join(resolve(config.root, 'public'), 'LICENSE.txt'); },
    async generateBundle(_, bundle) {
      const modules = Object.values(bundle).flatMap(chunk => Object.keys(chunk.modules ?? {}));
      const missing = unnamed(modules, await readFile(licence, 'utf8'));
      if (missing.length) throw new Error(`public/LICENSE.txt does not name ${missing.join(', ')}`);
    },
  };
}

export function offlineBuild() {
  let source, output;
  return {
    name: 'schafkopf-offline', apply: 'build',
    configResolved(config) { source = resolve(config.root, 'public'); output = resolve(config.root, config.build.outDir); },
    async writeBundle() {
      await copyRuntimeAssets(source, output);
      await copyNetwork(output);
      for (const [what, entries] of Object.entries(await buildOffline(output))) console.log(`Offline, ${what}: ${entries.length} files, ${entries.reduce((sum, entry) => sum + entry.bytes, 0)} bytes`);
    },
  };
}
