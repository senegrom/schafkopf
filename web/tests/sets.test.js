import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { render } from 'svelte/server';
import { get } from 'svelte/store';
import { SETS, setOf } from '../src/cards/sets.js';
import { fit, pictureAt } from '../src/lib/cut.js';
import { filesOf, held, loadSet, ready } from '../src/lib/card-pictures.js';
import { draw, faceOf, WHOLE } from '../src/lib/print.js';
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
  for (const { id, name, by } of SETS) assert.ok(/^[a-z0-9-]+$/.test(id) && name.length < 12 && by.length < 60, id);
});

test('a set that is not on the list, or no longer, is the first one', () => {
  for (const set of SETS) assert.equal(setOf(set.id), set);
  for (const id of [undefined, null, 4, '', 'Klar', 'constructor']) assert.equal(setOf(id), SETS[0]);
});

test('the pictures are as large as the list says, and hold all that is cut out of them', () => {
  for (const set of PRINTED) {
    const { whole, figures, signs } = set.pictures;
    for (const { url, size } of sheets(set)) assert.deepEqual(sizeOf(url), size, url);
    assert.deepEqual(sizeOf(set.preview), [310, 173], 'three small cards side by side');
    assert.deepEqual([whole, figures].map(({ size, wide, high, gap }) => [size[0] / (wide + 2 * gap), size[1] / (high + 2 * gap)]), [[8, 4], [4, 4]]);
    assert.equal(signs.boxes.length, 4);
    for (const [x, y, wide, high] of signs.boxes) assert.ok(Math.min(x, y) >= signs.rim && x + wide + signs.rim <= signs.size[0] && y + high + signs.rim <= signs.size[1], `${set.id}: ${[x, y, wide, high]}`);
  }
});

test('beside the pictures of a set stands where they are from, and whoever has to be named is', () => {
  for (const set of PRINTED) {
    const folder = new URL('./', set.pictures.whole.url), files = readdirSync(folder);
    assert.deepEqual(files.toSorted(), ['SOURCE.md', 'figures.webp', 'preview.webp', 'signs.webp', 'whole.webp']);
    const source = readFileSync(new URL('SOURCE.md', folder), 'utf8'), licence = readFileSync(new URL('../public/LICENSE.txt', import.meta.url), 'utf8');
    assert.doesNotMatch(source, /\b[A-Z]:[\\/]|\/home\/|\/Users\//, set.id);
    assert.ok(licence.includes(`Kartenbilder „${set.name}“`), `LICENSE.txt names ${set.name}`);
    // Whom a licence or a library asks to be named is named on the page as well, and what a licence asks for beside it stands in the notices.
    if (source.includes('CC BY 4.0')) assert.ok(set.by.includes('Bruno Pellier, CC BY 4.0') && licence.includes('https://creativecommons.org/licenses/by/4.0/'), set.id);
    if (source.includes('gallica.bnf.fr')) assert.ok(set.by.includes('Bibliothèque nationale de France'), set.id);
  }
});

test('a picture is fitted into its place, and cut out of its sheet to the point', () => {
  assert.deepEqual(fit([10, 20, 40, 60], 10, 10), [10, 30, 40, 40]);
  assert.deepEqual(fit([10, 20, 40, 60], 10, 30), [20, 20, 20, 60]);
  assert.deepEqual([0, 1].map(down => fit([10, 20, 40, 60], 10, 10, down)), [[10, 20, 40, 40], [10, 40, 40, 40]]);
  const sheet = { url: 'x.webp', size: [440, 220], wide: 100, high: 100, gap: 5 };
  assert.deepEqual([pictureAt(sheet, 0, 0), pictureAt(sheet, 3, 1)], [[5, 5, 100, 100], [335, 115, 100, 100]]);
});

/** Every card of every set from pictures, as small as can be, small and whole, as a trump or not. */
function* faces() {
  for (const { id, pictures } of PRINTED) for (const points of [18, 28, WHOLE - .1, WHOLE, 100]) for (let card = 0; card < 32; card++) for (const trump of [false, true]) {
    yield { card, trump, pictures, isWhole: points >= WHOLE, face: faceOf(card, trump, pictures, points), what: `${id}, card ${card} at ${points}${trump ? ', trump' : ''}` };
  }
}
const isNumber = card => ![3, 4, 5, 7].includes(card & 7);

test('nothing of a card lies outside of it, and nothing of a trump under its gold border', () => {
  for (const { card, trump, isWhole, face: { ground, gold, edge, prints, letter }, what } of faces()) {
    assert.equal(prints.length, isWhole || isNumber(card) ? 1 : 2, what);
    assert.deepEqual([ground, gold > 3], ['#fbf6e8', trump], what);
    // The foot of a small card ends under the edge, which is a little wider there.
    const rim = gold + edge - 1.01;
    for (const [x, y, wide, high] of [...prints.map(({ to }) => to), letter.box]) assert.ok(Math.min(x, y) >= rim && x + wide <= 100 - rim && y + high <= 180 - rim, `${what}: ${[x, y, wide, high]}`);
    assert.ok(letter.box[1] >= gold + edge + .5, `${what}: the letter lies on the border`);
  }
});

test('the letter hides no sign: on a whole number card the first one begins below it, and on a small card they stand apart', () => {
  for (const { card, isWhole, pictures, face: { prints, letter: { box: [left, top, wide, high] } }, what } of faces()) {
    const [x, y, , tall] = prints.at(-1).to;
    if (isWhole && isNumber(card)) assert.ok(y + pictures.pips * tall >= Math.max(top + high, pictures.tab[1]), what);
    if (!isWhole) assert.ok(isNumber(card) ? y >= top + high : x >= left + wide, what);
  }
});

test('a card is drawn in whole points of the screen, from its ground to its edge, and a picture that gets very small in two steps', t => {
  const steps = [], record = (canvas, name) => new Proxy({ canvas }, { get: (known, what) => known[what] ?? ((...given) => { steps.push([name, what, ...given]); }), set: (known, what, value) => { known[what] = value; return true; } });
  globalThis.Path2D = class { roundRect(x, y, wide, high, radius) { assert.ok(Math.min(wide, high, radius) >= 0, `${[x, y, wide, high, radius]}`); } };
  globalThis.document = { createElement: () => { const canvas = { getContext: () => record(canvas, 'sketch') }; return canvas; } };
  t.after(() => { delete globalThis.Path2D; delete globalThis.document; });
  // A card of the hand on a small phone, which has two points for one of the page, and one of a trick on a common phone, which has three.
  // And one of all tricks on the narrowest phone.
  for (const [points, wide, high, sketches] of [[36.6, 73, 132, 2], [96.3, 289, 520, 0], [17.5, 18, 32, 2]]) {
    steps.length = 0;
    draw(record({ width: wide, height: high }, 'card'), faceOf(4, true, PRINTED[0].pictures, points), [100, 180]);
    const pictures = steps.filter(([name, what]) => name === 'card' && what === 'drawImage').map(step => step.slice(-4));
    assert.ok(pictures.length && pictures.flat().every(Number.isInteger), `${pictures}`);
    assert.equal(steps.filter(([name, what]) => name === 'sketch' && what === 'drawImage').length, sketches);
    assert.deepEqual([steps.find(([, what]) => what.startsWith('fill'))[1], steps.at(-1)[1]], ['fillRect', 'stroke']);
  }
});

test('the drawn cards stand in until all pictures of the chosen set are there, what did not come is asked for again, and no other set is loaded or kept', async t => {
  const Face = await componentLoader()('Face.svelte'), shown = set => render(Face, { props: { card: 4, trump: true, set } }).body, [set, other] = PRINTED;
  const asked = [], decoded = new Set(), kept = () => [...held.keys()].toSorted(), all = set => filesOf(set).toSorted();
  let lost = '';
  globalThis.Image = class {
    set src(url) { asked.push(this.url = url); setTimeout(() => (url === lost ? this.onerror() : this.onload())); }
    async decode() { decoded.add(this.url); }
  };
  t.after(() => { delete globalThis.Image; });
  assert.doesNotMatch(shown(set), /<canvas/);
  lost = set.pictures.signs.url;
  await loadSet(set);
  assert.deepEqual([asked.length, get(ready)], [3, []]);
  assert.doesNotMatch(shown(set), /<canvas/);
  lost = '';
  await Promise.all([loadSet(set), loadSet(set)]);
  assert.deepEqual([asked.length, get(ready), kept()], [4, [set.pictures], all(set)], 'only what was missing');
  assert.deepEqual([...decoded].toSorted(), all(set));
  assert.match(shown(set), /<canvas width="0" height="0"/, 'without a size until it is measured, or it reaches out of its box');
  // Another one takes its place once it is there, and then this one goes.
  const change = loadSet(other);
  assert.deepEqual(get(ready), [set.pictures]);
  await change;
  assert.deepEqual([get(ready), kept(), asked.length], [[other.pictures], all(other), 7]);
  await loadSet(other);
  assert.equal(asked.length, 7);
  // Whoever changes his mind has what he chose last.
  await Promise.all([loadSet(set), loadSet(other)]);
  assert.deepEqual([get(ready), kept()], [[other.pictures], all(other)]);
  // There and back again while it is on its way: it is ready only with its pictures.
  const stop = ready.subscribe(([pictures]) => { for (const url of pictures ? filesOf({ pictures }) : []) assert.ok(held.has(url), url); });
  await Promise.all([loadSet(set), loadSet(other), loadSet(set)]);
  assert.deepEqual([get(ready), kept()], [[set.pictures], all(set)]);
  // Where the last one does not come, nothing is kept of those before it.
  const [, , third, fourth] = PRINTED;
  lost = fourth.pictures.whole.url;
  await Promise.all([loadSet(other), loadSet(third), loadSet(fourth)]);
  // The others of the last one come after the one that is lost.
  await new Promise(done => setTimeout(done, 20));
  assert.deepEqual([get(ready), kept()], [[set.pictures], [...all(set), ...all(fourth).filter(url => url !== lost)].toSorted()]);
  stop();
  await Promise.all([loadSet(set), loadSet(SETS.at(-1))]);
  assert.deepEqual([get(ready), kept(), SETS.at(-1).pictures], [[], [], null]);
});
