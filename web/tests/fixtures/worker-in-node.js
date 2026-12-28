/** A worker of the page in a thread of Node: what `new Worker(url, { type: 'module' })` is in a browser, as far as such a worker needs it. This file is both
 * sides of it, the page's and the thread's. */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker as Thread, workerData } from 'node:worker_threads';

export class WorkerInNode {
  #thread;
  /** @param {URL} url */
  constructor(url) {
    this.#thread = new Thread(new URL(import.meta.url), { workerData: { page: url.href } });
    this.#thread.on('message', data => this.onmessage?.({ data }));
    this.#thread.on('error', error => this.onerror?.({ message: error.message }));
  }
  postMessage(data) { this.#thread.postMessage(data); }
  terminate() { this.#thread.terminate(); }
}

if (!isMainThread && workerData?.page) {
  // The engine asks for its module as in a browser, and Node fetches no files.
  globalThis.fetch = async url => new Response(await readFile(fileURLToPath(url)), { headers: { 'Content-Type': 'application/wasm' } });
  globalThis.self = { postMessage: data => parentPort.postMessage(data) };
  await import(workerData.page);
  // What has come meanwhile waits until somebody listens.
  parentPort.on('message', data => self.onmessage({ data }));
}
