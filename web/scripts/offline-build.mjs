/** Content-addressed inventory of the actual production output, written into its service worker. */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, relative, resolve } from 'node:path';
import { copyRuntimeAssets } from './runtime-assets.mjs';

export async function buildOffline(root) {
  const files = (await readdir(root, { recursive: true, withFileTypes: true })).filter(entry => !entry.isDirectory())
    .map(entry => relative(root, join(entry.parentPath, entry.name)).replaceAll('\\', '/')).filter(url => url !== 'sw.js').sort();
  for (const needed of [/^index\.html$/, /^assets\/schafkopf_bg-[^/]+\.wasm$/]) if (!files.some(url => needed.test(url))) throw new Error(`Offline build has no file ${needed}`);
  const entries = await Promise.all(files.map(async url => {
    const data = await readFile(join(root, url));
    return { url, hash: createHash('sha256').update(data).digest('hex'), bytes: data.length };
  }));
  const worker = await readFile(new URL('../src/offline/service-worker.js', import.meta.url), 'utf8');
  await writeFile(join(root, 'sw.js'), worker.replace('/* OFFLINE_SITE */ null', JSON.stringify(entries)));
  return entries;
}

/** Which of these modules' packages LICENSE.txt does not name: their notice has to go out with the page. */
export function unnamed(modules, licence) {
  const packages = new Set(modules.map(id => /.*\/node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(id.replaceAll('\\', '/'))?.[1]).filter(Boolean));
  return [...packages].filter(name => !licence.toLowerCase().includes(`\n  - ${name.toLowerCase()}`));
}

export function offlineBuild() {
  let source, output;
  return {
    name: 'schafkopf-offline', apply: 'build',
    configResolved(config) { source = resolve(config.root, 'public'); output = resolve(config.root, config.build.outDir); },
    async generateBundle(_, bundle) {
      const modules = Object.values(bundle).flatMap(chunk => Object.keys(chunk.modules ?? {}));
      const missing = unnamed(modules, await readFile(join(source, 'LICENSE.txt'), 'utf8'));
      if (missing.length) throw new Error(`public/LICENSE.txt does not name ${missing.join(', ')}`);
    },
    async closeBundle() {
      await copyRuntimeAssets(source, output);
      const entries = await buildOffline(output);
      console.log(`Offline: ${entries.length} files, ${entries.reduce((sum, entry) => sum + entry.bytes, 0)} bytes`);
    },
  };
}
