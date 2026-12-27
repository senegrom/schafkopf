/** Whether a tip is good Schafkopf, measured before it is shown. In each position of help-positions.mjs the tip is held against the rule that the position is
 * about. Where it differs, both moves are played out on imagined deals, the same for both, by the page's own network at all four seats, with the engine at
 * its side as in the game. A kind of positions passes if the tips are no worse there than the rule, by two errors. What looks worse is played once more on
 * four times as many other deals, which alone decide, since among so many positions a few look worse by chance.
 *
 * An imagined deal has the cards that you see where they are. The others are shuffled until everybody could have played as he did, and until the network
 * would have said in the place of each of the others what he has said.
 *
 *     node scripts/measure-help.mjs [--deals 1024] [--processes 4] [--only "seeks low"]
 *
 * That takes the better part of an hour on a machine of GitHub's, where a push to the branch "measure" starts it (.github/workflows/measure.yml); with 0
 * deals it only says what the tips are. It is written to test-results/help-measured.json and, to be read, to help-measured.md. The engine has to be built
 * (npm run wasm). */
import { fork } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { FILES } from '../network/files.js';
import { advised } from '../src/lib/players.js';
import { RULES } from '../src/lib/settings.js';
import init, { Deal } from '../src/wasm/schafkopf.js';
import { cards } from '../tests/fixtures/cards.js';
import { networkInNode } from '../tests/fixtures/network-in-node.js';
import { POSITIONS } from './help-positions.mjs';

const self = fileURLToPath(import.meta.url), results = fileURLToPath(new URL('../test-results/', import.meta.url));

// The engine's moves: 0 to 31 a card, and then these.
const PASS = 32, PLAY = 33, NAME = 34, KONTRA = 57;
/** Words and games as help-positions.mjs writes them. */
const WORDS = { weiter: PASS, nein: PASS, spiele: PLAY, kontra: KONTRA, E: NAME, G: NAME + 1, S: NAME + 2, Wenz: NAME + 3, 'Wenz-Tout': NAME + 13 };
for (const [at, suit] of [...'EGHS'].entries()) Object.assign(WORDS, { [`${suit}-Solo`]: NAME + 9 + at, [`${suit}-Solo-Tout`]: NAME + 19 + at });
const moveOf = name => WORDS[name] ?? cards(name)[0];
const openOf = deal => [...deal.question().mask].flatMap((can, move) => (can ? [move] : []));
/** So many imagined deals are drawn from the same chance; the next lot has another. */
const LOT = 64;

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

/** Deals that fit what you know in a position, one after another. */
export async function* imagined({ position, by, moves, words }, strong, random) {
  /** Whether his move there, or all moves if there is no such number, could have been made with these cards, and he would have made it. */
  const fits = async (all, at = moves.length) => {
    let deal;
    try { deal = Deal.restore(RULES, position.seat - 1, all, moves.slice(0, at)); } catch { return false; }
    try { return at === moves.length || await strong(deal) === moves[at]; } finally { deal.free(); }
  };
  for (;;) {
    const all = dealt(by, random);
    let isLikely = await fits(all);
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

/** What the tip is in a position, and `book`, what the network would do of all that is right by the rule; each with its share. */
export async function answered({ position, moves, open, right, all }, { ratings, strong }) {
  const deal = Deal.restore(RULES, position.seat - 1, all, moves), numbers = await ratings(deal.question()), tip = await strong(deal);
  deal.free();
  const most = Math.max(...open.map(move => numbers[move])), sum = open.reduce((sum, move) => sum + Math.exp(numbers[move] - most), 0);
  const share = move => Math.exp(numbers[move] - most) / sum, best = moves => moves.reduce((one, other) => (numbers[other] > numbers[one] ? other : one));
  const book = right.includes(tip) ? tip : best(right);
  return { tip, book, alone: best(open), shares: { tip: share(tip), book: share(book) } };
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
/** By two errors. */
export const isWorse = ({ mean, error }) => mean < -2 * error;

// ---- The work, in this process or in several.

let table;
/** The network and the strong opponent, as the page has them. The engine is there already. */
async function sitDown() {
  const network = await networkInNode(), { signal } = new AbortController(), player = advised(deal => network.ask(deal));
  return { ratings: network.ratings, strong: deal => player(deal, signal) };
}
/** One lot of imagined deals, with both moves played out on each. */
async function work({ at, lot, tip, book }) {
  table ??= await sitDown();
  const position = prepared(POSITIONS[at]), rows = [];
  for await (const all of imagined(position, table.strong, chanceFrom(10000 * at + lot))) {
    rows.push([await playedOut(position, all, tip, table.strong), await playedOut(position, all, book, table.strong)]);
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
    const child = fork(self, ['--works']);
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

const named = move => (move < PASS ? 'EGHS'[move >> 3] + ['7', '8', '9', 'U', 'O', 'K', '10', 'A'][move & 7] : move === PASS ? 'Weiter/Nein' : move === PLAY ? 'Ich spiele' : move === KONTRA ? 'Kontra' : Object.keys(WORDS).find(name => WORDS[name] === move));
const signed = (number, digits = 1) => `${number < 0 ? '-' : '+'}${Math.abs(number).toFixed(digits)}`, percent = part => `${Math.round(100 * part)} %`;
const points = ({ mean, error }) => `${signed(mean)} ± ${error.toFixed(1)}`;

/** To be read: a line for each kind, and one for each position in which the tip is another move. */
function written({ network, deals, kinds, positions }) {
  const lines = [`# Tips against the rules`, '', `Network ${network}; ${deals} imagined deals for each position in which the tip differs, and four times as many others where it looked worse.`, '',
    '| Kind | Rule | By the rule | Better than the rule, a deal | |', '|---|---|---:|---:|---|'];
  for (const { kind, rule, count, same, better, passes } of kinds) lines.push(`| ${kind} | ${rule} | ${same} of ${count} | ${better ? points(better) : ''} | ${passes ? 'passes' : '**worse**'} |`);
  lines.push('', '| Position | You see | Tip | By the rule | Tip pays | Rule pays | Better by | |', '|---|---|---|---|---:|---:|---:|---|');
  for (const { name, seat, hand, plays, game, said, played, tip, book, shares, looks } of positions) {
    if (!looks.length) continue;
    const { tip: paid, book: other, better, deals } = looks.at(-1), before = [plays ? `seat ${plays} plays ${game}` : said, played].filter(Boolean).join(', ');
    lines.push(`| ${name} | seat ${seat}: ${hand}${before ? `; ${before}` : ''} | ${named(tip)} ${percent(shares.tip)} | ${named(book)} ${percent(shares.book)} | ${points(paid)}, won ${percent(paid.won)} | ${points(other)}, won ${percent(other.won)} | ${points(better)} | ${isWorse(better) ? '**worse**' : ''}${looks.length > 1 ? ` (${deals} deals; before ${points(looks[0].better)})` : ''} |`);
  }
  return `${lines.join('\n')}\n`;
}

async function main() {
  const given = process.argv.slice(2), option = (name, other) => (given.includes(name) ? given[given.indexOf(name) + 1] : other);
  const deals = Number(option('--deals', process.env.DEALS || 1024)), processes = Number(option('--processes', availableParallelism())), only = option('--only');
  const begun = performance.now(), say = text => console.log(`${((performance.now() - begun) / 1000).toFixed(0)} s: ${text}`);
  table = await sitDown();
  const positions = [];
  for (const [at, position] of POSITIONS.entries()) {
    if (only && position.kind !== only) continue;
    const answer = await answered(prepared(position), table);
    positions.push({ ...position, at, ...answer, same: answer.tip === answer.book, looks: [] });
    say(`${position.name}: ${named(answer.tip)} ${percent(answer.shares.tip)}${answer.tip === answer.book ? ', by the rule' : `, by the rule ${named(answer.book)} ${percent(answer.shares.book)}`}`);
  }
  /** Plays these positions out on so many deals that none of them has seen. */
  const look = async (which, count) => {
    const lots = Math.ceil(count / LOT), jobs = which.flatMap(({ at, tip, book, looks }) => Array.from({ length: lots }, (_, lot) => ({ at, lot: lot + 1000 * looks.length, tip, book })));
    const rows = await allDone(jobs, processes);
    for (const [index, position] of which.entries()) {
      position.looks.push(compared(rows.slice(index * lots, (index + 1) * lots).flat()));
      say(`${position.name}: ${named(position.tip)} better than ${named(position.book)} by ${points(position.looks.at(-1).better)}, ${position.looks.at(-1).deals} deals`);
    }
  };
  const kindsOf = () => [...new Set(positions.map(({ kind }) => kind))].map(kind => {
    const all = positions.filter(position => position.kind === kind), looked = all.filter(({ looks }) => looks.length).map(({ looks }) => looks.at(-1).better), better = looked.length ? together(looked) : null;
    return { kind, rule: all[0].rule, count: all.length, same: all.filter(({ same }) => same).length, better, passes: !looked.some(isWorse) && !(better && isWorse(better)) };
  });
  if (deals) await look(positions.filter(({ same }) => !same), deals);
  const doubtful = kindsOf().filter(({ passes }) => !passes).map(({ kind }) => kind);
  if (doubtful.length) {
    say(`once more: ${doubtful.join(', ')}`);
    await look(positions.filter(({ kind, same }) => !same && doubtful.includes(kind)), 4 * deals);
  }
  const all = { network: FILES.network.sha256.slice(0, 12), deals, kinds: kindsOf(), positions: positions.map(({ at, ...position }) => position) }, text = written(all);
  await mkdir(results, { recursive: true });
  await writeFile(`${results}help-measured.json`, `${JSON.stringify(all, null, 2)}\n`);
  await writeFile(`${results}help-measured.md`, text);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, text);
  say('done');
  console.log(text);
}

if (process.argv[1] === self) {
  await init({ module_or_path: readFileSync(new URL('../src/wasm/schafkopf_bg.wasm', import.meta.url)) });
  // The runtime of the network would keep the process open.
  if (process.argv.includes('--works')) process.on('message', async job => { process.send(await work(job)); }).on('disconnect', () => process.exit(0));
  else { await main(); process.exit(0); }
}
