import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../src/', import.meta.url));

async function sources(dir) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) { if (entry.name !== 'wasm') found.push(...await sources(path)); }
    else if (/\.(svelte|css|js)$/.test(entry.name)) found.push(path);
  }
  return found;
}

// A floor in pixels grows with the words it holds up: max(16px, 1em).
const sizedInPixels = text => [...text.matchAll(/\bfont(?:-size)?:[^;}]*\dpx[^;}]*/g)].map(([size]) => size).filter(size => !/max\([\d.]+px, 1em\)/.test(size));

test('no words are sized in pixels, which would leave them small under a larger font size set in the browser', async () => {
  const sized = [];
  for (const file of await sources(src)) for (const size of sizedInPixels(await readFile(file, 'utf8'))) sized.push(`${relative(src, file)}: ${size}`);
  assert.deepEqual(sized, []);
  assert.deepEqual(sizedInPixels('a { font: 16px sans-serif } b { font-size: 1rem } c { font-size: max(16px, 1em) }'), ['font: 16px sans-serif ']);
});

// index.html lets in every browser that can measure the table by its own size,
// Chrome from 105 and Safari from 16. These functions came to Chrome with 110.
test('no module asks for a function that a browser which can draw the table does not have', async () => {
  const newer = /\.(?:toSorted|toSpliced|toReversed|with)\(/g, found = [];
  for (const file of await sources(src)) for (const [call] of (await readFile(file, 'utf8')).matchAll(newer)) found.push(`${relative(src, file)}: ${call}`);
  assert.deepEqual(found, []);
});

/** The upper bounds in these files whose partner is the next whole pixel. */
function gaps(files) {
  const bounds = [];
  for (const [file, text] of Object.entries(files)) {
    // In a stylesheet's media and container queries, and in the strings
    // handed to matchMedia, a bound is written in parentheses.
    for (const [, side, axis, value] of text.matchAll(/\((max|min)-(width|height):\s*([\d.]+)px\)/g)) bounds.push({ file, side, axis, value: Number(value) });
  }
  const mins = new Set(bounds.filter(bound => bound.side === 'min').map(bound => `${bound.axis} ${bound.value}`));
  return bounds.filter(bound => bound.side === 'max' && Number.isInteger(bound.value) && mins.has(`${bound.axis} ${bound.value + 1}`))
    .map(bound => `${bound.file}: (max-${bound.axis}: ${bound.value}px)`);
}

// A window whose width is not a whole number of CSS pixels, as at a browser
// zoom of 110 or 125 per cent (951 device pixels at 125% are 760.8), matches
// neither (max-width: 760px) nor (min-width: 761px). An upper bound whose
// partner is the next whole pixel ends at .98 of the pixel before it.
test('no width or height falls between a max- bound and the min- bound of the next whole pixel', async () => {
  const files = {};
  for (const file of await sources(src)) files[relative(src, file).replaceAll('\\', '/')] = await readFile(file, 'utf8');
  assert.deepEqual(gaps(files), []);
  assert.deepEqual(gaps({ 'a.css': '@media (max-width: 760px) {} @media (max-height: 500.98px) {}', 'b.css': '@media (min-width: 761px) and (min-height: 501px) {}' }),
    ['a.css: (max-width: 760px)']);
});
