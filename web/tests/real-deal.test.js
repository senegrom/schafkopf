/** The real table in the built engine: with nothing but the cards of one hand, and what everybody says and plays, it asks the network what the deal itself would
 * ask, and gets the same advice. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { adviceFrom } from '../src/lib/advise.js';
import init, { Deal, Real } from '../src/wasm/schafkopf.js';
import { card, cards } from './fixtures/cards.js';
import { chance } from './fixtures/evening.js';
import { reckonerInNode } from './fixtures/reckoner-in-node.js';

await init({ module_or_path: readFileSync(new URL('../src/wasm/schafkopf_bg.wasm', import.meta.url)) });

const RULES = { farbwenz: false, geier: false, kontra: true, partnerRe: true, klopfen: false, ruf: 20, solo: 50, extra: 10 };
const ALL = { ...RULES, farbwenz: true, geier: true, klopfen: true };
const NO = 32, YES = 33, RUF_GRAS = 35, KONTRA = 57, SIE = 59, MOVES = Array.from({ length: 60 }, (_, move) => move);

/** Plays a deal, one of two by chance alone, and enters it at the real table from one seat. `look` is shown both before every move and at the end; what is entered
 * next, null where nothing is heard of a move, for a no to Kontra or Re counts once all four have said it; and what the table was begun with. */
async function playAndEnter(number, look) {
  const random = chance(number + 1), word = () => Math.floor(random() * 2 ** 32), seat = number % 4, rules = number % 8 < 4 ? RULES : ALL;
  const deal = Deal.fresh(rules, seat, word(), word()), hand = deal.record().cards.slice(8 * seat, 8 * seat + 8), begun = [rules, seat, hand];
  const real = Real.begin(...begun), entries = [];
  while (deal.turn() >= 0) {
    const { phase } = deal.view(), place = deal.turn(), { mask } = deal.question(), open = [...mask.keys()].filter(move => mask[move]);
    const isRound = phase === 'kontra' || phase === 're', isPlain = number % 16 < 8 && ['say', 'name', 'play'].includes(phase);
    const move = isPlain ? deal.plain(random()) : open.includes(NO) && random() < .7 ? NO : open[Math.floor(random() * open.length)];
    const isHeard = !isRound || move === KONTRA || (place + seat) % 4 === 3, entry = isHeard ? { place: isRound && move === NO ? null : place, move } : null;
    await look(deal, real, entry, begun);
    deal.play(move);
    if (!entry) continue;
    assert.equal(real.play(entry), null, `${JSON.stringify(entry)} after ${JSON.stringify(entries)}`);
    entries.push(entry);
  }
  await look(deal, real, null, begun);
  assert.deepEqual(real.entries(), entries);
  deal.free(); real.free();
  return { begun, entries };
}

/** A network by chance, which says the same whenever it is asked the same: how much it is for each move, and who has which card. */
const network = { status: { state: 'ready', part: 1 }, async answer({ planes, mask }) {
  const random = chance(createHash('sha256').update(planes).update(mask).digest().readUInt32LE());
  // With some hands it hardly ever says yes, and has not learned to name a game with them.
  const ratings = Float32Array.from({ length: 59 }, random), hands = Float32Array.from({ length: 96 }, () => 4 * random());
  if (random() < .3) ratings[33] -= 8;
  return { ratings, hands };
} };
const advise = adviceFrom({ network, reckoner: reckonerInNode }), { signal } = new AbortController();
/** Its advice, or why there is none. */
const advised = seen => advise(seen, { rank: 1, signal }).catch(({ missing, message }) => ({ missing, message }));

test('at every decision of yours the real table asks what the deal itself asks, and gets the same advice of the function that the strong opponents have', async () => {
  const seen = {};
  for (let number = 0; number < 240; number++) await playAndEnter(number, async (deal, real) => {
    const { phase } = deal.view(), count = what => { seen[what] = (seen[what] ?? 0) + 1; };
    assert.deepEqual([real.view(), real.bill()], [deal.view(), deal.bill()]);
    if (deal.turn() !== 0) {
      // In a round for Kontra or Re your question stands before you as soon as it begins, and else there is nothing to ask of anybody else's cards.
      if (phase === 'kontra' || phase === 're') return;
      assert.deepEqual([real.choices(), real.ifYes(), real.beforeYes(), real.beforeLead(), real.position()], [[], null, null, null, null]);
      for (const ask of [() => real.question(), () => real.counted([0]), () => real.best([0], null)]) assert.throws(ask, deal.turn() < 0 ? /the deal is over/ : /not your turn/);
      return;
    }
    assert.deepEqual([real.question(), real.ifYes(), real.beforeYes(), real.beforeLead(), real.position(), real.choices()], [deal.question(), deal.ifYes(), deal.beforeYes(), deal.beforeLead(), deal.position(), deal.choices()]);
    for (const move of MOVES) assert.deepEqual([real.why(move), real.facts(move)], [deal.why(move), deal.facts(move)]);
    for (let game = 0; game < 23; game++) assert.deepEqual([real.strength(game), real.sorted(game)], [deal.strength(game), deal.sorted(game)]);
    const [{ apart, onlyIf, ...advice }, { apart: its, onlyIf: when, ...same }] = [await advised(real), await advised(deal)];
    assert.deepEqual([advice, Boolean(apart), Boolean(onlyIf)], [same, Boolean(its), Boolean(when)]);
    // And what the other cards cost beside it, from the third trick on and in some of the deals, as that takes its time.
    if (its && number % 20 === 0 && deal.view().won.reduce((sum, won) => sum + won, 0) > 1) { assert.deepEqual(await apart(signal), await its(signal)); count('costs'); }
    count(phase);
    count(advice.by ?? advice.missing);
  });
  for (const [what, least] of [['say', 200], ['name', 30], ['kontra', 100], ['re', 20], ['play', 500], ['ki', 800], ['counted', 20], ['passed', 5], ['costs', 10]]) assert.ok(seen[what] >= least, `${what} in ${JSON.stringify(seen)}`);
});

/** You deal and have this hand. The one on the left plays with the Gras-Sau, and you say Kontra on the first card, after which nobody says Re. */
const HAND = cards('EO HO GU SU H10 H8 G10 S9');
const by = (place, name) => ({ place, move: card(name) });
const BEGUN = [{ place: 1, move: YES }, ...[2, 3, 0].map(place => ({ place, move: NO })), { place: 1, move: RUF_GRAS }, { place: null, move: NO }, by(1, 'GO'), { place: 0, move: KONTRA }, { place: null, move: NO }];
const TRICK = [by(2, 'H7'), by(3, 'HA'), by(0, 'EO')];
/** In another one the player opposite has run away with the Gras-Sau, and the three of you had to bring her if you had her. */
const RAN = [{ place: 2, move: NO }, { place: 3, move: YES }, { place: 0, move: NO }, { place: 1, move: NO }, { place: 3, move: RUF_GRAS }, { place: null, move: NO }, by(2, 'G7'), { place: null, move: NO },
  by(3, 'G9'), by(0, 'EO'), by(1, 'GK'), by(0, 'H8')];
const ranAway = () => Real.restore(RULES, 2, cards('EO H9 H8 EA E9 E7 SA SK'), RAN);

test('what is entered is taken, or refused with a reason, and a card that was wrong is put right', () => {
  const real = Real.restore(RULES, 3, HAND, [...BEGUN, ...TRICK, by(0, 'G10')]);
  const refused = (at, place, reason, suit = null) => ({ at, place, reason, suit });
  for (const [entry, expected] of [
    [by(2, 'G8'), refused(13, 2, 'turn')], [by(1, 'HO'), refused(13, 1, 'yours')], [by(1, 'H7'), refused(13, 1, 'fallen')], [by(1, 'GA'), refused(13, 1, 'own', 1)], [by(1, 'E7'), refused(13, 1, 'suit', 1)],
    [{ place: null, move: NO }, refused(13, null, 'turn')], [{ place: 1, move: KONTRA }, refused(13, 1, 'turn')],
  ]) assert.deepEqual(real.play(entry), expected);
  // Whoever plays with her has a card of her suit, and she comes from one of the two who can have her.
  assert.deepEqual(real.open(), cards('GK G9 G8 G7').map(move => ({ place: 1, move })));
  for (const entry of [by(1, 'G8'), by(2, 'SK')]) assert.equal(real.play(entry), null);
  assert.deepEqual([real.open(), real.play(by(3, 'G9'))], [[by(3, 'GA')], refused(15, 3, 'sought', 1)]);
  assert.equal(real.play(by(3, 'GA')), null);
  // Two cards of the first trick were taken for one another; and then one of them for another one.
  assert.equal(real.exchange(9, by(2, 'HA')), null);
  assert.deepEqual(real.entries().slice(9, 11), [by(2, 'HA'), by(3, 'H7')]);
  const before = real.entries();
  assert.deepEqual([real.exchange(9, by(2, 'G7')), real.exchange(10, by(3, 'H8')), real.exchange(14, by(1, 'SK'))], [null, refused(10, 3, 'yours'), refused(14, 1, 'turn')]);
  assert.deepEqual([real.entries()[9], real.exchange(9, by(2, 'HA')), real.entries()], [by(2, 'G7'), null, before]);
  // Nobody can tell yet what the others have, but some of it is known.
  assert.deepEqual([real.record(), real.may()[0], real.may()[2].some(one => one >> 3 === 1)], [null, cards('HO GU SU H10 H8 S9'), false]);
  real.free();
  const ran = ranAway();
  assert.deepEqual([ran.play(by(1, 'GA')), ran.view().partner, [1, 2, 3].filter(place => ran.may()[place].includes(card('GA')))], [refused(12, 1, 'kept', 1), null, [2]]);
  ran.free();
});

test('a Kontra that was missed is put in when the deal is over already, and one that never was is taken out, and no card has to be entered again', () => {
  const auction = BEGUN.slice(0, 5), lead = by(1, 'GO'), nobody = { place: null, move: NO }, kontra = { place: 0, move: KONTRA }, re = { place: 1, move: KONTRA };
  const rest = ['2H7 3HA 0EO', '0G10 1G8 2GA 3G9', '2HK 3S10 0HO 1H9', '0S9 1HU 2SK 3S8', '1EU 2EA 3E9 0H8', '1SO 2G7 3EK 0SU', '1E10 2E8 3SA 0H10', '0GU 1E7 2S7 3GK'].join(' ').split(' ').map(one => by(Number(one[0]), one.slice(1)));
  const real = Real.restore(RULES, 3, HAND, [...auction, nobody, lead, nobody, ...rest]), { value } = real.bill();
  for (const [at, entry, words, times] of [
    [7, kontra, [nobody, lead, kontra, nobody], 2],
    // No, you said it before the lead; and to that somebody said Re; or nobody did; and in the end there was no Kontra either.
    [5, kontra, [kontra, nobody, lead, nobody], 2],
    [6, re, [kontra, re, lead], 4],
    [6, nobody, [kontra, nobody, lead, nobody], 2],
    [5, nobody, [nobody, lead, nobody], 1],
  ]) assert.deepEqual([real.exchange(at, entry), real.entries(), real.bill().value, real.view().stake], [null, [...auction, ...words, ...rest], times * value, times]);
  real.free();
});

test('a deal is begun anew from what the browser has kept of it, also from less of it, and at the end there is all of it to look back at', async () => {
  let ends = 0;
  for (let number = 0; number < 40; number++) {
    const steps = [], told = real => [real.view(), real.open(), real.may(), real.record()];
    let whole = null;
    const { begun, entries } = await playAndEnter(number, (deal, real) => {
      steps[real.entries().length] = told(real);
      if (deal.turn() < 0) whole = deal.record();
    });
    for (const [count, step] of steps.entries()) {
      const real = Real.restore(...begun, JSON.parse(JSON.stringify(entries.slice(0, count)))), record = real.record();
      assert.deepEqual(told(real), step);
      if (count === entries.length && real.view().game) {
        const byHand = ({ cards, moves }) => [[0, 8, 16, 24].map(from => cards.slice(from, from + 8).toSorted((a, b) => a - b)), moves];
        assert.deepEqual(byHand(record), byHand(whole));
        const again = Deal.restore(begun[0], begun[1], record.cards, record.moves);
        assert.deepEqual([again.view(), again.bill()], [real.view(), real.bill()]);
        again.free();
        ends += 1;
      }
      real.free();
    }
  }
  assert.ok(ends > 20, `${ends} ends`);
});

/** What TypeScript has to say about these lines, as if they stood in a file beside types.ts. */
function complaints(lines) {
  const file = fileURLToPath(new URL('../src/lib/real-values.ts', import.meta.url)).replaceAll('\\', '/');
  const source = ['import type { Bill, Entry, Facts, Real, Refused, SoFar, Strength, View, Why } from \'./types\';', ...lines].join('\n');
  const options = { strict: true, noEmit: true, skipLibCheck: true, types: [], target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler };
  const host = ts.createCompilerHost(options), read = host.getSourceFile;
  host.getSourceFile = (name, ...more) => name === file ? ts.createSourceFile(name, source, options.target) : read(name, ...more);
  return ts.getPreEmitDiagnostics(ts.createProgram([file], options, host)).map(found => ts.flattenDiagnosticMessageText(found.messageText, '\n'));
}

test('everything that the real table says is as types.ts describes it, and every reason comes up', async () => {
  const values = [], reasons = new Set(), keep = (type, value) => values.push(`export const value${values.length}: ${type} = ${JSON.stringify(value)};`);
  const refuse = (real, entry) => {
    const refused = real.play(entry);
    assert.deepEqual([refused.at, refused.place], [real.entries().length, entry.place]);
    if (!reasons.has(refused.reason)) keep('Refused', refused);
    reasons.add(refused.reason);
  };
  for (let number = 0; number < 48; number++) await playAndEnter(number, (_, real) => {
    keep('Entry[]', real.open());
    keep('ReturnType<Real[\'may\']>', real.may());
    keep('ReturnType<Real[\'record\']>', real.record());
    keep('SoFar | null', real.soFar());
    if (number < 4) {
      keep('View', real.view());
      keep('Bill | null', real.bill());
      for (const move of MOVES) keep('[Why | null, Facts | null]', [real.why(move), real.facts(move)]);
      keep('Strength', real.strength(0));
    }
    const open = new Set(real.open().map(entry => JSON.stringify(entry)));
    for (const place of [null, 0, 1, 2, 3]) for (const move of MOVES) if (!open.has(JSON.stringify({ place, move }))) refuse(real, { place, move });
  });
  const ran = ranAway();
  refuse(ran, by(1, 'GA'));
  ran.free();
  assert.deepEqual(complaints(values), []);
  assert.deepEqual([...reasons].toSorted(), ['fallen', 'kept', 'less', 'missing', 'never', 'only', 'own', 'shown', 'sought', 'stays', 'suit', 'theirs', 'trump', 'turn', 'yours']);
  assert.equal(complaints(['export const wrong: Refused = { at: 1, place: null, reason: \'lacks\', suit: null };']).length, 1, 'it does complain');
});

test('a Sie is laid open by whoever has it, before the first word, and paid at once', () => {
  const hand = cards('HA H10 HK EA E9 GK G7 SA'), real = Real.begin(RULES, 1, hand), sie = place => ({ place, move: SIE });
  assert.deepEqual(real.open(), [{ place: 3, move: NO }, { place: 3, move: YES }, sie(3), sie(1), sie(2)]);
  assert.equal(real.play(sie(2)), null);
  const { phase, declarer, sie: eight } = real.view();
  assert.deepEqual([phase, declarer, eight, real.bill().paid, real.open(), real.record()], ['over', 2, cards('EO GO HO SO EU GU HU SU'), [-520, -520, 1560, -520], [], null]);
  real.free();
  const own = Real.begin(RULES, 1, cards('EO GO HO SO EU GU HU SU'));
  assert.deepEqual([own.view().phase, own.bill().paid, own.open()], ['over', [1560, -520, -520, -520], []]);
  own.free();
});

test('what cannot be is an Error, and the engine plays on', () => {
  const real = Real.begin(RULES, 3, HAND), before = real.view();
  for (const attempt of [
    () => Real.begin(undefined, 3, HAND), () => Real.begin({ ...RULES, klopfen: undefined }, 3, HAND), () => Real.begin(RULES, 4, HAND), () => Real.begin(RULES, undefined, HAND), () => Real.begin(RULES, 3, HAND.slice(1)),
    () => Real.begin(RULES, 3, [...HAND.slice(1), 32]), () => Real.begin(RULES, 3, [...HAND.slice(1), HAND[1]]), () => Real.begin(RULES, 3, null), () => Real.begin(RULES, 3, [...HAND.slice(1), .5]),
    () => Real.restore(RULES, 3, HAND, null), () => Real.restore(RULES, 3, HAND, [null]), () => Real.restore(RULES, 3, HAND, [{ place: 2, move: YES }]), () => Real.restore(RULES, 3, HAND, [...BEGUN, ...BEGUN]),
    () => real.play(undefined), () => real.play({}), () => real.play({ place: 1 }), () => real.play({ place: 4, move: NO }), () => real.play({ place: 1, move: 60 }), () => real.play({ place: 1, move: -1 }), () => real.play({ place: .5, move: NO }),
    () => real.exchange(0, { place: 1, move: NO }), () => real.exchange(undefined, { place: 1, move: NO }), () => real.exchange(-1, { place: 1, move: NO }),
    () => real.question(), () => real.counted([0]), () => real.counted(undefined), () => real.why(NaN), () => real.facts(-1), () => real.sorted(23), () => real.strength(23),
  ]) assert.throws(attempt, error => error instanceof Error && !(error instanceof WebAssembly.RuntimeError), String(attempt));
  assert.deepEqual([real.view(), real.entries()], [before, []]);
  assert.equal(real.play({ place: 1, move: YES }), null);
  real.free();
});

test('no entry keeps anybody waiting, also with 24 cards unknown', async () => {
  const times = [];
  for (let number = 0; number < 160; number++) await playAndEnter(number, (_, real, entry, begun) => {
    if (!entry) return;
    const once = () => {
      const start = performance.now(), again = Real.restore(...begun, real.entries()), middle = performance.now();
      again.play(entry);
      void [again.view(), again.open(), again.may()];
      const end = performance.now();
      again.free();
      return [middle - start, end - middle];
    };
    // Another program may take the processor away for a moment, but not three times in a row.
    const tries = [once(), once(), once()];
    times.push([0, 1].map(which => Math.min(...tries.map(time => time[which]))));
  });
  const [anew, entered] = [0, 1].map(which => times.map(time => time[which])), most = Math.max(...entered), mean = entered.reduce((sum, time) => sum + time, 0) / entered.length;
  console.log(`${times.length} entries, each with all that can come next: ${mean.toFixed(2)} ms on average, ${most.toFixed(2)} ms at most; begun anew ${Math.max(...anew).toFixed(2)} ms at most`);
  assert.ok(most < 50 && Math.max(...anew) < 50);
});
