<script lang="ts">
  import { onMount } from 'svelte';
  import init, { Deal, price } from './wasm/schafkopf.js';
  import { FILES } from '../network/files.js';
  import { setOf } from './cards/sets.js';
  import { advise, kiName } from './lib/advise.js';
  import { Adviser } from './lib/adviser.js';
  import { deadline } from './lib/awake.js';
  import { filesOf, loadSet } from './lib/card-pictures.js';
  import { Deals } from './lib/deals.js';
  import { Networks } from './lib/networks.js';
  import { keepAlso, startOffline, takeUpdate, watchOffline } from './lib/offline.js';
  import { helped, opponents, strong } from './lib/players.js';
  import { heldPress, stillLifted } from './lib/press.js';
  import { RealEvening } from './lib/real.js';
  import { Reckoner } from './lib/reckoner.js';
  import { Reviewer } from './lib/review.js';
  import { moveOf, OFFERS, pick, show } from './lib/screen.js';
  import { TableSession } from './lib/session.js';
  import { readSettings, SETTINGS_KEY, writeSettings } from './lib/settings.js';
  import { Store } from './lib/store.js';
  import { WayBack } from './lib/way-back.js';
  import { OTHER_WINDOW, PAGE, PLAY_HERE } from './lib/words.de.js';
  import type { Advise, Held, Open, Reviewed, Settings, State, Tip, Why } from './lib/types';
  import Notice from './lib/Notice.svelte';
  import Screen from './lib/Screen.svelte';

  // Behind the screen: the start of the engine, the evening and where it is kept, the settings, and what only the screen knows (`held`). Every
  // change of these is a new picture, and every press on the picture leads back here.
  const PATIENCE = 60000, CARDS_STORED = 3000, CARDS_NEW = 400, WHY_STANDS = 2000;
  const isCard = (move: number) => move < 32;

  let storage: Storage | null = null;
  try { storage = window.localStorage; } catch { /* Refused by the browser: the evening is played, but not kept. */ }

  let settings = $state.raw<Settings>(readSettings(storage)), unwritten: Partial<Settings> = {};
  let now = $state.raw<State | null>(null);
  let held = $state.raw<Held>({ lifted: null, picked: null, tout: false, last: false, why: null, sheet: null, waits: false, tip: null, part: null, decided: false, review: null, asked: null, explains: false });
  let saved = $state(true), note = $state(''), trouble = $state.raw<{ words: string; button: string } | null>(null);
  let store: Store | null = null, session = $state.raw<TableSession | null>(null);

  // The network of the chosen opponents plays for the three once it is there, and until then and wherever it fails the engine's own player does.
  const networks = new Networks({ storage, base: document.baseURI, settings: () => settings, isHidden: () => document.hidden, onChange: () => { stands = allStand(); look(); } });
  /** How it stands with the network of the opponents, with the one for your tips, and with that same one for a deal that you look back at; and what that one costs. */
  const allStand = () => ({ table: networks.table, tips: networks.tips, review: networks.review, costs: networks.costs });
  let stands = $state.raw(allStand());
  const opponent = opponents(() => settings.opponent, { gross: strong(networks.large), klein: helped(networks.small) });

  // Your tips are what the strong opponents would do in your place, whoever yours are. The adviser is shown every picture, and all else that they hang on, and
  // tells of each change.
  const ki: Advise = (seen, how) => advise(asked => networks.large.answer(asked, how), seen);
  const adviser = new Adviser({ advise: ki, status: () => networks.tips, when: () => settings.tips, onChange: tell });
  const look = () => { if (now && session) adviser.look(now, session); reviewer.look(); };

  // A deal that is over is kept, and can be looked back at from its bill or from the table on which it was thrown in, where that ends again. The KI is asked as for a
  // tip, by what you knew then, and what the cards come to with open hands is counted out beside the page.
  const deals = new Deals(storage), reckoner = new Reckoner();
  const reviewer = new Reviewer({ advise: ki, status: () => networks.review, net: kiName(FILES.large), needs: () => networks.lookBack(true), reckoner, deals, onChange: lookedBack });
  const under = (): Open => (now?.bill ? 'bill' : null), wayBack = new WayBack();
  /** Another step, or more that is known of it. The card that you ask about goes with its step. */
  function lookedBack(review: Reviewed | null) {
    const isSame = review?.on === held.review?.on && review?.kept.cards.join() === held.review?.kept.cards.join();
    change({ review, asked: isSame ? held.asked : null });
  }

  let picture = $derived(now && show(now, held, settings));
  let hand = $derived(now && session && held.picked !== null ? session.sorted(held.picked) : now?.view);
  const change = (part: Partial<Held>) => { held = { ...held, ...part }; };

  /** The next picture of the evening. A game that was picked goes with the question, and the bill lays itself over the table. */
  function update(next: State) {
    const { stage, view, choices } = next, naming = view.phase === 'name' && choices.length > 0;
    const sheet = stage === 'bill' ? held.sheet ?? 'bill' : held.sheet === 'bill' || held.sheet === 'tricks' ? null : held.sheet, kept = session?.kept() ?? null;
    // What the line says for a moment stands its time where only a pause has ended, and is no longer true once somebody has moved.
    const why = now?.at === next.at ? held.why : null;
    if (kept && next.at !== now?.at) deals.add(kept);
    now = next;
    change({ lifted: stillLifted(held.lifted, { cards: view.hand, open: choices.filter(isCard) }), why, sheet, picked: naming ? held.picked : null, tout: naming && held.tout, part: stage === 'bill' ? held.part : null, decided: kept !== null && reviewer.has(kept) });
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

  /** Nothing goes on under a sheet. The bill holds the game by itself. Whoever has found the help needs no more offers of it. */
  function openSheet(sheet: Open) {
    const isLeft = held.sheet === 'review' && sheet !== 'review', kept = sheet === 'review' ? session?.kept() : null;
    if (sheet === 'review' && !kept) return;
    note = '';
    if (sheet === 'price') {
      on.real ??= new RealEvening({ price: told => price(settings.rules, told), storage, onChange: real => change({ real, waits: held.waits || real.newer }) });
      // Whoever comes back to it is not asked again what he left without an answer.
      on.real.ask(false);
    }
    // At another table one is as far away as in another app, and forgets a question for Kontra.
    if (sheet === 'price' || held.sheet === 'price') session?.hold('away', sheet === 'price');
    change({ sheet, explains: false });
    session?.hold('sheet', sheet !== null && sheet !== 'bill' && sheet !== 'tricks');
    // The phone's own way back closes the review and not the game. What that has needed is let go with it.
    if (kept) { wayBack.open(() => openSheet(under())); reviewer.open(kept); }
    if (isLeft) { wayBack.close(true); reviewer.close(); reckoner.stop(); networks.lookBack(false); }
    // Both say what the large network costs, unless it is on the device already.
    if (sheet === 'help' || sheet === 'settings') networks.weigh();
    if (sheet === 'help' && (settings.offered < OFFERS || settings.offeredIn !== null)) set({ offered: OFFERS, offeredIn: null });
  }

  /** The marks of the review are explained over it, or it is seen again. */
  function explain(explains: boolean) {
    change({ explains });
    if (explains) wayBack.open(() => change({ explains: false }));
    else wayBack.close();
  }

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

  const on = {
    press, sheet: openSheet,
    pick: (game: number) => change({ ...pick(game, now!, held), why: null }),
    hurry: () => session?.hurry(),
    lift: (lifted: number | null) => change({ lifted, why: null }),
    play: (card: number) => session?.choose(card),
    closed: sayWhy,
    tout: (tout: boolean) => change({ tout, why: null }),
    pace: (pace: Settings['pace']) => set({ pace }),
    twice: (twice: boolean) => set({ twice }),
    cards: (cards: string) => { set({ cards }); loadCards(); },
    opponent: (opponent: Settings['opponent']) => { set({ opponent }); networks.serve(opponent === 'gross'); },
    tips: (tips: Settings['tips']) => { set({ tips }); networks.serve(tips !== 'aus'); },
    shares: (shares: boolean) => set({ shares }),
    restart: () => { showLast(false); session?.restart(); openSheet(null); },
    update: async () => { note = await takeUpdate(() => location.reload()) ? '' : PAGE.otherWindows; },
    next: () => session?.next(),
    part: (part: number | null) => change({ part }),
    look: (step: number) => reviewer.show(step),
    go: (by: -1 | 1) => reviewer.go(by),
    ask: (asked: number | null) => change({ asked }),
    bring: () => networks.bring(),
    leave: () => networks.leave(),
    explain,
    /** The evening with real cards, which has nothing to do with the one at this table and is only there once somebody has opened its sheet. */
    real: null as RealEvening | null,
  };

  /** From the notice. The other window stops at once, if there is one. A version that does not start is replaced by the one that waits. */
  const again = async () => {
    store?.take();
    if (!await takeUpdate(() => location.reload())) location.reload();
  };

  function stopHere() {
    session?.dispose();
    adviser.drop();
    networks.stop();
    // Whatever is set in the other window, nothing is loaded here any more.
    session = null;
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
    session.hold('away', document.hidden);
    networks.serve();
  }

  /** The pictures of the chosen cards, for the table now and for later without a connection. No other set is loaded. */
  function loadCards() {
    const chosen = setOf(settings.cards);
    keepAlso(filesOf(chosen));
    return loadSet(chosen);
  }

  onMount(() => {
    let left = false;
    const failed = () => { if (!left) trouble = { words: globalThis.WebAssembly ? PAGE.failed : PAGE.unable, button: PAGE.reload }; };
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
    const away = () => { session?.hold('away', document.hidden); networks.seen(); if (!document.hidden) askAgain(); };
    // A page that the browser kept while another was shown would go on with an evening that may have gone on elsewhere.
    const leave = () => { left = true; session?.dispose(); adviser.drop(); reviewer.close(); reckoner.stop(); store?.close(); networks.stop(); on.real?.dispose(); };
    const back = (event: PageTransitionEvent) => { if (event.persisted) location.reload(); };
    const changed = (event: StorageEvent) => {
      store?.changed(event);
      on.real?.changed(event);
      if (event.key === SETTINGS_KEY) { settings = readSettings(storage); loadCards(); if (session) networks.serve(); }
      else if (session) networks.changed();
    };
    // Whatever did not come is asked for again as soon as there is a connection, and when the player comes back.
    const askAgain = () => { loadCards(); networks.retry(); };
    document.addEventListener('visibilitychange', away);
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', back);
    window.addEventListener('storage', changed);
    window.addEventListener('online', askAgain);
    return () => {
      leave();
      clearInterval(late);
      clearTimeout(standing);
      wayBack.dispose();
      unwatch();
      document.removeEventListener('visibilitychange', away);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', back);
      window.removeEventListener('storage', changed);
      window.removeEventListener('online', askAgain);
    };
  });

  // Below, no blank stands between the game and the notice: until one of them is there, the page is empty, and index.html says that it loads.

  // Enter held down presses a button once, and the space bar does what a tap on the table does. T asks for a tip, and G opens what stands behind it.
  const LETTERS: Record<string, string> = { t: 'tip', g: 'more' };
  function key(event: KeyboardEvent) {
    if (heldPress(event)) event.preventDefault();
    const meant = event.ctrlKey || event.altKey || event.metaKey || event.repeat || held.sheet ? undefined : LETTERS[event.key.toLowerCase()];
    if (meant && picture?.ask?.id === meant) { event.preventDefault(); return press(meant); }
    if (event.key !== ' ' || event.target instanceof Element && event.target.closest('button, a, input, dialog')) return;
    event.preventDefault();
    if (!event.repeat) session?.hurry();
  }
</script>

<svelte:window onkeydown={key} />

{#if now && picture && hand}<Screen state={now} {held} {picture} {hand} {settings} network={stands.table} ki={held.sheet === 'review' ? stands.review : stands.tips} costs={stands.costs} {saved} {note} {on} />{/if}{#if trouble && held.sheet !== 'price'}<Notice words={trouble.words} button={trouble.button} onpress={again} />{/if}
