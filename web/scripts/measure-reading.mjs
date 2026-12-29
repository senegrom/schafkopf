/** Holds what the large network says of the other hands to how the cards did lie, in whole deals: of the cards that it gives somebody with 45 to 60 in 100, how many are
 * with him, in all and by sorts of cards? And is it better than what is certain alone, by which every card is as likely with each who can have it? Somebody asks at each of his cards, and plays them as the
 * strong opponents do. Against him play three of the `players` that the settings have: gross, who all ask too, klein or einfach.
 *   node scripts/measure-reading.mjs <players> <deals> [first deal] [file for the answers]
 *   node scripts/measure-reading.mjs read <file> ...      the tables of all these answers together
 * Each line of such a file is one decision: the kind of game, the cards that are out, who has each, by place from 1, who can have it, how many each has left, and what the network says of them. */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { fitted, likely } from '../src/lib/reading.js';

const CARDS = 32, PASS = 32;
const [players, ...rest] = process.argv.slice(2);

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
      const seat = (number % 4 + turn) % 4, { moves } = deal.record(), own = Deal.restore(RULES, seat, cards, moves), tally = order[0] < PASS ? own.tally() : null, game = own.view().game?.kind;
      own.free();
      if (tally?.out.length) {
        const where = tally.out.map(card => ((cards.indexOf(card) >> 3) - seat + 4) % 4);
        lines.push(JSON.stringify({ kind, game, deal: number, trick: 8 - tally.left[0], out: tally.out, where, left: tally.left, may: tally.out.map(card => [1, 2, 3].filter(place => tally.may[place].includes(card))),
          hands: [0, 1, 2].map(row => tally.out.map(card => Math.round(hands[row * CARDS + card] * 1000) / 1000)) }));
      }
      deal.play(order[0] < PASS && order.length > 1 ? deal.best(order, hands).card : order[0]);
    }
    deal.free();
    if (file) { appendFileSync(file, lines.map(line => `${line}\n`).join('')); report.push(...lines.splice(0)); }
  }
  report.push(...lines);
}

/** What is said of the cards of one decision: for each that is not certain where it is, who has it, and three numbers that make a whole. `how` is given to the fitting. */
function told({ game, out, where, left, may, hands }, how) {
  const all = new Float64Array(3 * CARDS);
  hands.forEach((row, at) => row.forEach((number, nth) => { all[at * CARDS + out[nth]] = number; }));
  const rows = how(all, { left, may: [[], ...[1, 2, 3].map(place => out.filter((_, nth) => may[nth].includes(place)))] });
  return out.flatMap((card, nth) => (may[nth].length > 1 ? [{ sort: sortOf(card, game), has: where[nth], parts: rows.map(row => row[card]) }] : []));
}
/** The sorts of cards that the sheet speaks of. In a Wenz the Ober are none of them. */
const SORTS = ['Ober', 'Unter', 'Sau', 'Zehn', 'König'], sortOf = (card, game) => ({ 4: game === 'wenz' ? '' : 'Ober', 3: 'Unter', 7: 'Sau', 6: 'Zehn', 5: 'König' })[card & 7] ?? '';

/** How far off it is on average, in nats a card: the logarithm of what it gave to who had it. */
const lossOf = cards => cards.reduce((sum, { has, parts }) => sum - Math.log(Math.max(1e-6, parts[has - 1])), 0) / cards.length;

const EDGES = [0, .05, .2, .35, .45, .6, .8, .95, 1.001], per = n => `${(100 * n).toFixed(1)}`.padStart(5);
/** Of all that it gives somebody between two edges: how often, how much on average, and how much of it is so, with its error by deals. */
function table(byDeal, from = 0) {
  for (let at = EDGES.findIndex(edge => edge >= from); at + 1 < EDGES.length; at += 1) {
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

// By how much it is held back was found with the deals of an even number below 600 (HOLDS in reading.js), so all the others say whether that is right.
const decisions = report.map(line => JSON.parse(line)).filter(({ deal }) => players !== 'read' || deal % 2 || deal >= 600);
for (const kind of new Set(decisions.map(({ kind }) => kind))) {
  const deals = [...Map.groupBy(decisions.filter(decision => decision.kind === kind), ({ deal }) => deal).values()], at = (how, some = deals) => some.map(deal => deal.flatMap(decision => told(decision, how)));
  const certain = (hands, tally) => fitted(hands, tally, () => 0), shown = (hands, tally) => likely(hands, tally, kind);
  console.log(`\n${kind}: ${deals.length} deals, ${deals.flat().length} decisions, ${at(certain).flat().length} cards that are not certain`);
  console.log(`nats a card: ${[['what is certain alone', certain], ['the network as it is', fitted], ['as it is shown', shown]].map(([name, how]) => `${name} ${lossOf(at(how).flat()).toFixed(4)}`).join(', ')}`);
  for (let trick = 0; trick < 8; trick += 1) {
    const some = deals.map(deal => deal.filter(decision => decision.trick === trick)).filter(deal => deal.length);
    if (at(certain, some).flat().length) console.log(`trick ${trick + 1}: ${lossOf(at(certain, some).flat()).toFixed(4)} by what is certain, ${lossOf(at(shown, some).flat()).toFixed(4)} as it is shown`);
  }
  console.log('the network as it is:');
  table(at(fitted));
  const seen = at(shown);
  console.log('as it is shown:');
  table(seen);
  // It can be right in all and wrong of one sort, and make up for that with another.
  for (const sort of SORTS) {
    console.log(`as it is shown, ${sort}:`);
    table(seen.map(cards => cards.filter(card => card.sort === sort)), .45);
  }
}
