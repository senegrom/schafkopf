import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'svelte/compiler';
import ts from 'typescript';
import { SETS } from '../src/cards/sets.js';
import * as words from '../src/lib/words.de.js';

const src = new URL('../src/', import.meta.url);
const types = readFileSync(new URL('lib/types.ts', src), 'utf8');
/** The codes that a type or a field of types.ts may be, without those of what this table does not play. */
const NOT_PLAYED = ['klopfe', 'klopfen', 'farbwenz', 'geier'];
function codes(name) {
  const [, union] = new RegExp(`(?:type ${name} =|\\b${name}:) ((?:'\\w+'(?: \\| )?)+)`).exec(types) ?? assert.fail(`types.ts has no ${name}`);
  return union.match(/\w+/g).filter(code => !NOT_PLAYED.includes(code));
}

const PLACES = [0, 1, 2, 3], SUITS = [0, 1, 2, 3], CLASSES = [1, 4, 5, 8, 9];
const GAMES = [...[0, 1, 3].map(suit => ({ kind: 'ruf', suit, tout: false })), ...[false, true].flatMap(tout => [{ kind: 'wenz', suit: null, tout }, ...SUITS.map(suit => ({ kind: 'solo', suit, tout }))]),
  { kind: 'sie', suit: null, tout: false }];
/** Everything the functions can say. */
const SAID = [
  ...Array.from({ length: 32 }, (_, card) => [words.cardName(card), words.cardName(card, true), words.again(card)]).flat(),
  ...PLACES.flatMap(place => [words.dealing(12, place), words.takes(place), words.SIE(place), ...CLASSES.map(level => words.wants(place, level)), ...GAMES.map(game => words.plays(place, game)),
    ...['deals', 'plays', 'partner', 'kontra', 're'].map(role => words.tag(place, role))]),
  ...codes('Word').filter(word => word !== 'game' && word !== 'haette').map(word => words.said({ word })),
  ...CLASSES.slice(1).map(level => words.said({ word: 'haette', class: level })),
  ...GAMES.flatMap(game => [words.gameName(game), words.called(game), words.said({ word: 'game', class: 1, game }), ...codes('Part').map(what => words.part({ what, count: 3 }, game))]),
  ...[...codes('reason'), 'tout'].flatMap(reason => SUITS.map(suit => words.why({ reason, suit: ['trump', 'less', 'tout'].includes(reason) ? null : suit }, 4))),
  words.STRONG.loading(.41), words.STRONG.failed(), words.STRONG.costs(53e6), ...codes('opponent').map(opponent => words.OPPONENTS[opponent]), ...CLASSES.map(words.atLeast), ...codes('pace').map(pace => words.PACES[pace]), ...[0, 1, 2, 8].map(words.TRICKS), words.STAKE('×2'), words.MENU(false), words.MENU(true), words.names([0, 3]), words.names([1, 2, 3]), words.names([0]),
];
const constants = Object.values(words).flatMap(value => (typeof value === 'function' ? [] : typeof value === 'string' ? value : Object.values(value))).filter(value => typeof value === 'string');
/** A set of cards brings its own name and its maker's, so they stand with it. */
const NAMED = 'cards/sets.js', names = SETS.flatMap(({ name, by }) => [name, by]);

test('every code has words, and none of them holds a hole', () => {
  for (const said of [...SAID, ...constants, ...names]) assert.ok(typeof said === 'string' && said.trim().length > 0 && !/undefined|NaN|\[object|\$\{/.test(said), JSON.stringify(said));
  for (const said of SAID) assert.doesNotMatch(said, /null/);
  assert.deepEqual(codes('kind'), ['ruf', 'wenz', 'solo', 'sie']);
  // A code that somebody adds has no words yet, and this list is how it is found out.
  assert.deepEqual(codes('Word'), ['weiter', 'spiele', 'auch', 'selbst', 'haette', 'game', 'tout', 'kontra', 're']);
  assert.deepEqual(codes('Part'), ['game', 'schneider', 'schwarz', 'laufende', 'tout', 'sie', 'kontra', 're']);
  assert.deepEqual(codes('reason'), ['trump', 'suit', 'sought', 'stays', 'only', 'own', 'missing', 'less']);
});

test('the sentences are those of the table', () => {
  const [gras, herz] = [{ kind: 'ruf', suit: 1, tout: false }, { kind: 'solo', suit: 2, tout: true }];
  assert.deepEqual([words.number(-1340), words.number(1128), words.number(1234567), words.number(999), words.signed(40), words.signed(0), words.signed(-20), words.times(4)],
    ['−1.340', '1.128', '1.234.567', '999', '+40', '0', '−20', '×4']);
  assert.deepEqual([words.cardName(20), words.cardName(0), words.cardName(31, true)], ['Herz-Ober', 'Eichel-Sieben', 'Schellen-Sau, Trumpf']);
  assert.deepEqual([words.plays(1, gras), words.plays(0, herz), words.plays(2, { kind: 'wenz', suit: null, tout: false }), words.plays(0, GAMES.at(-1))],
    ['Resi spielt mit der Gras-Sau', 'Du spielst ein Herz-Solo-Tout', 'Sepp spielt einen Wenz', 'Du hast einen Sie']);
  assert.deepEqual([words.called(gras), words.called(herz), words.names([1, 2, 3]), words.names([0, 3])], ['Mit der Gras-Sau', 'Herz-Solo-Tout', 'Resi, Sepp und Toni', 'Du und Toni']);
  assert.deepEqual([words.TRICKS(1), words.TRICKS(3), words.STAKE('×2')], ['1 Stich', '3 Stiche', 'Einsatz ×2']);
  assert.deepEqual([words.STRONG.costs(53012345), words.STRONG.costs(52499999)], ['stark braucht 53 MB', 'stark braucht 52 MB']);
  assert.deepEqual([words.said({ word: 'haette', class: 5 }), words.said({ word: 'haette', class: 8 })], ['Ich hätte ein Solo', 'Ich hätte einen Wenz-Tout']);
  // A Tout and a Sie are lines of their own, so the game before them is named without.
  assert.deepEqual([['game', 1], ['laufende', 3], ['tout', 1]].map(([what, count]) => words.part({ what, count }, herz)), ['Herz-Solo', '3 Laufende', 'Tout']);
  assert.deepEqual(['game', 'laufende', 'sie'].map(what => words.part({ what, count: 8 }, GAMES.at(-1))), ['Solo', '8 Laufende', 'Sie']);
  assert.deepEqual([words.amount({ value: 20, times: 1 }), words.amount({ value: 0, times: 4 })], ['20', '×4']);
});

// ---- No German anywhere else. A string or a text of the page is German if it has an umlaut or one of the page's own words that begins with a capital, or
// if it is as a whole something the page says and no code. A component writes no letters of its own at all.
const ENGLISH_TOO = ['Browser', 'Version', 'Die', 'Was', 'Schafkopf'];
const page = new Set([...SAID, ...constants]);
const CAPITALS = new Set([...page].flatMap(said => said.match(/\p{Lu}\p{L}+/gu) ?? []).filter(word => !ENGLISH_TOO.includes(word)));
const CODES = new Set([...types.matchAll(/'(\w+)'/g)].map(([, code]) => code));
const isGerman = text => /[äöüÄÖÜß]/.test(text) || (text.match(/\p{Lu}\p{L}+/gu) ?? []).some(word => CAPITALS.has(word)) || (page.has(text.trim()) && !CODES.has(text.trim()) && /\p{L}/u.test(text));

/** The strings of a script. */
function strings(source, name) {
  const found = [];
  const visit = node => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) found.push(node.text);
    if (!ts.isImportDeclaration(node)) ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(name, source, ts.ScriptTarget.ESNext, true));
  return found;
}

const SPOKEN = ['aria-label', 'aria-description', 'aria-roledescription', 'title', 'alt', 'placeholder', 'content'];
/** What of a component is German, and every letter that stands in it as text. */
function ofComponent(source) {
  const tree = parse(source, { modern: true }), found = [];
  const visit = (node, attribute = null) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'Text' && (attribute === null || SPOKEN.includes(attribute)) && /\p{L}/u.test(node.data)) found.push(node.data.trim());
    if (node.type === 'Literal' && typeof node.value === 'string' && isGerman(node.value)) found.push(node.value);
    if (node.type === 'TemplateElement' && isGerman(node.value.raw)) found.push(node.value.raw);
    if (node.type === 'ImportDeclaration') return;
    for (const [key, value] of Object.entries(node)) if (!['parent', 'comments', 'metadata'].includes(key)) for (const child of [value].flat()) visit(child, node.type === 'Attribute' ? node.name : attribute);
  };
  for (const part of [tree.fragment, tree.instance?.content, tree.module?.content]) visit(part);
  return found;
}

test('no German stands outside words.de.js', () => {
  const files = readdirSync(src, { recursive: true }).map(name => name.replaceAll('\\', '/')).filter(name => /\.(js|ts|svelte)$/.test(name) && !name.startsWith('wasm/') && !['lib/words.de.js', NAMED].includes(name));
  assert.ok(files.includes('lib/session.js') && files.includes('lib/screen.js') && files.includes('App.svelte'), files.join(' '));
  const read = name => readFileSync(new URL(name, src), 'utf8');
  const found = files.flatMap(name => (name.endsWith('.svelte') ? ofComponent(read(name)) : strings(read(name), name).filter(isGerman)).map(text => `${name}: ${text}`));
  assert.deepEqual(found, []);
  assert.deepEqual(strings(read(NAMED), NAMED).filter(isGerman).filter(text => !names.includes(text)), [], 'nor there but in the names');
  // Before the game runs its words come from there too (scripts/page-words.mjs).
  const html = readFileSync(new URL('../index.html', src), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.deepEqual(html.split(/[<>"']/).filter(isGerman), []);
});

test('that test does find German', () => {
  assert.deepEqual(strings("import a from 'Weiter'; f('weiter', 'Weiter', `Ich ${a}`, 'spielt mit', 'M3 6H21', 'gibt', 'M\u00e4rz', \"Version 2\");", 'a.js').filter(isGerman), ['Weiter', 'Ich ', 'spielt mit', 'gibt', 'M\u00e4rz']);
  assert.deepEqual(ofComponent('<script>const word = "Kontra", code = "kontra";</script><p title="{word}" class="large" aria-label="Table">1. {word} {code ? "Nein" : ""}</p><b>next</b>'), ['Table', 'Nein', 'next', 'Kontra']);
});
