/** What a built page has for its players, taken from a folder with its sources and its engine: nothing here is a copy of it. */
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { PageWorker } from './page-worker.mjs';

export const { signal } = new AbortController();

/** The folder's modules by name, its engine ready. */
export async function pageOf(folder) {
  const web = pathToFileURL(resolve(folder) + '/'), lib = name => import(new URL(`src/lib/${name}`, web).href);
  const engine = await import(new URL('src/wasm/schafkopf.js', web).href);
  await engine.default({ module_or_path: await readFile(new URL('src/wasm/schafkopf_bg.wasm', web)) });
  return { web, lib, Deal: engine.Deal, workerOf: name => () => new PageWorker(new URL(`src/lib/${name}`, web).href) };
}

/** A network of the page by its own client and in its own worker, once it is there. `Client` is the class that this version of the page has for it. */
export async function networkOf(page, Client, name) {
  globalThis.document = { baseURI: page.web.href };
  return new Promise((done, failed) => {
    const network = new Client(({ state }) => { if (state === 'ready') done(network); if (state === 'failed') failed(new Error(`${name} has failed`)); }, page.workerOf('network.worker.js'));
    network.start(name);
  });
}

/** Two halves of a deal's number, as the engine takes them. */
export const halves = seed => [Math.floor(seed / 2 ** 32), seed % 2 ** 32];
export const openIn = mask => [...mask.keys()].filter(move => mask[move]);
