/** Holds what the large network says of the other hands to how the cards did lie, in whole deals: of the cards that it gives somebody with 45 to 60 in 100, how many are
 * with him? And is it better than what is certain alone, by which every card is as likely with each who can have it? One card in some decisions of whoever asks, who has the
 * large network himself, as the strong opponents do; against him play three of the `players`: gross, who all ask, klein or einfach.
 *   node scripts/measure-reading.mjs <players> <deals> [first deal] [file for the answers]
 *   node scripts/measure-reading.mjs read <file> ...      the tables of all these answers together
 * Each line of such a file is a card that is not certain: the deal, the trick, the card, who has it, by place from 1, who can, and for each of the three how likely the
 * network finds it, before anything is fitted and as logarithms, and how likely it is by what is certain alone; then the same decision's number, so that hands can be fitted anew. */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { fitted } from '../src/lib/reading.js';

const CARDS = 32, PASS = 32;
const [players, ...rest] = process.argv.slice(2);

/** One line for each decision: `out` are the cards that somebody else has, `where` who has them, by place, and `hands` what the network says of these alone. */
async function gather(kind, deals, first, file) {
  const [{ Deal }, { networkInNode }, { helped }, { ranked }, { RULES }, { chance }] = await Promise.all([import('../tests/fixtures/engine.js'), import('../tests/fixtures/network-in-node.js'),
    import('../src/lib/players.js'), import('../src/lib/advise.js'), import('../src/lib/settings.js'), import('../tests/fixtures/evening.js')]);
  const large = await networkInNode('large'), small = kind === 'klein' ? helped(await networkInNode('network')) : null, random = chance(first + 1), { signal } = new AbortController();
  if (file) writeFileSync(file, '');
  const lines = [];
  for (let number = first; number < first + deals; number += 1) {
    const deal = Deal.fresh(RULES, number % 4, number, 4242), { cards } = deal.record();
    for (let turn = deal.turn(); turn >= 0; turn = deal.turn()) {
      const isAsker = turn === 0 || kind === 'gross';
      if (!isAsker) { deal.play(small ? await small(deal, signal) : deal.plain(random())); continue; }
      const { all, hands } = await ranked(large.answer, deal.question()), order = all.map(({ move }) => move);
      // As whoever is asked knows it: his seat is `turn` places after that of place 0.
      const seat = (number % 4 + turn) % 4, { moves } = deal.record(), own = Deal.restore(RULES, seat, cards, moves), tally = order[0] < PASS ? own.tally() : null;
      own.free();
      if (tally?.out.length) {
        const where = tally.out.map(card => ((cards.indexOf(card) >> 3) - seat + 4) % 4);
        lines.push(JSON.stringify({ kind, deal: number, trick: 8 - tally.left[0], out: tally.out, where, left: tally.left, may: tally.out.map(card => [1, 2, 3].filter(place => tally.may[place].includes(card))),
          hands: [0, 1, 2].map(row => tally.out.map(card => Math.round(hands[row * CARDS + card] * 1000) / 1000)) }));
      }
      deal.play(order[0] < PASS && order.length > 1 ? deal.best(order, hands).card : order[0]);
    }
    deal.free();
    if (file) { appendFileSync(file, lines.map(line => `${line}\n`).join('')); report.push(...lines.splice(0)); }
  }
  report.push(...lines);
}

/** What is said of the cards of one decision: for each that is not certain where it is, who has it, and three numbers that make a whole. `sharpness` 0 is what is certain alone. */
function told({ out, where, left, may, hands }, sharpness) {
  const all = new Float64Array(3 * CARDS);
  hands.forEach((row, at) => row.forEach((number, nth) => { all[at * CARDS + out[nth]] = sharpness * number; }));
  const rows = fitted(all, { left, may: [[], ...[1, 2, 3].map(place => out.filter((_, nth) => may[nth].includes(place)))] });
  return out.flatMap((card, nth) => (may[nth].length > 1 ? [{ card, has: where[nth], parts: rows.map(row => row[card]) }] : []));
}

/** How far off it is on average, in nats a card: the logarithm of what it gave to who had it. */
const lossOf = cards => cards.reduce((sum, { has, parts }) => sum - Math.log(Math.max(1e-6, parts[has - 1])), 0) / cards.length;

const EDGES = [0, .05, .2, .35, .45, .6, .8, .95, 1.001], per = n => `${(100 * n).toFixed(1)}`.padStart(5);
/** Of all that it gives somebody between two edges: how often, how much on average, and how much of it is so, with its error by deals. */
function table(byDeal) {
  for (let at = 0; at + 1 < EDGES.length; at += 1) {
    const deals = byDeal.map(cards => cards.flatMap(({ has, parts }) => parts.map((part, row) => ({ part, isSo: row + 1 === has })).filter(({ part }) => part >= EDGES[at] && part < EDGES[at + 1] && part > 0)));
    const all = deals.flat(), said = all.reduce((sum, { part }) => sum + part, 0) / all.length, so = all.filter(({ isSo }) => isSo).length / all.length;
    // The cards of one deal hang together, and so its error is that of the deals.
    const error = Math.sqrt(deals.reduce((sum, some) => sum + some.reduce((sum, { isSo }) => sum + Number(isSo) - so, 0) ** 2, 0)) / all.length;
    if (all.length) console.log(`  ${per(EDGES[at])} to ${per(Math.min(1, EDGES[at + 1]))}: ${String(all.length).padStart(7)} times, says ${per(said)}, is so ${per(so)} ± ${per(error)}`);
  }
}

/** @type {string[]} */
const report = [];
if (players === 'read') for (const file of rest) report.push(...readFileSync(file, 'utf8').trim().split('\n'));
else await gather(players, Number(rest[0]), Number(rest[1] ?? 0), rest[2]);

const decisions = report.map(line => JSON.parse(line)), kinds = [...new Set(decisions.map(({ kind }) => kind))];
for (const kind of [...kinds, ...(kinds.length > 1 ? ['all'] : [])]) {
  const those = decisions.filter(decision => kind === 'all' || decision.kind === kind), deals = [...Map.groupBy(those, ({ kind, deal }) => `${kind} ${deal}`).values()];
  const at = (sharpness, some = deals) => some.map(deal => deal.flatMap(decision => told(decision, sharpness)));
  console.log(`\n${kind}: ${deals.length} deals, ${those.length} decisions, ${at(0).flat().length} cards that are not certain`);
  const LOOKS = [0, .5, .6, .7, .8, .9, 1, 1.1, 1.2];
  console.log(`nats a card by how sharp it is taken, 0 for what is certain alone: ${LOOKS.map(sharp => `${sharp}: ${lossOf(at(sharp).flat()).toFixed(4)}`).join(', ')}`);
  for (let trick = 0; trick < 8; trick += 1) {
    const some = deals.map(deal => deal.filter(decision => decision.trick === trick)).filter(deal => deal.length), all = at(1, some).flat();
    if (all.length) console.log(`trick ${trick + 1}: ${all.length} cards, ${lossOf(at(0, some).flat()).toFixed(4)} by what is certain, ${lossOf(all).toFixed(4)} by the network`);
  }
  for (const sharp of [1, .8]) { console.log(`as sharp as ${sharp}:`); table(at(sharp)); }
}
