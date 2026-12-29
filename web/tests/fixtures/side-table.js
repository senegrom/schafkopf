/** The side table for the tests: the page's own parts, the built engine, and a KI that likes each move by nothing but chance, though always the same in the same position. */
import { createHash } from 'node:crypto';
import { adviceFrom } from '../../src/lib/advise.js';
import { SideTable } from '../../src/lib/aside.js';
import { strong } from '../../src/lib/players.js';
import { RULES } from '../../src/lib/settings.js';
import { settled } from './clock.js';
import { Deal } from './engine.js';
import { chance } from './evening.js';
import { reckonerInNode } from './reckoner-in-node.js';

export const READY = { state: 'ready', part: 1 };
export const SET = { pace: 'normal', twice: true, cards: 'klar', opponent: 'gross', tips: 'aus', shares: false, tally: false, offered: 0, offeredIn: null, realTips: null, rules: RULES };

/** So sure that somebody never passes, or always says Kontra, it is of nothing. `leans` goes over what it says of a move. */
export function byChance(leans = () => 0) {
  const network = {
    status: READY, asked: 0,
    /** With `holds` every question stays without an answer, and `signals` says of each whether it was called off. */
    holds: false, signals: [],
    async answer({ planes, mask }, how) {
      network.asked += 1;
      network.signals.push(how.signal);
      if (network.holds) return new Promise(() => {});
      if (network.fails) throw Object.assign(new Error('no answer'), { missing: network.fails });
      if (network.status.state !== 'ready') throw Object.assign(new Error('not there'), { missing: network.status.state });
      const bytes = createHash('sha512').update(planes).update(mask).digest();
      return { ratings: Float32Array.from(mask, (isOpen, move) => (isOpen ? bytes[move] / 85 + leans(move) : -Infinity)), hands: Float32Array.from({ length: 96 }, (_, at) => bytes[at % 64] / 128) };
    },
  };
  return network;
}

/** Sits down there. `deals` are the engine's of this table, the last one at the end, each with what it recorded as it was over, and whether it was let go. */
export function atSide({ from = null, network = byChance(), reckoner = reckonerInNode, seed = 1, settings = {}, opponent } = {}) {
  const advise = adviceFrom({ network, reckoner }), deals = [], told = [], open = deal => {
    const one = { deal, over: null, isFree: false }, free = deal.free.bind(deal);
    deal.free = () => { one.isFree = true; free(); };
    deals.push(one);
    return deal;
  };
  const page = {
    network, advise, deals, told, settings: { ...SET, ...settings }, done: 0, brought: 0, side: null,
    get state() { return page.side.state; },
    /** The record of the deal on the table. */
    get record() { return deals.at(-1).deal.record(); },
  };
  page.side = new SideTable({
    Deal: { fresh: (...given) => open(Deal.fresh(...given)), restore: (...given) => open(Deal.restore(...given)) }, opponent: opponent ?? strong(advise), advise, status: () => network.status, settings: () => page.settings, random: chance(seed),
    bring() { page.brought += 1; }, onDone() { page.done += 1; },
    onChange(state) { told.push(state); const last = deals.at(-1); if (state.now.view.phase === 'over') last.over ??= last.deal.record(); },
  }, from);
  return page;
}

/** Lets time go by, until `isThere` says so of the state. */
export async function until(clock, page, isThere, ms = 400_000) {
  for (const end = clock.now + ms; !isThere(page.state); clock.pass(50)) {
    if (clock.now > end) throw new Error(`it never came: ${JSON.stringify({ ...page.state.now, view: page.state.now.view.phase, sheet: page.state.held.sheet, why: page.state.held.why, tip: page.state.held.tip?.state, missing: page.state.held.tip?.missing, watch: page.state.watch })}`);
    await settled();
  }
}
