/** Whether a tip is good Schafkopf, measured before it is shown, in two ways. Everybody plays as the opponents of the page do: one of its networks, with the
 * engine at its side. What is worse is told by two errors. Among so many kinds a few look worse by chance, and others better than they are: so whatever looks
 * worse in a position, if only by one error, and whatever is not clearly better in play is measured once more on four times as many other deals, and these
 * alone decide.
 *
 * **In positions.** In each position of help-positions.mjs the tip is held against the rule that the position is about. Where it differs, both moves are
 * played out on imagined deals, the same for both. A kind of positions passes if the tips are no worse there than the rule. An imagined deal has the cards
 * that you see where they are. The others are shuffled until everybody could have played as he did, and until the network would have said in the place of
 * each of the others what he has said. Where that is too rare a position says nothing.
 *
 * **In play.** The same rules, as src/lib/customs.js has them, are held against every move of whole deals that the network plays against itself. Where it
 * goes another way, the deal is played once more from there, by the rule. Here no other cards have to be imagined: everybody has played as he always does,
 * so that the cards lie as often in any way as he could have thought. Up to the fourth trick the network decides alone; from the fifth on the engine counts.
 * Of some answers no rule says anything, and they are held against the other one: a Re and a late Tout. And now and then somebody says yes where the network
 * would not, as whoever asks for a tip may have done: then the game that the tip names is held against the one with the most trumps.
 *
 *     node scripts/measure-help.mjs [--network large] [--deals 512] [--played 20000] [--processes 4] [--native]
 *     node scripts/measure-help.mjs --enter some/help-measured.json others/help-measured.json
 *
 * Each way takes an hour or two on a machine of GitHub's (.github/workflows/measure.yml: gh workflow run measure --ref the-branch), and as long with the
 * large network for a fraction of the deals. `--native` takes the processor's own runtime, which is several times as fast (npm install --no-save
 * onnxruntime-node). With 0 deals the positions are only asked for their tips, and with 0 played nothing is. It is written to
 * test-results/help-measured.json and, to be read, to help-measured.md. The engine has to be built (npm run wasm). `--enter` then puts together what the
 * page needs of such results, of both ways and of all its networks, in src/lib/measurements.js, by which it holds tips back (src/lib/measured.js). */
import { fork } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { FILES } from '../network/files.js';
import { customsIn, NAMED_ANYHOW } from '../src/lib/customs.js';
import { unpack } from '../src/lib/network-pack.js';
import { strong as strongBy } from '../src/lib/players.js';
import { RULES } from '../src/lib/settings.js';
import init, { Deal } from '../src/wasm/schafkopf.js';
import { cards } from '../tests/fixtures/cards.js';
import { networkInNode } from '../tests/fixtures/network-in-node.js';
import { CUSTOMS, POSITIONS } from './help-positions.mjs';

const self = fileURLToPath(import.meta.url), results = fileURLToPath(new URL('../test-results/', import.meta.url)), entered = fileURLToPath(new URL('../src/lib/measurements.js', import.meta.url));

// The engine's moves: 0 to 31 a card, and then these. Of the games those with a called Sau come first, and from TOUT on each is a Tout.
const PASS = 32, PLAY = 33, NAME = 34, ALONE = NAME + 3, TOUT = NAME + 13, KONTRA = 57;
/** Words and games as help-positions.mjs writes them. */
const WORDS = { weiter: PASS, nein: PASS, spiele: PLAY, kontra: KONTRA, E: NAME, G: NAME + 1, S: NAME + 2, Wenz: NAME + 3, 'Wenz-Tout': NAME + 13 };
for (const [at, suit] of [...'EGHS'].entries()) Object.assign(WORDS, { [`${suit}-Solo`]: NAME + 9 + at, [`${suit}-Solo-Tout`]: NAME + 19 + at });
const moveOf = name => WORDS[name] ?? cards(name)[0];
const openOf = deal => [...deal.question().mask].flatMap((can, move) => (can ? [move] : []));
/** So many deals make a lot, each with a chance of its own, and so many are tried for a lot of imagined ones. Those that are played begin at `FIRST`, where no
 * training has been. */
const LOT = 64, TRIES = 200 * LOT, FIRST = 5 * 10 ** 12;
/** What no position is about, in a sentence each. */
const BESIDE = {
  'says Re': 'No, where a Re is open, against a Re.', 'says no to Re': 'A Re against a no.', 'says Tout': 'No, where a late Tout is open, against a Tout.', 'says no to Tout': 'A late Tout against a no.',
  [NAMED_ANYHOW]: 'What the tip names where the network would have passed, against a Rufspiel, or else the game with the most trumps.',
};
/** One in so many of those who pass is made to say yes. */
const ANYHOW = 4;
/** Which network it is about, as network/files.js calls them, and on which runtime. */
const given = process.argv.slice(2), option = (name, other) => (given.includes(name) ? given[given.indexOf(name) + 1] : other), NETWORK = option('--network', 'network'), IS_NATIVE = given.includes('--native');

/** Numbers by chance from 0 to 1, the same for the same beginning. */
export function chanceFrom(seed) {
  let state = seed >>> 0;
  return () => {
    state = state + 0x6d2b79f5 >>> 0;
    let mixed = Math.imul(state ^ state >>> 15, state | 1);
    mixed ^= mixed + Math.imul(mixed ^ mixed >>> 7, mixed | 61);
    return ((mixed ^ mixed >>> 14) >>> 0) / 2 ** 32;
  };
}

/** The cards that are seen, by seat: yours, and what the others have played. Whoever takes a trick leads to the next. */
function seen({ seat, hand, game, played = '' }) {
  const all = cards(played), by = [[], [], [], []], any = Deal.fresh(RULES, 0, 1, 1), trumps = game ? any.sorted(moveOf(game) - NAME).trumps : [];
  any.free();
  const height = (card, led) => (trumps.includes(card) ? 40 - trumps.indexOf(card) : card >> 3 === led >> 3 ? card & 7 : -1);
  for (let at = 0, leads = 0; at < all.length; at += 4) {
    const trick = all.slice(at, at + 4), heights = trick.map(card => height(card, trick[0]));
    trick.forEach((card, step) => by[(leads + step) % 4].push(card));
    leads = (leads + heights.indexOf(Math.max(...heights))) % 4;
  }
  by[seat - 1] = cards(hand);
  return by;
}

/** The four hands, each with the cards that are seen of it, and the others as they come. */
function dealt(by, random) {
  const rest = Array.from({ length: 32 }, (_, card) => card).filter(card => !by.some(own => own.includes(card)));
  for (let at = rest.length - 1; at > 0; at--) {
    const other = Math.floor(random() * (at + 1));
    [rest[at], rest[other]] = [rest[other], rest[at]];
  }
  return by.flatMap(own => [...own, ...rest.splice(0, 8 - own.length)]);
}

/** The moves up to the question of a position. Throws if with these cards somebody could not have said or played what he did. */
function movesTo({ seat, plays = seat, game, asks, said = '', kontra, played = '' }, all) {
  const deal = Deal.restore(RULES, seat - 1, all, []), moves = [], words = said.split(' ').filter(Boolean), left = cards(played);
  try {
    for (;;) {
      const { phase } = deal.view(), who = (deal.turn() + seat - 1) % 4 + 1;
      let move = PASS;
      if (phase === asks && who === seat && !words.length) return moves;
      if (phase === 'say') move = words.length ? moveOf(words.shift()) : who === plays ? PLAY : PASS;
      if (phase === 'name') move = moveOf(game);
      if (phase === 'kontra' && who === kontra) move = KONTRA;
      if (phase === 'play') {
        if (!left.length) return moves;
        move = left.shift();
      }
      deal.play(move);
      moves.push(move);
    }
  } finally {
    deal.free();
  }
}

/** A position as the engine has it: the cards that are seen, the moves so far, what is open to you and which of it is right, and which of the others' words
 * there was a choice about: those of whoever plays first, as they rule out the most hands. */
export function prepared(position) {
  const by = seen(position), random = chanceFrom(1);
  for (let tries = 0; tries < 200000; tries++) {
    const all = dealt(by, random);
    let moves;
    try { moves = movesTo(position, all); } catch { continue; }
    const deal = Deal.restore(RULES, position.seat - 1, all, []), said = [];
    for (const [at, move] of moves.entries()) {
      if (deal.turn() !== 0 && deal.view().phase !== 'play' && openOf(deal).length > 1) said.push({ at, seat: (deal.turn() + position.seat - 1) % 4 + 1 });
      deal.play(move);
    }
    const open = openOf(deal), { trumps } = deal.view(), isMine = deal.turn() === 0;
    deal.free();
    if (!isMine) throw new Error(`${position.name}: it is not your turn`);
    const isRight = { trump: move => trumps.includes(move), plain: move => !trumps.includes(move) }[position.right], named = isRight ? [] : position.right.split(' ').map(moveOf);
    const right = isRight ? open.filter(isRight) : named, first = position.plays ?? said.find(({ at }) => moves[at] === PLAY)?.seat;
    if (named.some(move => !open.includes(move))) throw new Error(`${position.name}: not all that is right is open`);
    return { position, by, moves, open, right, words: said.toSorted((a, b) => Number(b.seat === first) - Number(a.seat === first)).map(({ at }) => at), all };
  }
  throw new Error(`${position.name}: no cards fit`);
}

/** Deals that fit what you know in a position, one after another, out of so many in which everybody could have played as he did. */
export async function* imagined({ position, by, moves, words }, strong, random, tries = TRIES) {
  /** Whether his move there, or all moves if there is no such number, could have been made with these cards, and he would have made it. */
  const fits = async (all, at = moves.length) => {
    let deal;
    try { deal = Deal.restore(RULES, position.seat - 1, all, moves.slice(0, at)); } catch { return false; }
    try { return at === moves.length || await strong(deal) === moves[at]; } finally { deal.free(); }
  };
  while (tries > 0) {
    const all = dealt(by, random);
    if (!await fits(all)) continue;
    tries--;
    let isLikely = true;
    for (const at of words) isLikely &&= await fits(all, at);
    if (isLikely) yield all;
  }
}

/** What you are paid if you make this move and everybody then plays as the strong opponent. */
export async function playedOut({ position, moves }, all, move, strong) {
  const deal = Deal.restore(RULES, position.seat - 1, all, [...moves, move]);
  try {
    while (deal.turn() >= 0) {
      const open = openOf(deal);
      deal.play(open.length > 1 ? await strong(deal) : open[0]);
    }
    return deal.bill()?.paid[0] ?? 0;
  } finally {
    deal.free();
  }
}

/** How much the network is for each open move, all together 1; and which of some moves it is for the most. */
const shareOf = (ratings, open) => {
  const most = Math.max(...open.map(move => ratings[move])), sum = open.reduce((sum, move) => sum + Math.exp(ratings[move] - most), 0);
  return move => Math.exp(ratings[move] - most) / sum;
};
const favourite = (ratings, moves) => moves.reduce((one, other) => (ratings[other] > ratings[one] ? other : one));

/** What the tip is in a position, and `book`, what the network would do of all that is right by the rule; each with its share. `isAside`: the rule is not about
 * that tip, as one that says with which card one seeks has nothing to say of whoever does not seek. */
export async function answered({ position, moves, open, right, all }, decided) {
  const deal = Deal.restore(RULES, position.seat - 1, all, moves), rule = customsIn(deal.view(), deal.question()).find(({ kind }) => kind === position.kind);
  const { move: tip, ratings } = await decided(deal), share = shareOf(ratings, open);
  deal.free();
  const book = right.includes(tip) ? tip : favourite(ratings, right);
  return { tip, book, isAside: rule !== undefined && !rule.among.includes(tip), alone: favourite(ratings, open), shares: { tip: share(tip), book: share(book) } };
}

/** Somebody says yes with these moves behind him, and the others what they say to that. If he comes to name a game: the tip then, held against a Rufspiel, or
 * where he can play none against the game with the most trumps, and of as many the one with the higher ones. */
async function namedAnyhow(all, { seat, moves }, decided, isTold) {
  const strong = async deal => (await decided(deal)).move, deal = Deal.restore(RULES, seat, all, [...moves, PLAY]);
  try {
    while (deal.view().phase === 'say') {
      const open = openOf(deal);
      deal.play(open.length > 1 ? await strong(deal) : open[0]);
    }
    const open = openOf(deal), games = open.filter(move => move < TOUT), rufe = games.filter(move => move < ALONE);
    if (deal.turn() !== 0 || !games.length) return [];
    const { move, ratings } = await decided(deal), height = game => { const { trumps, ober, unter } = deal.strength(game - NAME); return 100 * trumps + 10 * ober + unter; };
    const most = Math.max(...games.map(height)), book = favourite(ratings, rufe.length ? rufe : games.filter(game => height(game) === most)), position = { position: { seat: seat + 1 }, moves: deal.record().moves };
    const better = move === book ? null : await playedOut(position, all, move, strong) - await playedOut(position, all, book, strong);
    return [{ kind: NAMED_ANYHOW, trick: 0, share: shareOf(ratings, open)(move), better, example: isTold && better !== null ? told(deal.view(), move, book) : undefined }];
  } finally {
    deal.free();
  }
}

/** One deal that the network plays at all four seats: for each time that a rule had something to say, its `kind`, the `trick`, 0 before the first, how sure the
 * network was of its move, and by how much that was better than the rule; null where it was by the rule. `only` names the kinds that are asked about, or all
 * are, and then there is also an `example` of each. */
export async function heldToRules(seed, decided, only = null) {
  const deal = Deal.fresh(RULES, 0, Math.floor(seed / 2 ** 32), seed % 2 ** 32), { cards: all } = deal.record(), found = [], strong = async deal => (await decided(deal)).move, anyhow = [];
  while (deal.turn() >= 0) {
    const open = openOf(deal), seat = deal.turn(), { moves } = deal.record();
    if (open.length < 2) { deal.play(open[0]); continue; }
    const own = Deal.restore(RULES, seat, all, moves), view = own.view(), rules = customsIn(view, own.question()), { move, ratings } = await decided(deal), share = shareOf(ratings, open)(move);
    own.free();
    for (const { kind, right, among } of rules) {
      if (!among.includes(move) || only && !only.includes(kind)) continue;
      const book = right.includes(move) ? null : favourite(ratings, right), trick = view.phase === 'play' ? 1 + view.won.reduce((sum, tricks) => sum + tricks) : 0;
      found.push({ kind, trick, share, seat, moves, book, example: only && book !== null ? told(view, move, book) : undefined });
    }
    if (move === PASS && open.includes(PLAY) && (seed + seat) % ANYHOW === 0) anyhow.push({ seat, moves });
    deal.play(move);
  }
  const paid = deal.bill()?.paid ?? [0, 0, 0, 0], rows = [];
  deal.free();
  for (const passed of !only || only.includes(NAMED_ANYHOW) ? anyhow : []) rows.push(...await namedAnyhow(all, passed, decided, only !== null));
  for (const { seat, moves, book, ...row } of found) {
    rows.push({ ...row, better: book === null ? null : paid[seat] - await playedOut({ position: { seat: seat + 1 }, moves }, all, book, strong) });
  }
  return rows;
}
const told = (view, move, book) => `${seenBy(view)}: ${named(move)}, by the rule ${named(book)}`;
/** What somebody sees, in a line: what he is in which game, his hand, and the trick. */
function seenBy({ game, declarer, partner, hand, trick }) {
  const is = game && (declarer === 0 ? 'plays' : partner === 0 ? 'partner of' : 'against'), lies = trick ? [0, 1, 2, 3].map(step => trick.cards[(trick.led + step) % 4]).filter(card => card !== null) : [];
  return [game && `${is} ${game.kind === 'ruf' ? 'EGHS'[game.suit] : game.kind === 'solo' ? `${'EGHS'[game.suit]}-Solo` : 'Wenz'}`, hand.map(named).join(' '), lies.map(named).join(' ')].filter(Boolean).join('; ');
}

export function summary(numbers) {
  const mean = numbers.reduce((sum, number) => sum + number, 0) / numbers.length, square = numbers.reduce((sum, number) => sum + (number - mean) ** 2, 0);
  return { mean, error: Math.sqrt(square / (numbers.length - 1) / numbers.length) };
}
/** One position after its deals: what the tip and the move by the rule bring, and by how much the tip is better. `rows` are [tip, book], a deal each. */
export const compared = rows => ({
  deals: rows.length, ...Object.fromEntries(['tip', 'book'].map((what, at) => [what, { ...summary(rows.map(row => row[at])), won: rows.filter(row => row[at] > 0).length / rows.length }])),
  better: summary(rows.map(([tip, book]) => tip - book)),
});
/** The same for all positions of a kind together, each counted alike. */
export const together = all => ({ mean: all.reduce((sum, { mean }) => sum + mean, 0) / all.length, error: Math.sqrt(all.reduce((sum, { error }) => sum + error ** 2, 0)) / all.length });
/** The mean of numbers that lie in groups, a deal each: those of one deal hang together, so the error goes by the deals. */
export function grouped(groups) {
  const count = groups.reduce((sum, group) => sum + group.length, 0), mean = groups.flat().reduce((sum, number) => sum + number, 0) / count;
  return { mean, error: Math.sqrt(groups.reduce((sum, group) => sum + group.reduce((sum, number) => sum + number - mean, 0) ** 2, 0)) / count };
}
/** By two errors, or by so many. */
export const isWorse = ({ mean, error }, errors = 2) => mean < -errors * error;
const isBetter = ({ mean, error }) => isWorse({ mean: -mean, error });

// ---- The work, in this process or in several.

/** The page's network on the processor's own runtime. */
async function nativeNetwork() {
  const { InferenceSession, Tensor } = await import('onnxruntime-node'), { url, planes: known } = FILES[NETWORK], packed = readFileSync(new URL(`../${url}`, import.meta.url));
  const session = await InferenceSession.create(unpack(new Uint8Array(packed)), { intraOpNumThreads: 1, interOpNumThreads: 1 });
  return { async ratings({ planes, mask }) {
    // The engine draws more planes than this network has learned from, always at the end.
    const { moves } = await session.run({ planes: new Tensor('uint8', planes.subarray(0, known * 32), [1, known, 32]), legal: new Tensor('uint8', mask, [1, mask.length]) });
    return moves.data;
  } };
}
/** Both runtimes have to say the same, but for the last digits. */
async function assertSame() {
  const [one, other] = [await nativeNetwork(), await networkInNode(NETWORK)];
  for (const position of POSITIONS) {
    const { all, moves, open } = prepared(position), deal = Deal.restore(RULES, position.seat - 1, all, moves), [here, there] = [await one.ratings(deal.question()), await other.ratings(deal.question())];
    deal.free();
    const apart = Math.max(...open.map(move => Math.abs(here[move] - there[move])));
    if (!(apart < 1e-3)) throw new Error(`${position.name}: the two runtimes are ${apart} apart`);
  }
}

let decided;
/** The strong opponent as the page has him: his move, and what the network says of all moves where he is asked. The engine is there already. */
async function sitDown() {
  const network = await (IS_NATIVE ? nativeNetwork() : networkInNode(NETWORK)), { signal } = new AbortController();
  return async deal => {
    // Before it calls a Sau with a thin hand he asks the network once more, for the game.
    let ratings = null;
    const player = strongBy({ ratings: async question => {
      const numbers = await network.ratings(question);
      ratings ??= numbers;
      return numbers;
    } });
    return { move: await player(deal, signal), ratings };
  };
}
/** One lot: of imagined deals for a position, with both moves played out on each; or of whole deals that are played. */
async function work({ at, lot, tip, book, only }) {
  decided ??= await sitDown();
  const strong = async deal => (await decided(deal)).move, rows = [];
  if (at === undefined) {
    while (rows.length < LOT) rows.push(await heldToRules(FIRST + lot * LOT + rows.length, decided, only));
    return rows;
  }
  const position = prepared(POSITIONS[at]);
  for await (const all of imagined(position, strong, chanceFrom(10000 * at + lot))) {
    rows.push([await playedOut(position, all, tip, strong), await playedOut(position, all, book, strong)]);
    if (rows.length === LOT) return rows;
  }
  return rows;
}

/** Does the jobs in so many processes, and gives back what came out, in their order. */
async function allDone(jobs, processes) {
  const done = [], next = jobs.entries();
  if (processes < 2) {
    for (const [at, job] of next) done[at] = await work(job);
    return done;
  }
  await Promise.all(Array.from({ length: Math.min(processes, jobs.length) }, () => new Promise((resolve, reject) => {
    const child = fork(self, ['--works', '--network', NETWORK, ...(IS_NATIVE ? ['--native'] : [])]);
    let at;
    const more = () => {
      const { value, done: isEnd } = next.next();
      if (isEnd) { child.disconnect(); resolve(); return; }
      let job;
      [at, job] = value;
      child.send(job);
    };
    child.on('message', rows => { done[at] = rows; more(); });
    // One that is no longer needed has been counted already.
    child.on('exit', code => reject(new Error(`a process ended too soon, with ${code}`)));
    more();
  })));
  return done;
}

/** The rule in the positions of each kind: how many tips go by it, what the others are better by, and whether the kind passes; and each position by itself. */
async function inPositions(deals, processes, say) {
  const positions = [];
  for (const [at, position] of POSITIONS.entries()) {
    const answer = await answered(prepared(position), decided);
    positions.push({ ...position, at, ...answer, isSame: answer.tip === answer.book, looks: [] });
    say(`${position.name}: ${named(answer.tip)} ${percent(answer.shares.tip)}${answer.tip === answer.book ? ', by the rule' : `${answer.isAside ? ', about which the rule says nothing' : ''}, by the rule ${named(answer.book)} ${percent(answer.shares.book)}`}`);
  }
  /** Plays the tips of these kinds that differ out on so many deals which none of them has seen. */
  const look = async (kinds, count) => {
    const which = positions.filter(({ kind, isSame, isAside }) => !isSame && !isAside && kinds.includes(kind)), lots = Math.ceil(count / LOT);
    const rows = await allDone(which.flatMap(({ at, tip, book, looks }) => Array.from({ length: lots }, (_, lot) => ({ at, lot: lot + 1000 * looks.length, tip, book }))), processes);
    for (const [index, { looks, name, tip, book }] of which.entries()) {
      const own = rows.slice(index * lots, (index + 1) * lots).flat(), isRare = own.length < LOT;
      looks.push(isRare ? { deals: own.length, better: null } : compared(own));
      say(`${name}: ${isRare ? 'too rare' : `${named(tip)} better than ${named(book)} by ${points(looks.at(-1).better)}`}, ${own.length} deals`);
    }
  };
  const all = [...new Set(positions.map(({ kind }) => kind))], told = () => all.map(kind => {
    const own = positions.filter(position => position.kind === kind && !position.isAside), others = own.filter(({ isSame }) => !isSame), last = others.map(({ looks }) => looks.at(-1)?.better).filter(Boolean);
    const better = last.length ? together(last) : null, isKnown = !others.length || last.length > 0, looksWorse = errors => [better, ...last].some(one => one && isWorse(one, errors));
    return { kind, rule: positions.find(position => position.kind === kind).rule, count: own.length, same: own.length - others.length, better, passes: isKnown ? !looksWorse(2) : null, isDoubtful: looksWorse(1) };
  });
  if (deals) await look(all, deals);
  const doubtful = told().filter(({ isDoubtful }) => isDoubtful).map(({ kind }) => kind);
  say(`once more: ${doubtful.join(', ') || 'none'}`);
  await look(doubtful, 4 * deals);
  return { kinds: told(), positions: positions.map(({ at: _, ...position }) => position) };
}

/** The rules in whole deals: how often each kind came up and the network went by it, and what its other moves are better by, `alone` and as the engine is
 * `counting`. */
async function inPlay(played, processes, say) {
  const look = async (from, count, only) => (await allDone(Array.from({ length: Math.ceil(count / LOT) }, (_, lot) => ({ lot: from + lot, only })), processes)).flat();
  const others = (deals, is) => {
    const groups = deals.map(rows => rows.filter(row => row.better !== null && is(row)).map(({ better }) => better)).filter(({ length }) => length), count = groups.flat().length;
    return { count, better: count > 1 ? grouped(groups) : null };
  };
  const isAlone = ({ trick }) => trick < 5, told = (deals, kind) => {
    const came = deals.flat().filter(row => row.kind === kind), [alone, counting] = [true, false].map(is => others(deals, row => row.kind === kind && isAlone(row) === is));
    const looksWorse = errors => [alone, counting].some(({ better }) => better && isWorse(better, errors));
    return { deals: deals.length, count: came.length, same: came.filter(({ better }) => better === null).length, alone, counting, passes: !looksWorse(2), isDoubtful: looksWorse(1) || !(alone.better && isBetter(alone.better)) };
  };
  const first = await look(0, played), all = [...new Set(first.flat().map(({ kind }) => kind))], kinds = new Map(all.map(kind => [kind, told(first, kind)]));
  const doubtful = all.filter(kind => kinds.get(kind).isDoubtful);
  say(`${first.length} deals are played, and once more: ${doubtful.join(', ') || 'none'}`);
  const second = doubtful.length ? await look(first.length / LOT, 4 * played, doubtful) : [];
  for (const kind of doubtful) {
    const examples = second.flat().filter(row => row.kind === kind && row.better && isAlone(row)).slice(0, 12).map(({ example, share, better }) => ({ example, share, better }));
    kinds.set(kind, { ...told(second, kind), before: kinds.get(kind), examples });
  }
  // Is the network better the surer it is?
  const bySureness = [[0, .5], [.5, .8], [.8, .95], [.95, 1]].map(([from, to]) => ({ from, to, ...others(first, row => isAlone(row) && row.share > from && row.share <= to) })).filter(({ better }) => better);
  return { kinds, bySureness };
}

const named = move => (move < PASS ? 'EGHS'[move >> 3] + ['7', '8', '9', 'U', 'O', 'K', '10', 'A'][move & 7] : move === PASS ? 'Weiter/Nein' : move === PLAY ? 'Ich spiele' : move === KONTRA ? 'Kontra' : Object.keys(WORDS).find(name => WORDS[name] === move));
const signed = (number, digits = 1) => `${number < 0 ? '-' : '+'}${Math.abs(number).toFixed(digits)}`, percent = part => `${Math.round(100 * part)} %`;
const points = ({ mean, error }) => `${signed(mean)} ± ${error.toFixed(1)}`, verdict = passes => (passes === null ? '' : passes ? 'passes' : '**worse**');
const table = (head, rows) => ['', `| ${head.join(' | ')} |`, `|${head.map((_, at) => (at ? '---:|' : '---|')).join('')}`, ...rows.map(row => `| ${row.join(' | ')} |`)];

/** To be read. The numbers say by how many points a deal the tips are better that are not by the rule, a Rufspiel being 20. */
function written({ network, deals, played, kinds, positions, bySureness }) {
  const lines = ['# Tips against the rules', '', `Network: ${network}. How much better the tips are than the rule where they are not by it, in points a deal, of which a Rufspiel pays 20.`];
  lines.push('', `## In positions, ${deals} imagined deals each`, ...table(['Kind', 'By the rule', 'The others are better by', ''], kinds.filter(({ kind }) => !BESIDE[kind]).map(({ kind, rule, count, same, better, passes }) => [`**${kind}**: ${rule}`, `${same} of ${count}`, better ? points(better) : '', verdict(passes)])));
  const differ = positions.filter(({ looks }) => looks.length);
  if (differ.length) lines.push(...table(['Position', 'Tip', 'By the rule', 'Tip pays', 'Rule pays', 'Better by', ''], differ.map(({ name, seat, hand, plays, game, said, played, tip, book, shares, looks }) => {
    const { tip: paid, book: other, better, deals } = looks.at(-1), before = [plays ? `seat ${plays} plays ${game}` : said, played].filter(Boolean).join(', ');
    if (!better) return [`${name}. Seat ${seat}: ${hand}${before ? `; ${before}` : ''}`, `${named(tip)} ${percent(shares.tip)}`, `${named(book)} ${percent(shares.book)}`, '', '', '', `too rare, ${deals} deals`];
    return [`${name}. Seat ${seat}: ${hand}${before ? `; ${before}` : ''}`, `${named(tip)} ${percent(shares.tip)}`, `${named(book)} ${percent(shares.book)}`, `${points(paid)}, won ${percent(paid.won)}`, `${points(other)}, won ${percent(other.won)}`, points(better),
      `${isWorse(better) ? '**worse**' : ''}${looks.length > 1 ? ` ${deals} deals; before ${looks[0].better ? points(looks[0].better) : 'too rare'}` : ''}`];
  })));
  if (!played) return `${lines.join('\n')}\n`;
  const part = ({ count, better }) => (better ? `${points(better)} (${count})` : '');
  lines.push('', `## In play, ${played} deals`, ...table(['Kind', 'By the rule', 'Better in tricks 1 to 4 and in words', 'Better from the fifth on', ''], kinds.filter(({ play }) => play).map(({ kind, play: { count, same, alone, counting, passes, before, deals } }) => [
    kind, count ? `${percent(same / count)} of ${count}` : 'never', part(alone), part(counting), `${verdict(passes)}${before ? ` ${deals} deals; before ${[before.alone, before.counting].map(({ better }) => (better ? points(better) : 'none')).join(' and ')}` : ''}`])));
  lines.push(...table(['How sure the network was of a move that is not by the rule, up to the fourth trick', 'Moves', 'Better by'], bySureness.map(({ from, to, count, better }) => [`${percent(from)} to ${percent(to)}`, count, points(better)])));
  for (const { kind, play } of kinds) if (play?.examples && !play.passes) lines.push('', `${kind}, as it came up where it made a difference:`, '', ...play.examples.map(({ example, share, better }) => `- ${example} (${percent(share)} sure, better by ${better})`));
  return `${lines.join('\n')}\n`;
}

async function main() {
  const [deals, played, processes] = [option('--deals', 512), option('--played', 20000), option('--processes', availableParallelism())].map(Number);
  const begun = performance.now(), say = text => console.log(`${((performance.now() - begun) / 1000).toFixed(0)} s: ${text}`);
  if (IS_NATIVE) await assertSame();
  decided = await sitDown();
  const { kinds, positions } = await inPositions(deals, processes, say), play = played ? await inPlay(played, processes, say) : { kinds: new Map(), bySureness: [] };
  const every = [...kinds, ...Object.entries(BESIDE).map(([kind, rule]) => ({ kind, rule, count: 0, same: 0, better: null, passes: null }))].map(kind => ({ ...kind, play: play.kinds.get(kind.kind) ?? null }));
  const all = { network: `${NETWORK === 'large' ? 'large' : 'small'}, ${FILES[NETWORK].sha256.slice(0, 12)}`, deals, played, kinds: every, bySureness: play.bySureness, positions }, text = written(all);
  await mkdir(results, { recursive: true });
  await writeFile(`${results}help-measured.json`, `${JSON.stringify(all, null, 2)}\n`);
  await writeFile(`${results}help-measured.md`, text);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, text);
  say('done');
  console.log(text);
}

/** What the page needs of these results: by the beginning of a network's checksum and by kind, in whole deals [mean, error, moves], null where it hardly ever
 * came up, and [mean, error] of each position in which the network went another way. Of a network that is measured in two parts both are put together. */
export function forThePage(results) {
  const all = {}, short = ({ mean, error }) => [mean, error].map(number => Number(number.toFixed(2)));
  for (const { network, played, deals, kinds, positions } of results) {
    const own = all[network.split(', ')[1]] ??= Object.fromEntries([...CUSTOMS, ...Object.keys(BESIDE)].map(kind => [kind, { play: null, positions: [] }]));
    for (const { kind, play } of played ? kinds : []) if (own[kind] && play?.alone.better) own[kind].play = [...short(play.alone.better), play.alone.count];
    for (const { kind, isAside, looks } of deals ? positions : []) if (own[kind] && !isAside && looks.at(-1)?.better) own[kind].positions.push(short(looks.at(-1).better));
  }
  return all;
}
/** The module of the page that holds this. */
export function asModule(all) {
  const listed = numbers => JSON.stringify(numbers).replaceAll(',', ', ');
  const lines = Object.entries(all).flatMap(([network, kinds]) => [`  '${network}': {`, ...Object.entries(kinds).map(([kind, { play, positions }]) => `    '${kind}': { play: ${listed(play)}, positions: ${listed(positions)} },`), '  },']);
  return `/** What was measured of the tips of the page's networks, put together by scripts/measure-help.mjs, which says how: by the beginning of a network's checksum
 * and by custom (customs.js), how many points a deal its own moves were better where they broke it; a Rufspiel is 20. \`play\` is [mean, error, moves] in whole
 * deals, null where it hardly ever came up, and \`positions\` [mean, error] of each made-up position in which it moved otherwise. What follows from it stands
 * in measured.js.
 * @type {Record<string, Record<string, { play: number[] | null, positions: number[][] }>>} */
export const MEASURED = {
${lines.join('\n')}
};
`;
}

if (process.argv[1] === self) {
  if (given[0] === '--enter') {
    await writeFile(entered, asModule(forThePage(given.slice(1).map(file => JSON.parse(readFileSync(file, 'utf8'))))));
    process.exit(0);
  }
  await init({ module_or_path: readFileSync(new URL('../src/wasm/schafkopf_bg.wasm', import.meta.url)) });
  // The runtime of the network would keep the process open.
  if (process.argv.includes('--works')) process.on('message', async job => { process.send(await work(job)); }).on('disconnect', () => process.exit(0));
  else { await main(); process.exit(0); }
}
