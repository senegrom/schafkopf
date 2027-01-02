<script lang="ts">
  import { onMount } from 'svelte';
  import init, { Deal, price, Real } from './wasm/schafkopf.js';
  import { FILES } from '../network/files.js';
  import { setOf } from './cards/sets.js';
  import { adviceFrom, kiName } from './lib/advise.js';
  import { Adviser } from './lib/adviser.js';
  import { SideTable } from './lib/aside.js';
  import { Auditor } from './lib/auditor.js';
  import { deadline } from './lib/awake.js';
  import { filesOf, loadSet } from './lib/card-pictures.js';
  import { newsOf } from './lib/counting.js';
  import { Deals, DEALS_KEY, isReal, isSame, REAL_DEALS_KEY } from './lib/deals.js';
  import { Guesser } from './lib/guess.js';
  import { Networks } from './lib/networks.js';
  import { Teller } from './lib/news.js';
  import { keepAlso, startOffline, takeUpdate, watchOffline } from './lib/offline.js';
  import { helped, opponents, strong } from './lib/players.js';
  import { heldPress, stillLifted } from './lib/press.js';
  import { RealEvening } from './lib/real.js';
  import { RealTable } from './lib/real-table.js';
  import { RealTips } from './lib/real-tips.js';
  import { Reckoner } from './lib/reckoner.js';
  import { Reviewer } from './lib/review.js';
  import { canCount } from './lib/real-screen.js';
  import { ScreenOn } from './lib/screen-on.js';
  import { moveOf, OFFERS, pick, show } from './lib/screen.js';
  import { askedBy, goesOn, pictureOf, pointsOf } from './lib/side-screen.js';
  import { TableSession } from './lib/session.js';
  import { readSettings, SETTINGS_KEY, writeSettings } from './lib/settings.js';
  import { Store } from './lib/store.js';
  import { WayBack } from './lib/way-back.js';
  import { OTHER_WINDOW, PAGE, PLAY_HERE } from './lib/words.de.js';
  import type { Aside, Earlier, Facts, Held, Kept, Ledger, OnEarlier, Open, Place, RealHeld, RealKept, RealState, Reviewed, Seen, Settings, SideState, State, Tally, Tip, Why } from './lib/types';
  import Notice from './lib/Notice.svelte';
  import RealScreen from './lib/RealScreen.svelte';
  import Screen from './lib/Screen.svelte';
  import SideScreen from './lib/SideScreen.svelte';

  // Behind the screen: the start of the engine, the evening and where it is kept, the settings, and what only the screen knows (`held`). Every
  // change of these is a new picture, and every press on the picture leads back here.
  const PATIENCE = 60000, CARDS_STORED = 3000, CARDS_NEW = 400, WHY_STANDS = 2000;
  const isCard = (move: number) => move < 32;

  let storage: Storage | null = null;
  try { storage = window.localStorage; } catch { /* Refused by the browser: the evening is played, but not kept. */ }

  let settings = $state.raw<Settings>(readSettings(storage)), unwritten: Partial<Settings> = {};
  let now = $state.raw<State | null>(null);
  let held = $state.raw<Held>({ lifted: null, picked: null, tout: false, last: false, why: null, sheet: null, waits: false, tip: null, part: null, decided: false, review: null, asked: null, explains: false, tally: null, news: null, does: null, guess: null, earlier: null });
  let saved = $state(true), note = $state(''), trouble = $state.raw<{ words: string; button: string } | null>(null);
  let store: Store | null = null, session = $state.raw<TableSession | null>(null);

  /** What is seen of the real table, as long as somebody is there. The game at this one waits meanwhile. */
  let real = $state.raw<RealState | null>(null);
  /** What is seen of the side table, as long as there is one: a deal once more, or the KI that plays for you. The game at this one waits meanwhile, and nothing of that one is kept. */
  let side = $state.raw<SideState | null>(null), sideTable = $state.raw<SideTable | null>(null), isWatching = false;

  // The network of the chosen opponents plays for the three once it is there, and until then and wherever it fails the engine's own player does. At the real table there are
  // tips or none by a choice of its own, and whoever watches the KI needs what gives them.
  const networks = new Networks({ storage, base: document.baseURI, settings: () => (real ? { ...settings, tips: settings.realTips ? 'immer' : 'aus' } : isWatching ? { ...settings, tips: 'immer' } : settings), isHidden: () => document.hidden, onChange: () => { stands = allStand(); look(); } });
  /** How it stands with the network of the opponents, with the one for your tips, and with that same one for a deal that you look back at; and what that one costs. */
  const allStand = () => ({ table: networks.table, tips: networks.tips, review: networks.review, costs: networks.costs });
  let stands = $state.raw(allStand());
  // What the KI would do: the large network, with the engine that counts its cards out in a worker of its own. The strong opponents do just that, and your tips say
  // it, whoever your opponents are. The adviser is shown every picture, and all else that they hang on, and tells of each change.
  const reckoner = new Reckoner(), advise = adviceFrom({ network: networks.large, reckoner });
  const opponent = opponents(() => settings.opponent, { gross: strong(advise), klein: helped(networks.small) });
  const adviser = new Adviser({ advise, status: () => networks.tips, when: () => settings.tips, counts: () => settings.tally, onChange: tell });
  const look = () => { if (real && table) tips.look(table); else if (sideTable) sideTable.look(); else if (now && session) adviser.look(now, session, held.lifted); reviewer.look(); reviewerThere.look(); list.auditor.look(); listThere.auditor.look(); guesser.look(); };

  // A deal that is over is kept, and can be looked back at from its bill or from the table on which it was thrown in, where that ends again. The KI is asked as for a
  // tip, by what you knew then, and what the cards come to with open hands is counted out by the same worker.
  const deals = new Deals(storage);
  const reviewer = new Reviewer({ advise, status: () => networks.review, net: kiName(FILES.large), needs: () => networks.lookBack(true), reckoner, deals, onChange: lookedBack });
  // The deals of the real table lie apart, and whoever looks back at one of them goes on to others of that table alone.
  const dealsThere = new Deals<RealKept>(storage, REAL_DEALS_KEY);
  const reviewerThere = new Reviewer({ advise, status: () => networks.review, net: kiName(FILES.large), needs: () => networks.lookBack(true), reckoner, deals: dealsThere, onChange: lookedBackThere });
  const under = (): Open => (now?.bill ? 'bill' : null), wayBack = new WayBack();
  /** Whether it is the same step of the same deal. */
  const isStill = (before: Reviewed | null, now: Reviewed | null) => before !== null && now !== null && before.on === now.on && isSame(before.kept, now.kept);
  /** Another step, or more that is known of it. The card that you ask about goes with its step. */
  function lookedBack(review: Reviewed | null) {
    change({ review, asked: isStill(held.review, review) ? held.asked : null });
  }

  /** The list of the deals of one table, which `held` and `hold` are to read and to write where its screen has it. The KI goes through those that it has not judged yet where somebody presses for it, and only as
   * long as the list is open: at the table, and while one of them is looked at, nobody is to wait for that. */
  function listOf(deals: Deals<Kept> | Deals<RealKept>, held: () => Earlier | null | undefined, hold: (earlier: Earlier) => void, look: (kept: Kept | RealKept) => void) {
    const read = (part: Partial<Earlier> = {}) => { const earlier = held(); if (earlier) hold({ ...earlier, all: auditor.all(), ...part }); };
    const auditor = new Auditor({ advise, status: () => networks.review, net: kiName(FILES.large), deals, onChange: (round, isLost = false) => { read({ round, isLost }); keepOn(); if (!round) letKiGo(); } });
    const on: OnEarlier = {
      // That the KI did not come is no longer the last word on it: it may be loaded there.
      look: (kept, at) => { read({ at, isLost: false }); look(kept); }, only: only => read({ only, top: 0 }), scrolled: top => { const earlier = held(); if (earlier) earlier.top = top; },
      // Whoever stops it wants nothing more to be loaded for it either.
      recount: isOn => { if (isOn) { networks.lookBack(true); networks.bring(); auditor.start(); } else { auditor.halt(); networks.leave(); } },
    };
    return { auditor, on, read, open: () => { hold({ all: auditor.all(), only: false, round: null, isLost: false, top: 0 }); networks.weigh(); } };
  }
  const list = listOf(deals, () => held.earlier, earlier => change({ earlier }), kept => { if (!isReal(kept)) openSheet('review', kept); });
  const listThere = listOf(dealsThere, () => there.earlier, earlier => holdThere({ earlier }), kept => { if (isReal(kept)) openThere('review', 0, kept); });
  const isAuditing = () => list.auditor.isOn || listThere.auditor.isOn;
  /** Nobody looks back at a deal any more, and nobody goes through them. What that has loaded is on the device then. */
  function letKiGo() {
    if (held.sheet === 'review' || there.sheet === 'review' || isAuditing()) return;
    networks.lookBack(false);
    letCountingGo();
    networks.weigh();
  }

  // What you can keep count of, as long as you have chosen to: with every picture what the engine concludes from what you know. What has become certain with a move stands in the line for a
  // moment, one thing after another, until you lift a card, of which the line has to speak then.
  const count = (): Tally | null => (settings.tally ? session?.tally() ?? null : null), teller = new Teller(news => change({ news }));
  /** What a lifted card does, by all that you can conclude. */
  const doesNow = (card: number | null): Facts | null => (settings.tally && card !== null ? session?.peek(seen => seen.facts(card, true)) ?? null : null);

  // Who the KI thinks has which card, at whichever table one sits. The network is asked only once somebody wants to know that, and where it is on the device and nobody else needs it, it is loaded only then.
  const guesser = new Guesser({ network: networks.large, status: () => networks.review, onChange: guess => { change({ guess }); holdThere({ guess }); } });
  let isGuessing = false;
  function guess(on: boolean) {
    if (!on && !isGuessing) return;
    isGuessing = on;
    guesser.drop();
    // A review may be open under the side table, which needs it still.
    if (!on) { if (held.sheet !== 'review') networks.lookBack(false); return; }
    const mine = real?.mine.find(({ about }) => about === 'card')?.state.at ?? -1, ask = (seen: Seen) => seen.question(), tally = real ? there.tally : (side?.held ?? held).tally;
    const asked = (real ? table?.peek(mine, ask) : (sideTable ?? session)?.peek(ask)) ?? null;
    if (asked) networks.lookBack(true);
    // Nobody has measured how well it knows people.
    if (tally) guesser.want({ at: real ? mine : (side?.now ?? now)?.at ?? -1, asked, tally, players: real ? 'einfach' : settings.opponent });
  }

  /** The KI is here if it is on the device, or if anything else needs it already. */
  let canGuess = $derived(!stands.costs || stands.tips.state !== 'off' || settings.opponent === 'gross');

  let picture = $derived(now && show(now, held, settings));
  let hand = $derived(now && session && held.picked !== null ? session.sorted(held.picked) : now?.view);
  const change = (part: Partial<Held>) => { held = { ...held, ...part }; };

  /** The next picture of the evening. A game that was picked goes with the question, and the bill lays itself over the table. */
  function update(next: State) {
    const { stage, view, choices } = next, naming = view.phase === 'name' && choices.length > 0;
    const sheet = stage === 'bill' ? held.sheet ?? 'bill' : held.sheet === 'bill' || held.sheet === 'tricks' ? null : held.sheet, kept = session?.kept() ?? null;
    // What the line says for a moment stands its time where only a pause has ended, and is no longer true once somebody has moved.
    const why = now?.at === next.at ? held.why : null;
    const tally = count(), added = now?.deal === next.deal && now.at !== next.at ? newsOf(held.tally, tally, view) : [];
    if (kept && next.at !== now?.at) deals.add(kept);
    now = next;
    const lifted = stillLifted(held.lifted, { cards: view.hand, open: choices.filter(isCard) });
    change({ lifted, does: doesNow(lifted), tally, why, sheet, picked: naming ? held.picked : null, tout: naming && held.tout, part: stage === 'bill' ? held.part : null, decided: kept !== null && reviewer.has(kept) });
    if (tally) teller.look(added, { isFull: stage === 'full', isYours: choices.length > 0 }); else teller.drop();
    // A deal in which help is offered is counted as soon as it is seen, once: whoever closes the page at the bill does not begin anew.
    if (settings.offeredIn !== null && settings.offeredIn !== next.deal) set({ offeredIn: null });
    if (picture?.ask?.id === 'help' && settings.offeredIn === null) set({ offered: settings.offered + 1, offeredIn: next.deal });
    look();
  }

  /** Another tip, or another reason why there is none. Whoever has asked for one hears why it does not come, and nothing stays open behind one that is gone. */
  function tell(tip: Tip | null) {
    change({ tip });
    if (held.sheet === 'more' && tip?.state !== 'there') openSheet(null);
    // Where the KI would have passed the line says so by itself, or somebody who has a tip at every other question would wait for this one.
    if (tip && (tip.at === askedAt || tip.missing === 'passed')) sayMissing(tip);
  }
  /** The position for which you have asked for a tip yourself. */
  let askedAt: State['at'] | null = null;
  function askForTip() {
    askedAt = now?.at ?? null;
    adviser.want();
    if (held.tip) sayMissing(held.tip);
  }
  /** That it is not your turn, or that a single card may go, is seen. */
  function sayMissing({ state, missing }: Tip) {
    if (state === 'none' && missing && missing !== 'single' && missing !== 'turn' && missing !== 'dropped') say({ missing, part: stands.tips.part });
  }

  /** The last trick lies on the table again, and nobody plays on until it goes. */
  function showLast(last: boolean) {
    change({ last, why: null });
    session?.hold('last', last);
  }

  function press(id: string) {
    if (id === 'last' || id === 'back') return showLast(id === 'last');
    // Behind a tip that is still on its way there is nothing yet.
    if (id === 'tip' || id === 'more' && held.tip?.state !== 'there') return askForTip();
    if (id === 'help' || id === 'more' || id === 'review') return openSheet(id);
    const move = now && moveOf(id, now, held);
    if (move !== null) session?.choose(move);
  }

  /** Nothing goes on under a sheet. The bill holds the game by itself, and is there again as another sheet is closed over it, for a deal that is over has nothing else to go on
   * from. So is the list of earlier deals, as the `deal` is closed that was opened from it. Whoever has found the help needs no more offers of it. */
  function openSheet(wanted: Open, deal: Kept | null = null) {
    if (wanted !== 'out') guess(false);
    const sheet = wanted ?? (session && !real ? under() : null), isLeft = held.sheet === 'review' && sheet !== 'review', kept = sheet === 'review' ? deal ?? session?.kept() : null;
    if (sheet === 'review' && !kept) return;
    const wasListed = Boolean(held.earlier), isListed = sheet === 'earlier' || deal !== null;
    note = '';
    // Whoever comes back to it is not asked again what he left without an answer.
    if (sheet === 'price') evening().ask(false);
    change({ sheet, explains: false, ...(!isListed && { earlier: null }) });
    if (sheet === 'more') adviser.weigh();
    session?.hold('sheet', sheet !== null && sheet !== 'bill' && sheet !== 'tricks');
    seeWhoIsThere();
    // The phone's own way back closes the review and not the game. What that has needed is let go with it.
    if (isListed && !wasListed) { wayBack.open(() => openSheet(null)); list.open(); }
    if (kept) { list.auditor.rest(true); wayBack.open(() => openSheet(isListed ? 'earlier' : null)); reviewer.open(kept); }
    if (isLeft || wasListed && !isListed) wayBack.close(isListed ? 1 : 0);
    if (isLeft) reviewer.close();
    if (!isListed) list.auditor.halt();
    if (isLeft) { list.read(); list.auditor.rest(false); letKiGo(); }
    // Both say what the large network costs, unless it is on the device already.
    if (sheet === 'help' || sheet === 'settings' || sheet === 'out') networks.weigh();
    if (sheet === 'help' && (settings.offered < OFFERS || settings.offeredIn !== null)) set({ offered: OFFERS, offeredIn: null });
  }

  /** The marks of the review are explained over it, or it is seen again. */
  function explain(explains: boolean) {
    change({ explains });
    if (explains) wayBack.open(() => change({ explains: false }));
    else wayBack.close();
  }

  /** The evening with real cards, with what everybody has by now. */
  const evening = () => on.real ??= new RealEvening({ price: told => price(settings.rules, told), storage, onChange: real => change({ real, waits: held.waits || real.newer }), onBill: (deal, told, paid) => dealsThere.billed(deal, told, paid[0]) });
  /** At another table one is as far away as in another app, and forgets a question for Kontra. */
  const seeWhoIsThere = () => { session?.hold('away', document.hidden || real !== null || sideTable !== null || held.sheet === 'price'); sideTable?.seen(!document.hidden); };

  // ---- The side table. The phone's own way back leads from there to where one came from, as the cross does.

  /** Lays it beside this one, whose deal stands still from then on: `from` a decision that you look back at, which is on show again after that, or for the KI to play. */
  function goAside(from: ConstructorParameters<typeof SideTable>[1]) {
    if (sideTable || !session) return;
    isWatching = !from;
    if (from) reviewer.rest(true); else serve(true);
    // It tells of its first picture before it is there.
    sideTable = new SideTable({ Deal, opponent, advise, status: () => networks.tips, settings: () => settings, random: Math.random, bring: () => serve(true), onDone: () => leaveAside(), onChange: seeAside }, from);
    wayBack.open(() => leaveAside(true));
    // The deal here stands still before its sheet is closed, or an answer that has come under it would still be played.
    seeWhoIsThere();
    if (isWatching) openSheet(null);
    look();
  }
  /** The next picture of it. What its sheet with all that is out may need comes and goes with that. */
  function seeAside(next: SideState) {
    const sheet = side?.held.sheet, isOther = next.held.sheet !== sheet;
    side = next;
    keepOn();
    if (isOther && sheet === 'out') guess(false);
    if (isOther && next.held.sheet === 'out') networks.weigh();
  }
  /** `isBack`: its entry in the history is gone, or goes with that of what lies under it. */
  function leaveAside(isBack = false) {
    if (!sideTable) return;
    guess(false);
    sideTable.dispose();
    [sideTable, side] = [null, null];
    keepOn();
    if (!isBack) wayBack.close();
    if (isWatching) { isWatching = false; if (session) serve(); }
    reviewer.rest(false);
    seeWhoIsThere();
    look();
  }
  const playFromHere = () => { const { review } = held, step = review?.steps[review.on ?? -1]; if (review && step && 'cards' in review.kept) goAside({ kept: review.kept, at: step.at, isThrown: !review.bill, points: pointsOf(review) }); };

  // ---- The real table, at which somebody tells what is played with real cards. It has its own address, so that a page that is loaded again comes back to it, and the phone's own way back
  // leads from there to this one.
  const THERE = '#tisch', screenOn = new ScreenOn();
  /** The phone does not go dark while somebody tells a game there, nor while the KI plays on by itself at the side table, or goes through earlier deals. */
  const keepOn = () => { if (real || side && goesOn(side) || isAuditing()) screenOn.touch(); else screenOn.stop(); };
  let table: RealTable | null = null;
  let there = $state.raw<Omit<RealHeld, 'ki' | 'back'> & { back: Omit<NonNullable<RealHeld['back']>, 'ki'> | null }>({ lifted: null, aside: null, sheet: null, more: 0, tips: [], tally: null, guess: null, canLook: false, back: null, earlier: null });
  const holdThere = (part: Partial<typeof there>) => { there = { ...there, ...part }; };
  const tips = new RealTips({ advise, status: () => networks.tips, isOn: () => real !== null && settings.realTips === true, counts: () => settings.tally, onChange: tips => holdThere({ tips }) });
  const countThere = (): Tally | null => (settings.tally && real ? table?.tally() ?? null : null);
  const realTable = () => table ??= new RealTable({ Real, rules: settings.rules, storage, evening: evening(), deals: dealsThere, now: () => Date.now(), onChange: next => {
    if (!real) return;
    // What only the screen knew of the last question is over with it.
    if (next.at !== real.at) holdThere({ lifted: null, aside: null });
    real = next;
    recountThere();
    if (next.newer) change({ waits: true });
    screenOn.touch();
    look();
  } });

  /** The deal that one looks back at there: the one whose bill lies on the table, or else the last one of which there is anything to be seen. */
  const lastThere = () => [...dealsThere.all(), table?.kept()].findLast(kept => kept && reviewerThere.has(kept)) ?? null;
  function lookedBackThere(review: Reviewed | null) {
    const { back } = there;
    holdThere({ back: review && { review, asked: back && isStill(back.review, review) ? back.asked : null, explains: back?.explains ?? false } });
  }
  const askThere = (part: Partial<NonNullable<typeof there.back>>) => { if (there.back) holdThere({ back: { ...there.back, ...part } }); };

  /** One sheet at a time, as at the other table. The phone's own way back closes the review, and stays at the real table. */
  function openThere(sheet: RealHeld['sheet'], more = 0, deal: RealKept | null = null) {
    const kept = sheet === 'review' ? deal ?? lastThere() : null, wasListed = Boolean(there.earlier), isListed = sheet === 'earlier' || deal !== null, isLeft = there.sheet === 'review' && sheet !== 'review';
    if (sheet === 'review' && (!kept || there.sheet === 'review')) return;
    note = '';
    if (sheet !== 'out') guess(false);
    if (sheet === 'price') evening().ask(false);
    if (sheet === 'menu' || sheet === 'out') networks.weigh();
    holdThere({ sheet, more, ...(sheet === 'menu' && { canLook: lastThere() !== null }), ...(!isListed && { earlier: null }) });
    if (isListed && !wasListed) { wayBack.open(() => openThere(null)); listThere.open(); }
    if (kept) { listThere.auditor.rest(true); wayBack.open(() => openThere(isListed ? 'earlier' : null)); reviewerThere.open(kept); }
    if (isLeft || wasListed && !isListed) wayBack.close(isListed ? 1 : 0);
    if (isLeft) reviewerThere.close();
    if (!isListed) listThere.auditor.halt();
    if (isLeft) { listThere.read(); listThere.auditor.rest(false); letKiGo(); }
  }
  function explainThere(explains: boolean) {
    askThere({ explains });
    if (explains) wayBack.open(() => askThere({ explains: false }));
    else wayBack.close();
  }

  /** To the real table, or back from it. */
  function goThere(isThere: boolean) {
    if (isThere === (real !== null)) return;
    const table = realTable();
    real = isThere ? table.state : null;
    // The deal here stands still before its sheet is closed or the side table goes, or a card would still be played.
    if (isThere) seeWhoIsThere();
    leaveAside(held.sheet === 'review');
    openSheet(null);
    openThere(null);
    holdThere({ lifted: null, aside: null, tally: countThere() });
    // Everybody's total stands under the bill there.
    evening().ask(false);
    table.open(isThere);
    keepOn();
    if (!isThere) tips.look(table);
    // The other window has this table, and there is nobody here any more to load a network for.
    if (session) serve(); else if (!isThere) letGo();
    look();
    if (isThere && location.hash !== THERE) history.pushState({ isThere }, '', THERE);
    else if (!isThere && location.hash === THERE) { if (history.state?.isThere) history.back(); else forgetThere(); }
  }
  /** The address is that of this table again, without a step in the history. */
  const forgetThere = () => history.replaceState(null, '', location.pathname + location.search);

  const onThere = {
    update: () => on.update(), get real() { return evening(); },
    tap: (card: number) => table?.tap(card), tell: (entry: Parameters<RealTable['tell']>[0]) => table?.tell(entry), nobody: () => table?.nobody(), back: () => table?.back(), deals: (place: Place) => table?.deals(place),
    change: (at: number | null, card?: number) => { holdThere({ sheet: null, aside: null }); table?.change(at, card); },
    own: (card: number) => { holdThere({ sheet: null, aside: null }); table?.changeOwn(card); },
    next: (writes: boolean) => { holdThere({ sheet: null }); table?.next(writes); },
    early: (isEarly: boolean) => { holdThere({ sheet: null, aside: null }); table?.early(isEarly); },
    finish: () => table?.finish(),
    lift: (lifted: number | null) => holdThere({ lifted }),
    aside: (aside: Aside | null) => holdThere({ aside }),
    sheet: openThere,
    past: { look: (step: number) => reviewerThere.show(step), go: (by: -1 | 1) => reviewerThere.go(by), ask: (asked: number | null) => askThere({ asked }), bring: () => networks.bring(), leave: () => networks.leave(), explain: explainThere },
    earlier: listThere.on,
    want: (index: number) => tips.want(index), guess, tally: keepCount,
    tips: (realTips: boolean) => { set({ realTips }); serve(realTips); look(); },
    leave: () => goThere(false),
  };

  let standing: ReturnType<typeof setTimeout>;
  /** The line says something for a moment. */
  function say(why: Held['why']) {
    change({ why });
    clearTimeout(standing);
    standing = setTimeout(() => change({ why: null }), WHY_STANDS);
  }
  /** Why a card or a game is closed. The engine knows no reason for a Tout by itself, but there are words for it. */
  const sayWhy = (move: number | null) => say(move === null ? { reason: 'tout', suit: null } as unknown as Why : session?.why(move) ?? null);

  function set(part: Partial<Settings>) {
    settings = { ...settings, ...part };
    // What could not be written is tried again with the next choice.
    unwritten = { ...unwritten, ...part };
    if (writeSettings(storage, unwritten)) unwritten = {};
  }

  /** You keep count of the cards from now on, here and at the real table, or do not any more. */
  function keepCount(tally: boolean) {
    set({ tally });
    recount();
    teller.drop();
  }
  /** The same settings may have been changed in another window, and there the real table goes on too. The sheet with all that is out goes with what it shows, or it would hold the game unseen. */
  function recount() {
    change({ tally: count(), does: doesNow(held.lifted) });
    if (!held.tally) teller.drop();
    if (held.sheet === 'out' && !held.tally) openSheet(null);
    sideTable?.recount();
    recountThere();
  }
  function recountThere() {
    holdThere({ tally: countThere() });
    if (there.sheet === 'out' && !(real && canCount(real, there))) onThere.sheet(null);
  }

  const on = {
    press, sheet: openSheet,
    pick: (game: number) => change({ ...pick(game, now!, held), why: null }),
    hurry: () => session?.hurry(),
    lift: (lifted: number | null) => { change({ lifted, does: doesNow(lifted), why: null }); teller.drop(); if (now && session) adviser.look(now, session, lifted); },
    play: (card: number) => session?.choose(card),
    closed: sayWhy,
    tout: (tout: boolean) => change({ tout, why: null }),
    pace: (pace: Settings['pace']) => set({ pace }),
    twice: (twice: boolean) => set({ twice }),
    cards: (cards: string) => { set({ cards }); loadCards(); },
    opponent: (opponent: Settings['opponent']) => { set({ opponent }); serve(opponent === 'gross'); },
    tips: (tips: Settings['tips']) => { set({ tips }); serve(tips !== 'aus'); },
    shares: (shares: boolean) => set({ shares }), tally: keepCount, guess,
    /** To the real table. Whoever comes there for the first time has been told what its tips load, and gets them. */
    there: () => { const isNew = settings.realTips === null; if (isNew) set({ realTips: true }); goThere(true); if (isNew) serve(true); },
    restart: () => { showLast(false); session?.restart(); openSheet(null); },
    update: async () => { note = await takeUpdate(() => location.reload()) ? '' : PAGE.otherWindows; },
    next: () => session?.next(),
    part: (part: number | null) => change({ part }),
    look: (step: number) => reviewer.show(step),
    go: (by: -1 | 1) => reviewer.go(by),
    ask: (asked: number | null) => change({ asked }),
    bring: () => networks.bring(),
    leave: () => networks.leave(),
    explain, again: playFromHere, watch: () => goAside(null), earlier: list.on,
    /** The evening with real cards, which has nothing to do with the one at this table and is only there once somebody has opened its sheet. */
    real: null as RealEvening | null,
  };

  /** The networks that these settings need. */
  function serve(isChosen = false) {
    networks.serve(isChosen);
    letCountingGo();
  }
  /** Without the large network nobody has a card counted out but whoever looks back at a deal, or has them all gone through. For him alone it may still be on its way. */
  const letCountingGo = () => { if (settings.opponent !== 'gross' && networks.tips.state === 'off' && held.sheet !== 'review' && there.sheet !== 'review' && !isAuditing()) reckoner.stop(); };
  const letGo = () => { networks.stop(); reckoner.stop(); };

  /** From the notice. The other window stops at once, if there is one. A version that does not start is replaced by the one that waits. */
  const again = async () => {
    store?.take();
    if (!await takeUpdate(() => location.reload())) location.reload();
  };

  function stopHere() {
    session?.dispose();
    leaveAside(held.sheet === 'review');
    adviser.drop();
    // Whatever is set in the other window, nothing is loaded here any more, unless somebody is at the real table in this one.
    session = null;
    if (!real) letGo();
    // The bill for a game with real cards needs none at this table: what is being told there stays, and the notice waits until its sheet is closed.
    if (held.sheet !== 'price') openSheet(null);
    trouble = { words: OTHER_WINDOW, button: PLAY_HERE };
  }

  function begin() {
    store = new Store(storage, { conflict: stopHere, warning: () => { saved = false; } });
    session = new TableSession(Deal, { players: [null, opponent, opponent, opponent], store, settings: () => settings, onChange: update, random: Math.random });
    trouble = null;
    update(session.state);
    // A record that a newer version has written is left alone until this page is one too.
    if (store.newer) change({ waits: true });
    seeWhoIsThere();
    serve();
    // Whoever was at the real table as the page was closed is there again. Somebody who has only been given its address is told first what it loads. If he plays here then, that
    // address must not stay, or the next step in the history, as at the end of a review, would lead him there unasked.
    if (location.hash !== THERE && !realTable().wasOpen) return;
    if (settings.realTips !== null) return goThere(true);
    if (location.hash === THERE) forgetThere();
    openSheet('help');
  }

  /** The pictures of the chosen cards, for the table now and for later without a connection. No other set is loaded. */
  function loadCards() {
    const chosen = setOf(settings.cards);
    keepAlso(filesOf(chosen));
    return loadSet(chosen);
  }

  onMount(() => {
    let left = false;
    // Nobody is told why but the checks.
    const failed = (error?: unknown) => { if (error) console.error(error); if (!left) trouble = { words: globalThis.WebAssembly ? PAGE.failed : PAGE.unable, button: PAGE.reload }; };
    let late = deadline(PATIENCE, () => { failed(); startOffline(); });
    // The cards that are chosen come beside the engine. The table waits a moment for them, or it would lie there with the drawn ones first: longer where
    // they are on the device and only have to be decoded, less on a first visit over a slow line. The game is stored for later once they are there, and
    // so is asked of the server only once; or where they take too long, without them.
    const chosen = loadCards(), moment = navigator.serviceWorker?.controller ? CARDS_STORED : CARDS_NEW;
    init().then(() => Promise.race([chosen, new Promise(done => setTimeout(done, moment))])).then(() => { if (!left) begin(); }).catch(failed).finally(async () => {
      clearInterval(late);
      late = deadline(PATIENCE, startOffline);
      await chosen;
      clearInterval(late);
      startOffline();
    });

    // Pictures that did not come are asked for again when they are on the device, and when the player or the connection comes back.
    const unwatch = watchOffline(({ saved, waits }: { saved: boolean; waits: boolean }) => { change({ waits: waits || Boolean(store?.newer || held.real?.newer) }); if (saved) loadCards(); });
    const away = () => { seeWhoIsThere(); networks.seen(); if (!document.hidden) { askAgain(); keepOn(); } };
    // A page that the browser kept while another was shown would go on with an evening that may have gone on elsewhere.
    const leave = () => { left = true; sideTable?.dispose(); session?.dispose(); adviser.drop(); tips.drop(); reviewer.close(); reviewerThere.close(); list.auditor.halt(); listThere.auditor.halt(); store?.close(); letGo(); on.real?.dispose(); table?.dispose(); screenOn.stop(); };
    // The phone's own way back, and forth.
    const moved = () => { if (session || real) goThere(location.hash === THERE); };
    const back = (event: PageTransitionEvent) => { if (event.persisted) location.reload(); };
    const changed = (event: StorageEvent) => {
      store?.changed(event);
      on.real?.changed(event);
      table?.changed(event);
      if (there.sheet === 'menu') holdThere({ canLook: lastThere() !== null });
      // A deal may have come to its end there, or somebody has looked at one.
      if (event.key === DEALS_KEY || event.key === null) list.read();
      if (event.key === REAL_DEALS_KEY || event.key === null) listThere.read();
      if (event.key === SETTINGS_KEY) { settings = readSettings(storage); recount(); loadCards(); if (session || real) serve(); }
      else if (session || real) networks.changed();
    };
    // Whatever did not come is asked for again as soon as there is a connection, and when the player comes back.
    const askAgain = () => { loadCards(); networks.retry(); };
    document.addEventListener('visibilitychange', away);
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', back);
    window.addEventListener('storage', changed);
    window.addEventListener('online', askAgain);
    window.addEventListener('popstate', moved);
    return () => {
      leave();
      clearInterval(late);
      clearTimeout(standing);
      teller.drop();
      wayBack.dispose();
      unwatch();
      document.removeEventListener('visibilitychange', away);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', back);
      window.removeEventListener('storage', changed);
      window.removeEventListener('online', askAgain);
      window.removeEventListener('popstate', moved);
    };
  });

  // Below, no blank stands between the game and the notice: until one of them is there, the page is empty, and index.html says that it loads.

  // Enter held down presses a button once, and the space bar does what a tap on the table does. T asks for a tip, G opens what stands behind it, and D all that is
  // still out. At the side table all of them do the same there.
  const LETTERS: Record<string, string> = { t: 'tip', g: 'more' };
  const isOut = ({ key, ctrlKey, altKey, metaKey, repeat }: KeyboardEvent) => key.toLowerCase() === 'd' && !(ctrlKey || altKey || metaKey || repeat);
  function key(event: KeyboardEvent) {
    if (heldPress(event)) event.preventDefault();
    if (real) { if (isOut(event) && !there.sheet && canCount(real, there)) { event.preventDefault(); onThere.sheet('out'); } return; }
    const { sheet } = side?.held ?? held, drawn = side ? pictureOf(side, settings) : picture, asks = side ? askedBy(side, settings) : picture?.ask?.id;
    const meant = event.ctrlKey || event.altKey || event.metaKey || event.repeat || sheet ? undefined : LETTERS[event.key.toLowerCase()];
    if (meant && asks === meant) { event.preventDefault(); return sideTable ? sideTable.press(meant) : press(meant); }
    if (isOut(event) && !sheet && drawn?.fields) { event.preventDefault(); return sideTable ? sideTable.sheet('out') : openSheet('out'); }
    if (event.key !== ' ' || event.target instanceof Element && event.target.closest('button, a, input, dialog')) return;
    event.preventDefault();
    if (!event.repeat) (sideTable ?? session)?.hurry();
  }
</script>

<svelte:window onkeydown={key} />

{#if real}<RealScreen state={real} held={{ ...there, ki: stands.tips, back: there.back && { ...there.back, ki: stands.review } }} {settings} ledger={held.real as Ledger} isPaid={settings.opponent === 'gross' || settings.tips !== 'aus' || !stands.costs} {canGuess} part={stands.review.part} waits={held.waits} {note} on={onThere} />{:else if side && sideTable}<SideScreen {side} {settings} network={stands.table} ki={stands.tips} guess={held.guess} {canGuess} part={stands.review.part} on={sideTable} onguess={guess} ondone={() => leaveAside()} />{:else if now && picture && hand}<Screen state={now} {held} {picture} {hand} {settings} network={stands.table} ki={held.sheet === 'review' ? stands.review : stands.tips} costs={stands.costs} {canGuess} part={stands.review.part} {saved} {note} {on} />{/if}{#if trouble && !real && held.sheet !== 'price'}<Notice words={trouble.words} button={trouble.button} onpress={again} />{/if}
