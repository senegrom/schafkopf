import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { render } from 'svelte/server';
import { get } from 'svelte/store';
import { SETS, setOf } from '../src/cards/sets.js';
import { cut, fit, pictureAt } from '../src/lib/cut.js';
import { loadSet, loadSets, ready } from '../src/lib/card-pictures.js';
import { componentLoader } from './fixtures/load-component.js';

const PRINTED = SETS.filter(set => set.pictures), sheets = ({ pictures: { whole, figures, signs } }) => [whole, figures, signs];

/** How wide and high a WebP picture is, by its first bytes. */
function sizeOf(url) {
  const file = readFileSync(new URL(url));
  assert.equal(file.toString('latin1', 0, 4) + file.toString('latin1', 8, 12), 'RIFFWEBP', url);
  if (file.toString('latin1', 12, 16) === 'VP8X') return [file.readUIntLE(24, 3) + 1, file.readUIntLE(27, 3) + 1];
  assert.equal(file.toString('latin1', 12, 16), 'VP8 ', url);
  return [file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff];
}

test('each set has a name of its own, and says who drew it', () => {
  assert.ok(SETS.length > 1 && PRINTED.length < SETS.length, 'one of them needs no pictures');
  for (const part of ['id', 'name']) assert.equal(new Set(SETS.map(set => set[part])).size, SETS.length, part);
  for (const { id, name, by } of SETS) assert.ok(/^[a-z0-9-]+$/.test(id) && name.length < 20 && by.length < 40, id);
});

test('a set that is not on the list, or no longer, is the first one', () => {
  for (const set of SETS) assert.equal(setOf(set.id), set);
  for (const id of [undefined, null, 4, '', 'Klar', 'constructor']) assert.equal(setOf(id), SETS[0]);
});

test('the pictures are as large as the list says, and hold all that is cut out of them', () => {
  for (const set of PRINTED) {
    const { whole, figures, signs } = set.pictures;
    for (const { url, size } of sheets(set)) assert.deepEqual(sizeOf(url), size, url);
    assert.deepEqual([whole, figures].map(({ size, wide, high, gap }) => [size[0] / (wide + 2 * gap), size[1] / (high + 2 * gap)]), [[8, 4], [4, 4]]);
    assert.equal(signs.boxes.length, 4);
    for (const [x, y, wide, high] of signs.boxes) assert.ok(Math.min(x, y) >= signs.rim && x + wide + signs.rim <= signs.size[0] && y + high + signs.rim <= signs.size[1], `${set.id}: ${[x, y, wide, high]}`);
  }
});

test('beside the pictures of a set stands where they are from and how they are made, with no way that is only somebody\'s own', () => {
  for (const set of PRINTED) {
    const folder = new URL('./', set.pictures.whole.url), files = readdirSync(folder);
    assert.deepEqual(files.filter(name => name.endsWith('.webp')).length, 3);
    for (const name of ['SOURCE.md', 'sheets.py']) assert.doesNotMatch(readFileSync(new URL(name, folder), 'utf8'), /\b[A-Z]:[\\/]|\/home\/|\/Users\//, `${set.id}: ${name}`);
    assert.ok(readFileSync(new URL('../public/LICENSE.txt', import.meta.url), 'utf8').includes(set.name), `LICENSE.txt names ${set.name}`);
  }
});

test('a picture is fitted into its place, and cut out of its sheet to the point', () => {
  assert.deepEqual(fit([10, 20, 40, 60], 10, 10), [10, 30, 40, 40]);
  assert.deepEqual(fit([10, 20, 40, 60], 10, 30), [20, 20, 20, 60]);
  assert.deepEqual(fit([10, 20, 40, 60], 10, 10, true), [10, 20, 40, 40]);
  const sheet = { url: 'x.webp', size: [440, 220], wide: 100, high: 100, gap: 5 };
  assert.deepEqual([pictureAt(sheet, 0, 0), pictureAt(sheet, 3, 1)], [[5, 5, 100, 100], [335, 115, 100, 100]]);
  const style = Object.fromEntries(cut(sheet, pictureAt(sheet, 3, 1), [10, 90, 50, 45], [100, 180]).split(';').map(rule => rule.split(/:(.*)/s).slice(0, 2)));
  assert.deepEqual(style, { left: '10%', top: '50%', width: '50%', height: '25%', 'background-image': 'url("x.webp")', 'background-size': '440% 220%', 'background-position': '98.529% 95.833%' });
});

test('nothing of a card lies outside of it, small or whole, as a trump or not', async () => {
  const Printed = await componentLoader()('Printed.svelte'), number = (tag, name) => Number(new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1] ?? 0);
  for (const { id, pictures } of PRINTED) for (let card = 0; card < 32; card++) for (const trump of [false, true]) {
    const html = render(Printed, { props: { card, trump, pictures } }).body, what = `${id}, card ${card}${trump ? ', trump' : ''}`;
    const parts = [...html.matchAll(/left:([\d.]+)%;top:([\d.]+)%;width:([\d.]+)%;height:([\d.]+)%/g)].map(([, ...edges]) => edges.map(Number)), letters = html.match(/<use [^>]*>/g);
    assert.deepEqual([parts.length, letters.length], [[3, 4, 5, 7].includes(card & 7) ? 3 : 2, 2], what);
    // A trump's picture ends over the dark line of its bar, which begins at 161 of 180.
    for (const [left, top, width, height] of parts) assert.ok(left >= 0 && left + width <= 100 && top >= 0 && top + height <= (trump ? 100 * 161 / 180 + .01 : 100), `${what}: ${[left, top, width, height]}`);
    for (const letter of letters) assert.ok(number(letter, 'x') >= 0 && number(letter, 'x') + number(letter, 'width') <= 100 && number(letter, 'y') >= 0 && number(letter, 'y') + number(letter, 'height') <= (trump ? 161 : 180), `${what}: ${letter}`);
  }
});

test('the drawn cards stand in until all pictures of a set are there, and one that did not come is asked for again', async t => {
  const Face = await componentLoader()('Face.svelte'), faces = set => render(Face, { props: { card: 4, trump: true, set } }).body, [set] = PRINTED;
  const asked = [];
  let lost = '';
  globalThis.Image = class { async decode() { asked.push(this.src); if (this.src === lost) throw new Error('lost on the way'); } };
  t.after(() => { delete globalThis.Image; });
  assert.doesNotMatch(faces(set), /webp/);
  lost = set.pictures.signs.url;
  await loadSet(set);
  assert.deepEqual([asked.length, get(ready)], [3, []]);
  assert.doesNotMatch(faces(set), /webp/);
  lost = '';
  await Promise.all([loadSets(), loadSets()]);
  assert.deepEqual([asked.length, get(ready)], [3 + 3 * PRINTED.length, PRINTED.map(set => set.pictures)]);
  for (const { url } of sheets(set)) assert.ok(faces(set).includes(url), url);
  for (const other of SETS) if (!other.pictures) assert.doesNotMatch(faces(other), /webp/);
});
