/** The page's own module workers, each in a thread of Node. This file is both sides: what the page takes for a Worker, and what runs in the thread. */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker as Thread, workerData } from 'node:worker_threads';

export class PageWorker {
  onmessage = null; onerror = null; onmessageerror = null;
  constructor(script) {
    this.thread = new Thread(new URL(import.meta.url), { workerData: { script: String(script) } });
    this.thread.on('message', data => this.onmessage?.({ data }));
    this.thread.on('error', error => this.onerror?.({ message: String(error) }));
  }
  postMessage(data, transfer) { this.thread.postMessage(data, transfer); }
  terminate() { return this.thread.terminate(); }
}

if (!isMainThread && workerData?.script) {
  const real = globalThis.fetch;
  globalThis.fetch = async (what, how) => {
    const url = String(what?.url ?? what);
    if (!url.startsWith('file:')) return real(what, how);
    return new Response(await readFile(fileURLToPath(url)), { headers: { 'Content-Type': url.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' } });
  };
  globalThis.self = { postMessage: (data, transfer) => parentPort.postMessage(data, transfer) };
  await import(workerData.script);
  parentPort.on('message', data => globalThis.self.onmessage({ data }));
}
