import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { unnamed } from '../scripts/offline-build.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const file = read('../public/LICENSE.txt');

test('the licence the page hands out is the whole AGPL, and says where the source is', () => {
  assert.ok(file.includes(read('../../LICENSE').trim()));
  assert.ok(file.split('\n').includes('Its source code: https://github.com/senegrom/schafkopf'));
});

test('the build knows a package whose notice is missing', () => {
  const modules = ['C:\\web\\node_modules\\svelte\\src\\index.js', '/web/node_modules/@scope/part/index.js', '/web/node_modules/svelte/node_modules/inner/index.js', '/web/src/App.svelte'];
  assert.deepEqual(unnamed(modules, file), ['@scope/part', 'inner']);
  assert.deepEqual(unnamed(modules, 'With\n  - Svelte: ...\n  - @scope/part: ...\n  - inner: ...'), []);
});

// Crates that only write code while the engine is compiled, or of which nothing is left in it.
const COMPILED_AWAY = ['bumpalo', 'cfg-if', 'futures-core', 'futures-task', 'futures-util', 'once_cell', 'pin-project-lite', 'proc-macro2', 'quote', 'rustversion',
  'serde_core', 'serde_derive', 'slab', 'syn', 'unicode-ident', 'wasm-bindgen-macro', 'wasm-bindgen-macro-support', 'wasm-bindgen-shared'];

test('every crate the engine is built from is named, or known to leave nothing in it', () => {
  const crates = new Map(read('../../Cargo.lock').split('[[package]]').slice(1).map(text => [/name = "([^"]+)"/.exec(text)[1],
    { ours: !/^source = /m.test(text), needs: [...(/dependencies = \[([^\]]*)\]/.exec(text)?.[1] ?? '').matchAll(/"([^" ]+)/g)].map(([, name]) => name) }]));
  const built = new Set(['schafkopf-wasm']);
  for (const name of built) for (const needed of crates.get(name)?.needs ?? []) built.add(needed);
  const others = [...built].filter(name => crates.has(name) && !crates.get(name).ours && !COMPILED_AWAY.includes(name));
  assert.deepEqual(others.filter(name => !new RegExp(`^ {2}- (?:.* and )?${name}\\b`, 'm').test(file)), []);
});
