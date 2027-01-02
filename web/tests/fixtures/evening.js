/** An evening for the tests of the session: a clock in the test's hands, a browser's storage, and the made-up deal unless another is given. */
import assert from 'node:assert/strict';
import { adviceFrom } from '../../src/lib/advise.js';
import { Adviser } from '../../src/lib/adviser.js';
import { Deals } from '../../src/lib/deals.js';
import { stillLifted } from '../../src/lib/press.js';
import { Reviewer } from '../../src/lib/review.js';
import { show } from '../../src/lib/screen.js';
import { TableSession } from '../../src/lib/session.js';
import { RULES } from '../../src/lib/settings.js';
import { SAVE_KEY, Store } from '../../src/lib/store.js';
import { settled } from './clock.js';
import { MadeUpDeal } from './made-up-deal.js';
import { MadeUpNetwork } from './made-up-network.js';
import { leaves, MadeUpReckoner } from './made-up-reckoner.js';
import { reviewOf } from './made-up-review.js';
import { browser } from './storage.js';

/** Eight cards of one suit for each seat, so that whoever leads takes the trick. */
export const CARDS = Array.from({ length: 32 }, (_, card) => card);
export const record = more => ({ format: 1, rules: RULES, deal: 5, seat: 0, totals: [-80, 120, -220, 180], cards: CARDS, moves: [], ...more });
export const plain = deal => deal.plain();
/** Says Kontra or Re wherever he may. */
export const doubles = deal => (deal.question().mask[57] ? 57 : deal.plain());
/** Numbers by chance that are the same in every run. */
export function chance(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** Opens the page in one window, which may be hidden behind others. `shown` holds every picture and when it came, and `records` what was saved then,
 * which has to be that picture. Session, adviser, reviewer, network and reckoner are put together as the page does it: `network` is the one that gives the tips and says
 * of a deal that is over what it would have done, `reckoner` counts out its cards and such a deal, and `tips` holds every tip and when it was told. `review` is what the
 * page was told last of the deal that it looks back at, and `asks` are the questions about it: to `whom`, about which deal, and before which of its moves, or about which
 * step, each with what the page had been told by then. */
export async function sitDown(clock, { site = browser(), saved = null, players = [null, plain, plain, plain], pace = 'normal', tips: when = 'aus', network = new MadeUpNetwork(), reckoner = new MadeUpReckoner(leaves), random = chance(7), onChange = () => {}, onTip = () => {}, onReview = () => {}, rules = RULES, Deal = MadeUpDeal, Review = reviewOf(Deal), isHidden = false } = {}) {
  const storage = site.window(), shown = [], records = [], told = [], tips = [];
  if (saved) site.records.set(SAVE_KEY, JSON.stringify(saved));
  const page = {
    site, shown, records, told, tips, tip: null, settings: { pace, twice: true, tips: when, rules }, session: null, adviser: null, network, reckoner, Deal,
    deals: new Deals(storage), reviewer: null, review: null, asks: [], lifted: null,
    /** The record as this window read it or wrote it last, and so whether the game is still its own. */
    knows: null,
    get isOwner() { return page.knows === (site.records.get(SAVE_KEY) ?? null); },
    get state() { return this.session.state; },
    get saved() { return JSON.parse(site.records.get(SAVE_KEY)); },
    /** The stages with the times since `from`, one after another. */
    stages: (from = 0) => shown.map(({ at, state }) => `${at - from} ${state.stage}`),
    /** Another choice in the settings holds at once. */
    set(part) { Object.assign(page.settings, part); page.look(); },
    look() { page.adviser.look(page.state, page.session, page.lifted); page.reviewer.look(); },
    /** You lift a card, or with null put it down. */
    lift(card) { page.lifted = card; page.adviser.look(page.state, page.session, card); },
    /** With every picture: a deal that is over is kept. */
    update() {
      const kept = page.session.kept();
      if (kept) page.deals.add(kept);
      page.lifted = stillLifted(page.lifted, { cards: page.state.view.hand, open: page.state.choices.filter(move => move < 32) });
      page.look();
    },
    /** "Rückblick", from the bill or where a deal was thrown in, holds the table until one is back. */
    lookBack() { page.session.hold('sheet', true); page.reviewer.open(page.session.kept()); },
    back() { page.reviewer.close(); page.session.hold('sheet', false); },
    /** Nobody plays here any more. */
    close() { page.session?.dispose(); page.adviser.drop(); page.reviewer.close(); },
  };
  const advise = adviceFrom({ network, reckoner });
  page.adviser = new Adviser({ advise, status: () => network.status, when: () => page.settings.tips, onChange(tip) {
    page.tip = tip;
    tips.push({ at: clock.now, tip });
    onTip(tip, page);
  } });
  const ask = (whom, what) => page.asks.push({ whom, review: page.review, ...what });
  /** What the page had been told by the first question of a step, which may take two, of one and the same signal. */
  const firsts = new WeakMap();
  page.reviewer = new Reviewer({
    advise(seen, how) {
      if (!firsts.has(how.signal)) firsts.set(how.signal, page.review);
      // Asked for the game that it would be, or for what it would have said before the lead, the KI is not given the deal itself. And the second question comes to nothing once another deal is open.
      if (seen.record && !how.signal.aborted) ask('ki', { review: firsts.get(how.signal), cards: seen.record().cards, at: seen.record().moves.length });
      return advise(seen, how);
    },
    reckoner: { reached(kept, step, signal) { ask('reckoner', { cards: kept.cards, step }); return page.reckoner.reached(kept, step, signal); } },
    status: () => network.status, net: 'large', needs() {}, deals: page.deals,
    onChange(review) { page.review = review; onReview(review, page); },
  }, Review);
  network.onStatus = () => { if (page.session) page.look(); };
  const store = new Store(storage, { conflict() { told.push('conflict'); page.close(); }, warning() { told.push('warning'); } });
  storage.listeners.push(event => store.changed(event));
  const { setItem } = storage, read = store.read.bind(store);
  store.read = () => {
    page.knows = site.records.get(SAVE_KEY) ?? null;
    return read();
  };
  storage.setItem = (key, text) => {
    const { knows } = page;
    if (key === SAVE_KEY) {
      assert.ok(page.isOwner, 'no window writes over what another one has saved');
      page.knows = text;
    }
    try {
      setItem(key, text);
    } catch (error) {
      page.knows = knows;
      throw error;
    }
  };
  let isShowing = false;
  page.session = new TableSession(Deal, { players, store, settings: () => page.settings, random, onChange(state) {
    assert.equal(state, page.session.state);
    assert.equal(isShowing, false, 'one picture after another');
    // A window that has not heard yet of the other one may turn a page of its old game.
    if (page.isOwner) assertSaved(page, state);
    shown.push({ at: clock.now, state });
    records.push(page.saved);
    isShowing = true;
    onChange(state, page.session);
    page.update();
    isShowing = false;
  } });
  // The state is there at once, and nothing is told of it before the page has its session.
  assertSaved(page, page.state);
  assert.equal(shown.length, 0);
  page.update();
  if (isHidden) page.session.hold('away', true);
  await settled();
  return page;
}

/** Plays to the bill. You take `time` for everything you do. */
export function playOut(clock, page, time = 100) {
  for (let ms = 0; page.state.stage !== 'bill' && ms < 400_000; ms += time) {
    const { choices } = page.state;
    clock.pass(time);
    if (choices.length && page.state.choices.length) page.session.choose(page.state.choices.at(-1));
  }
  assert.equal(page.state.stage, 'bill');
}

/** What the page itself knows when nothing is open or picked. */
export const HELD = { lifted: null, picked: null, tout: false, last: false, why: null, sheet: null, waits: false, tip: null };

/** Plays some deals and then opens the page again from what was saved with each of their pictures: the same one stands there, at the latest once the last
 * thing that was heard has had its time. Gives back where the page began with another one. */
export async function assertReloads(clock, page) {
  const start = await sitDown(clock, page), others = new Set();
  for (let deal = 0; deal < 4; deal += 1) {
    playOut(clock, start, 1700);
    start.session.next();
  }
  start.session.dispose();
  for (const [at, { state }] of start.shown.entries()) {
    const again = await sitDown(clock, { ...page, saved: start.records[at] }), first = again.state.stage;
    assert.deepEqual([again.state.view, again.state.deal, again.state.totals], [state.view, state.deal, state.totals]);
    if (first !== state.stage) others.add(`${state.stage} -> ${first}`);
    for (let ms = 0; ms < 5000 && again.state.stage !== state.stage; ms += 100) clock.pass(100);
    assert.deepEqual([show(again.state, HELD), again.state.choices, again.state.window], [show(state, HELD), state.choices, state.window], `picture ${at}, ${first}`);
    again.session.dispose();
  }
  return [...others].toSorted();
}

/** The record gives the very picture that is shown: whoever loads the page now sees the same. */
export function assertSaved({ saved, Deal }, state) {
  const deal = Deal.restore(saved.rules, saved.seat, saved.cards, saved.moves);
  try {
    assert.deepEqual([saved.format, saved.deal, saved.totals, deal.view()], [1, state.deal, state.totals, state.view]);
  } finally {
    deal.free();
  }
}
