/** Whether a tip is good Schafkopf, measured before it is shown, in two ways. Everybody plays as the strong opponent of the page does: its own network, with the
 * engine at its side. What is worse is told by two errors.
 *
 * **In positions.** In each position of help-positions.mjs the tip is held against the rule that the position is about. Where it differs, both moves are
 * played out on imagined deals, the same for both. A kind of positions passes if the tips are no worse there than the rule. What looks worse is played once
 * more on four times as many other deals, which alone decide, since among so many positions a few look worse by chance. An imagined deal has the cards that
 * you see where they are. The others are shuffled until everybody could have played as he did, and until the network would have said in the place of each of
 * the others what he has said.
 *
 * **In play.** The same rules, as help-rules.mjs has them, are held against every move of whole deals that the network plays against itself. Where it goes
 * another way, the deal is played once more from there, by the rule. Here no other cards have to be imagined: everybody has played as he always does, so
 * that the cards lie as often in any way as he could have thought.
 *
 *     node scripts/measure-help.mjs [--deals 1024] [--played 20000] [--processes 4] [--only "seeks low"]
 *
 * That takes some two hours on a machine of GitHub's, where a push to the branch "measure" starts it (.github/workflows/measure.yml). With 0 deals it only
 * says what the tips are. It is written to test-results/help-measured.json and, to be read, to help-measured.md. The engine has to be built (npm run wasm). */
import { fork } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { FILES } from '../network/files.js';
import { best } from '../src/lib/network-client.js';
import { advised } from '../src/lib/players.js';
import { RULES } from '../src/lib/settings.js';
import init, { Deal } from '../src/wasm/schafkopf.js';
import { cards } from '../tests/fixtures/cards.js';
import { networkInNode } from '../tests/fixtures/network-in-node.js';
import { POSITIONS } from './help-positions.mjs';
import { rulesFor } from './help-rules.mjs';

const self = fileURLToPath(import.meta.url), results = fileURLToPath(new URL('../test-results/', import.meta.url));

// The engine's moves: 0 to 31 a card, and then these.
const PASS = 32, PLAY = 33, NAME = 34, KONTRA = 57;
/** Words and games as help-positions.mjs writes them. */
const WORDS = { weiter: PASS, nein: PASS, spiele: PLAY, kontra: KONTRA, E: NAME, G: NAME + 1, S: NAME + 2, Wenz: NAME + 3, 'Wenz-Tout': NAME + 13 };
for (const [at, suit] of [...'EGHS'].entries()) Object.assign(WORDS, { [`${suit}-Solo`]: NAME + 9 + at, [`${suit}-Solo-Tout`]: NAME + 19 + at });
const moveOf = name => WORDS[name] ?? cards(name)[0];
const openOf = deal => [...deal.question().mask].flatMap((can, move) => (can ? [move] : []));
/** So many deals make a lot, each with a chance of its own. Those that are played begin here, where no training has been. */
const LOT = 64, FIRST = 5 * 10 ** 12;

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

/** How much the network is for each open move, all together 1; and which of some moves it is for the most. */
const shareOf = (ratings, open) => {
  const most = Math.max(...open.map(move => ratings[move])), sum = open.reduce((sum, move) => sum + Math.exp(ratings[move] - most), 0);
  return move => Math.exp(ratings[move] - most) / sum;
};
const favourite = (ratings, moves) => moves.reduce((one, other) => (ratings[other] > ratings[one] ? other : one));

/** What the tip is in a position, and `book`, what the network would do of all that is right by the rule; each with its share. */
export async function answered({ position, moves, open, right, all }, decided) {
  const deal = Deal.restore(RULES, position.seat - 1, all, moves), { move: tip, ratings } = await decided(deal), share = shareOf(ratings, open);
  deal.free();
  const book = right.includes(tip) ? tip : favourite(ratings, right);
  return { tip, book, alone: favourite(ratings, open), shares: { tip: share(tip), book: share(book) } };
}

/** One deal that the network plays at all four seats: for each time that a rule had something to say, its kind, in which trick that was, or 0 before the first,
 * how sure the network was of its move, and by how much that was better than the rule; null where it was by the rule. */
export async function heldToRules(seed, decided) {
  const deal = Deal.fresh(RULES, 0, Math.floor(seed / 2 ** 32), seed % 2 ** 32), { cards: all } = deal.record(), found = [], strong = async deal => (await decided(deal)).move;
  while (deal.turn() >= 0) {
    const open = openOf(deal), seat = deal.turn(), { moves } = deal.record();
    if (open.length < 2) { deal.play(open[0]); continue; }
    const own = Deal.restore(RULES, seat, all, moves), { phase, won } = own.view(), rules = rulesFor(own), { move, ratings } = await decided(deal), share = shareOf(ratings, open)(move);
    own.free();
    for (const { kind, right, among } of rules) {
      if (!among.includes(move)) continue;
      found.push({ kind, trick: phase === 'play' ? 1 + won.reduce((sum, tricks) => sum + tricks) : 0, share, seat, moves, book: right.includes(move) ? null : favourite(ratings, right) });
    }
    deal.play(move);
  }
  const paid = deal.bill()?.paid ?? [0, 0, 0, 0], rows = [];
  deal.free();
  for (const { kind, trick, share, seat, moves, book } of found) {
    rows.push([kind, trick, share, book === null ? null : paid[seat] - await playedOut({ position: { seat: seat + 1 }, moves }, all, book, strong)]);
  }
  return rows;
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
/** By two errors. */
export const isWorse = ({ mean, error }) => mean < -2 * error;

// ---- The work, in this process or in several.

let decided;
/** The strong opponent as the page has him: his move, and what the network says of all moves where he is asked. The engine is there already. */
async function sitDown() {
  const network = await networkInNode(), { signal } = new AbortController();
  return async deal => {
    // Before it calls a Sau with a thin hand he asks the network once more, for the game.
    let ratings = null;
    const player = advised(async asked => {
      const question = asked.question(), numbers = await network.ratings(question);
      ratings ??= numbers;
      return best(numbers, question.mask);
    });
    return { move: await player(deal, signal), ratings };
  };
}
/** One lot: of imagined deals for a position, with both moves played out on each; or of whole deals that are played. */
async function work({ at, lot, tip, book }) {
  decided ??= await sitDown();
  const strong = async deal => (await decided(deal)).move, rows = [];
  if (at === undefined) {
    while (rows.length < LOT) rows.push(await heldToRules(FIRST + lot * LOT + rows.length, decided));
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
function written({ network, deals, played, kinds, positions, bySureness }) {
  const lines = [`# Tips against the rules`, '', `Network ${network}. In positions: ${deals} imagined deals for each in which the tip differs, and four times as many others where it looked worse. In play: ${played} whole deals.`, '',
    'By the rule / better than the rule by so many points a deal, where it is not.', '', '| Kind | Rule | In positions | | | In play | | |', '|---|---|---:|---:|---|---:|---:|---|'];
  const verdict = passes => (passes === null ? '' : passes ? 'passes' : '**worse**');
  for (const { kind, rule, count, same, better, passes, play } of kinds) {
    lines.push(`| ${kind} | ${rule} | ${same} of ${count} | ${better ? points(better) : ''} | ${verdict(passes)} | ${play ? `${percent(play.same / play.count)} of ${play.count}` : ''} | ${play?.better ? points(play.better) : ''} | ${verdict(play?.better ? !isWorse(play.better) : null)} |`);
  }
  if (bySureness.length) lines.push('', 'In play, by how sure the network was of the move that is not by the rule:', '', '| | Moves | Better than the rule |', '|---|---:|---:|', ...bySureness.map(({ from, to, count, better }) => `| ${percent(from)} to ${percent(to)} | ${count} | ${points(better)} |`));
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
  const deals = Number(option('--deals', process.env.DEALS || 1024)), played = Number(option('--played', process.env.PLAYED || 20000)), processes = Number(option('--processes', availableParallelism())), only = option('--only');
  const begun = performance.now(), say = text => console.log(`${((performance.now() - begun) / 1000).toFixed(0)} s: ${text}`);
  decided = await sitDown();
  const positions = [];
  for (const [at, position] of POSITIONS.entries()) {
    if (only && position.kind !== only) continue;
    const answer = await answered(prepared(position), decided);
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
    const same = all.filter(({ same }) => same).length, isKnown = same + looked.length === all.length;
    return { kind, rule: all[0].rule, count: all.length, same, better, passes: isKnown ? !looked.some(isWorse) && !(better && isWorse(better)) : null };
  });
  if (deals) await look(positions.filter(({ same }) => !same), deals);
  const doubtful = kindsOf().filter(({ passes }) => passes === false).map(({ kind }) => kind);
  if (doubtful.length) {
    say(`once more: ${doubtful.join(', ')}`);
    await look(positions.filter(({ kind, same }) => !same && doubtful.includes(kind)), 4 * deals);
  }
  // What came up in play, deal by deal: of each kind, and of all that was not by the rule.
  const rows = (await allDone(Array.from({ length: Math.ceil(played / LOT) }, (_, lot) => ({ lot })), processes)).flat(), other = is => rows.map(deal => deal.filter(row => row[3] !== null && is(row)).map(row => row[3])).filter(({ length }) => length);
  const inPlay = is => { const groups = other(is), count = groups.flat().length; return { count, better: count > 1 ? grouped(groups) : null }; };
  const kinds = kindsOf().map(kind => {
    const came = rows.flat().filter(([name]) => name === kind.kind), { count, better } = inPlay(([name]) => name === kind.kind);
    // From the fifth trick on the engine counts.
    const [first, middle, late] = [[1, 1], [2, 4], [5, 8]].map(([from, to]) => inPlay(([name, trick]) => name === kind.kind && trick >= from && trick <= to));
    return came.length ? { ...kind, play: { count: came.length, same: came.length - count, better, tricks: { first, middle, late } } } : kind;
  });
  const bySureness = rows.length ? [[0, .5], [.5, .8], [.8, .95], [.95, 1]].map(([from, to]) => ({ from, to, ...inPlay(([, , share]) => share > from && share <= to) })).filter(({ better }) => better) : [];
  const all = { network: FILES.network.sha256.slice(0, 12), deals, played: rows.length, kinds, bySureness, positions: positions.map(({ at, ...position }) => position) }, text = written(all);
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
