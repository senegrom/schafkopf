/** What "stark" is worth in one version of the page against "stark" in another one, each by that page's own code: its network in its worker, its advice, its
 * reckoner and the engine in that one's worker.
 *
 *    node match.mjs <the new page's web> <the live page's web> <part> <parts> <minutes> <first deal>
 *
 * Every deal is played in all six ways to seat two of either at one table. The same deal with four of a kind brings the four together exactly nothing, so what one
 * is better by is what its seats get on average. A position that comes again in another of these is answered as it was the first time, as neither ever answers
 * otherwise. Where both have the same network it is asked once for both. For every deal one line: `two`, what the two seats of the new one get in the six ways, added up, and so a
 * twelfth of it a seat and deal; and how long each of them has counted in the worker, and how many cards. */
import { createHash } from 'node:crypto';
import { halves, networkOf, openIn, pageOf, signal } from './parts.mjs';

const [, , newWeb, liveWeb, ...numbers] = process.argv, [part, parts, minutes, from] = numbers.map(Number), begun = Date.now();
// Whatever fails would let another player move, and that is not what is measured.
console.warn = (...what) => { console.log(JSON.stringify({ failed: what.join(' ') })); process.exit(1); };

/** The strong opponent of a page, with that page's own network and worker. */
async function strongOf(folder, before = null) {
  const page = await pageOf(folder), { NetworkClient } = await page.lib('network-client.js'), { RULES } = await page.lib('settings.js'), { adviceFrom } = await page.lib('advise.js'), { strong } = await page.lib('players.js'), { Reckoner } = await page.lib('reckoner.js');
  const { FILES } = await import(new URL('network/files.js', page.web).href), name = FILES.large.sha256.slice(0, 12), isSame = before?.name === name, worker = new Reckoner(page.workerOf('reckoner.worker.js'));
  const player = { page, RULES, name, large: isSame ? before.large : await networkOf(page, NetworkClient, 'large'), cache: isSame ? before.cache : { answers: new Map() }, questions: 0, ms: 0, cards: 0, longest: 0 };
  const reckoner = { wake: () => worker.wake(), async best(...asked) {
    const at = performance.now(), best = await worker.best(...asked), ms = performance.now() - at;
    player.ms += ms; player.cards++; player.longest = Math.max(player.longest, ms);
    return best;
  } };
  const network = { status: { state: 'ready', part: 1 }, answer(asked, how) {
    const key = createHash('sha256').update(asked.planes).update(asked.mask).digest('base64');
    const { answers } = player.cache;
    if (!answers.has(key)) { player.questions++; answers.set(key, player.large.answer(asked, how)); }
    return answers.get(key);
  } };
  return Object.assign(player, { move: strong(adviceFrom({ network, reckoner })) });
}
const PLAYERS = { new: await strongOf(newWeb) };
PLAYERS.live = await strongOf(liveWeb, PLAYERS.new);
console.log(JSON.stringify({ new: PLAYERS.new.name, live: PLAYERS.live.name }));

/** What everybody gets with these four at the table. */
async function match(seed, seats, known) {
  const deals = Object.fromEntries(Object.entries(PLAYERS).map(([who, { page, RULES }]) => [who, page.Deal.fresh(RULES, 0, ...halves(seed))]));
  let path = '';
  for (let turn = deals.new.turn(); turn >= 0; turn = deals.new.turn()) {
    let place = known.get(path);
    if (!place) known.set(path, place = { open: openIn(deals.new.question().mask) });
    const who = seats[turn];
    if (place.open.length === 1) place[who] = place.open[0];
    place[who] ??= await PLAYERS[who].move(deals[who], signal);
    for (const deal of Object.values(deals)) deal.play(place[who]);
    path += `${place[who]},`;
  }
  const paid = deals.new.bill()?.paid ?? [0, 0, 0, 0];
  for (const deal of Object.values(deals)) deal.free();
  return paid;
}

for (let number = part; Date.now() - begun < minutes * 60000; number += parts) {
  const known = new Map(), line = { deal: number, two: 0 };
  for (const player of Object.values(PLAYERS)) player.cache.answers = new Map();
  for (const mask of [3, 5, 6, 9, 10, 12]) {
    const seats = [0, 1, 2, 3].map(seat => (mask >> seat & 1 ? 'new' : 'live')), paid = await match(from + number, seats, known);
    line.two += paid.reduce((sum, points, seat) => sum + (seats[seat] === 'new' ? points : 0), 0);
  }
  console.log(JSON.stringify(line));
}
const counted = ({ ms, cards, longest }) => ({ ms: Math.round(ms), cards, longest: Math.round(longest) });
console.log(JSON.stringify({ end: true, part, questions: [PLAYERS.new.questions, PLAYERS.live.questions], new: counted(PLAYERS.new), live: counted(PLAYERS.live), seconds: Math.round((Date.now() - begun) / 1000) }));
process.exit(0);
