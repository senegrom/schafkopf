/** The session with everything that can happen to it in any order: time passes, you act, tap, open sheets, leave the page and come back to it, load it
 * again or open it twice; the players answer at once, late, in the wrong order or not at all. So do the networks, the small one that plays for the others and
 * the large one that does too, or gives you tips, and whoever counts its cards out: they come and go, tips are switched on and off, and you ask for one at any time. After each step the rules
 * hold that must never break, and in the end the game still goes on. An evening's number is all its chance, so one that fails can be played again. */
import assert from 'node:assert/strict';
import { adviceFrom } from '../../src/lib/advise.js';
import { helped, strong } from '../../src/lib/players.js';
import { moveOf, show } from '../../src/lib/screen.js';
import { settled } from './clock.js';
import { assertSaved, chance, HELD, sitDown } from './evening.js';
import { MadeUpNetwork } from './made-up-network.js';
import { MadeUpReckoner } from './made-up-reckoner.js';
import { browser } from './storage.js';

const STEPS = 150, STEP = 50;
const PAUSES = { dealt: 600, say: 900, named: 1600, play: 700, full: 1400, thrown: 1800, sie: 3000 };
const FOLLOWS = {
  dealt: ['say', 'sie'], say: ['say', 'named', 'thrown'], named: ['named', 'play'], play: ['play', 'full', 'named'], full: ['play', 'bill'], sie: ['bill'],
  thrown: ['dealt'], bill: ['dealt'],
};
const isCard = move => move < 32, byNumber = (a, b) => a - b;
/** How much of a deal has been heard and seen. */
const told = ({ view }) => view.said.length + 4 * view.won.reduce((sum, won) => sum + won, 0) + (view.trick?.cards.filter(card => card !== null).length ?? 0);
const isQuestion = ({ view }) => ['kontra', 're'].includes(view.phase);
/** What a tip can be for: a card in a question for Kontra is no answer to it. */
const answers = state => (isQuestion(state) ? state.choices.filter(move => !isCard(move)) : state.choices);

/** Every move that is open can be made from what is drawn, and nothing else can. */
export function assertPlayable(state) {
  const { choices, view } = state, picture = show(state, HELD), all = JSON.stringify(picture);
  assert.doesNotMatch(all, /undefined|NaN|\[object/, all);
  const buttons = [picture.left, picture.right].filter(button => button && !button.faint).map(({ id }) => moveOf(id, state, HELD)).filter(move => move !== null);
  const games = view.phase === 'name' ? [0, 1, 2, 3, 9, 10, 11, 12].flatMap(picked => [false, true].map(tout => {
    const held = { ...HELD, picked, tout }, { right } = show(state, held);
    return right && !right.faint ? moveOf(right.id, state, held) : null;
  })).filter(move => move !== null) : [];
  assert.deepEqual([...new Set([...buttons, ...games, ...choices.filter(isCard)])].toSorted(byNumber), [...choices].toSorted(byNumber), `${state.stage}, ${view.phase}`);
  assert.equal(picture.wide, choices.some(move => !isCard(move)));
}

/** One evening. `seen` counts what has come up. */
export async function walk(clock, evening, seen, Deal) {
  const random = chance(evening * 7919), below = n => Math.floor(random() * n), pick = list => list[below(list.length)];
  const count = what => { seen[what] = (seen[what] ?? 0) + 1; };
  const site = browser({ isSlow: evening % 2 === 0 }), thinking = [], pages = [], pace = evening % 3 ? 'normal' : 'flott', factor = evening % 3 ? 1 : 0.5;
  /** The deals in which a tip was shown, by their cards. */
  const tipped = new Set();
  /** What broke a rule while a picture or a tip was told. Whoever tells it may be a promise that nobody waits for, so it is thrown after the step. */
  const wrong = [], held = look => (...given) => { try { look(...given); } catch (error) { wrong.push(error); } };

  /** Any of these moves, "Weiter" and "Nein" more often than not, so that games come about. */
  const any = open => (open.includes(32) && random() < 0.6 ? 32 : pick(open));
  const move = deal => {
    const { mask } = deal.question();
    return any([...mask.keys()].filter(n => mask[n]));
  };
  const quick = move, slow = (deal, signal) => new Promise((resolve, reject) => {
    assert.equal(signal.aborted, false, 'whoever is asked is waited for');
    thinking.push({ resolve, reject, signal, move: move(deal) });
  });
  const mixed = (deal, signal) => (random() < 0.5 ? quick(deal) : slow(deal, signal));
  /** The networks of the page play, the large or the small one, unless the simple opponents are chosen. */
  const network = ({ settings, network, small, reckoner }) => (deal, signal) => ({ gross: strong(adviceFrom({ network, reckoner })), klein: helped(small), einfach: quick })[settings.opponent](deal, signal);
  const players = [1, 2, 3].map(() => pick([quick, quick, mixed, slow, network, network]));

  /** Opens a window. Its first picture has nothing before it. */
  async function open() {
    const [large, small] = [1, 2].map(() => new MadeUpNetwork(pick(['ready', 'ready', 'ready', 'ready', 'loading', 'failed']), { isDeaf: evening % 4 === 0 }));
    const mine = { settings: { opponent: 'klein' }, network: large, small, reckoner: new MadeUpReckoner() };
    let page = null;
    page = await sitDown(clock, { site, players: [null, ...players.map(player => (player === network ? (deal, signal) => network(mine)(deal, signal) : player))], network: large, reckoner: mine.reckoner, random, pace, tips: pick(['aus', 'wunsch', 'wunsch', 'immer', 'immer', 'immer']), Deal,
      onChange: held(state => { if (page) watch(page, state); }), onTip: held(onTip) });
    Object.assign(page, { small, held: new Set(), running: 0, last: { state: page.state, at: 0, isCut: false, idle: 0 }, chosen: null, isRestarted: false, isOpen: true, wanted: null, may: new Set(), asks: { at: page.state.at, open: answers(page.state) }, waited: { at: 0, ms: 0 }, isUnwritten: false });
    mine.settings = page.settings;
    page.settings.opponent = 'klein';
    pages.push(page);
    serve(page);
    return page;
  }

  /** Every picture after that, as it comes. */
  function watch(page, state) {
    const { last } = page;
    const isSameDeal = state.deal === last.state.deal && told(state) >= told(last.state) && !page.isRestarted;
    if (!isSameDeal) {
      assert.deepEqual([state.stage, told(state)], ['dealt', 0]);
      if (!page.isRestarted) {
        assert.equal(state.deal, last.state.deal + 1);
        const paid = last.state.bill?.paid ?? [0, 0, 0, 0];
        assert.deepEqual(state.totals, last.state.totals.map((total, place) => total + paid[place]), 'paid once');
      }
    } else {
      const more = told(state) - told(last.state), isSame = state.stage === last.state.stage;
      assert.ok(more <= 1, 'one thing at a time');
      assert.ok(isSame || FOLLOWS[last.state.stage].includes(state.stage), `${last.state.stage} -> ${state.stage}`);
      assert.deepEqual(state.totals, last.state.totals);
      if (more) heard(page, state);
      else if (!isSame) assert.ok(last.isCut || page.running - last.at >= factor * PAUSES[last.state.stage], `${last.state.stage} had its time`);
    }
    if (state.at === last.state.at) assert.deepEqual(state.view, last.state.view, 'one position');
    else assert.ok(state.at > last.state.at, 'another position');
    check(state);
    if (answers(state).length) page.asks = { at: state.at, open: answers(state) };
    const isNew = !isSameDeal || state.stage !== last.state.stage || told(state) !== told(last.state);
    page.last = isNew ? { state, at: page.running, isCut: false, idle: 0 } : { ...last, state };
    page.isRestarted = false;
    count(state.stage);
  }

  /** Something was said or played: by you only what you chose or what was the only thing left, and by the others not before its time. */
  function heard(page, state) {
    const { last } = page, said = state.view.said.length > last.state.view.said.length ? state.view.said.at(-1) : null;
    const trick = state.stage === 'full' ? state.view.last : state.view.trick, before = last.state.view.trick?.cards ?? [null, null, null, null];
    const place = said ? said.place : trick.cards.findIndex((card, at) => card !== null && before[at] === null);
    if (said) count(said.word);
    if (place === 0) {
      // Your last card goes by itself, and so does "Weiter" once somebody has promised a Solo-Tout: nobody can go higher.
      const isForced = said ? said.word === 'weiter' && last.state.view.promised === 9 : last.state.view.hand.length === 1;
      if (!isForced) assert.ok(page.chosen !== null, 'nobody speaks or plays for you');
      if (!isForced && !said) assert.equal(trick.cards[0], page.chosen);
      page.chosen = null;
    } else {
      if (page.chosen !== null && said) count('kept back');
      if (said) page.chosen = null;
      assert.ok(last.isCut || page.running - last.at >= factor * PAUSES[last.state.stage], `${last.state.stage} had its time before place ${place} came`);
    }
  }

  /** What holds of every single picture. */
  function check(state) {
    const { stage, view, choices, window, bill, anew, totals } = state;
    assertPlayable(state);
    assert.deepEqual([anew, totals.reduce((sum, total) => sum + total, 0)], [false, 0]);
    assert.equal(bill !== null, stage === 'bill');
    if (window !== null) assert.ok(isQuestion(state) && choices.includes(57) && !choices.some(isCard) && window > 0 && window <= 6000, `${window} ms for ${choices}`);
    if (choices.length) assert.ok(!['dealt', 'thrown', 'sie', 'bill'].includes(stage));
    if (stage === 'full' || stage === 'thrown' || stage === 'bill') assert.equal(view.trick, null);
    if (stage === 'thrown') assert.equal(view.game, null);
  }

  // ---- The tips.

  /** The questions for a tip that this page waits for. */
  const asked = page => [...page.network.left, ...page.reckoner.left].filter(({ rank, signal }) => rank === 1 && !signal.aborted);

  /** What is told of a tip is for the position on the screen. One that is there says what can be done, and is kept with the deal. */
  function onTip(tip, page) {
    if (!tip) return;
    // While the last trick lies there nothing may be chosen, and the tip comes all the same.
    const { state } = page, { advice, game, facts, hand } = tip, isCovered = page.asks?.at === state.at && !answers(state).length, open = isCovered ? page.asks.open : answers(state);
    assert.ok(page.isOpen !== false && !page.told.length, 'nobody is told who does not play here any more');
    assert.equal(tip.at, state.at, 'for this position');
    if (tip.missing === 'passed') assert.equal(state.view.phase, 'name');
    if (tip.state !== 'there') { count(`tip ${tip.missing ?? tip.state}`); return; }
    count('tip there');
    if (page.isOwner) tipped.add(page.saved.cards.join());
    page.isUnwritten = Boolean(page.held?.has('away'));
    assert.deepEqual([Boolean(game), Boolean(facts), Boolean(hand)], [advice.move === 33, advice.move < 32, advice.move >= 32]);
    for (const { move, shares, by, alone } of game ? [advice, game] : [advice]) {
      assert.deepEqual([shares.some(share => share.move === move), shares[0].move], [true, alone]);
      assert.ok(Math.abs(shares.reduce((sum, { part }) => sum + part, 0) - 1) < 1e-9);
      assert.equal(by === 'ki', move === alone);
      if (by !== 'ki') { count('counted out'); assert.ok(move < 32 && state.view.won.reduce((sum, won) => sum + won, 0) > 1, 'nothing but counting puts another card in place of the network\'s'); }
    }
    assert.ok(tip.second === null || tip.second === advice.shares[1].move && advice.by === 'ki');
    assert.deepEqual(advice.shares.map(({ move }) => move).toSorted(byNumber), open.toSorted(byNumber));
    if (isCovered) count('tip over the last trick');
  }

  /** So long the time for Kontra has stood in this position for a tip that nobody has asked for. */
  const waited = ({ state, waited }) => (waited.at === state.at ? waited.ms : 0);

  /** What holds of help after every step. */
  function assertHelp(page) {
    const { state, tip, settings: { tips }, held, network: { status } } = page, out = asked(page), open = answers(state), isWanted = page.wanted === state.at;
    if (tips === 'aus') return assert.deepEqual([tip, out.length, state.stands && !held.size], [null, 0, false]);
    assert.equal(tip.at, state.at, 'a tip is for what is on the screen');
    assert.ok(out.length <= 1 && (!out.length || tip.state !== 'there'), 'one question at a time, and none for a tip that is there');
    if (tips === 'immer') page.may.add(state.at);
    if (out.length) assert.ok(isWanted || page.may.has(state.at), 'nothing is asked before you ask');
    if (open.length < 2 && !held.has('last')) assert.deepEqual([tip.state, tip.missing, out.length], ['none', open.length ? 'single' : 'turn', 0]);
    if (open.length > 1 && tips === 'immer' && status.state === 'ready') assert.ok(tip.state === 'there' || out.length || tip.missing, 'it comes by itself');
    if (open.length > 1 && tip.missing) assert.ok(status.state === 'ready' || tip.missing === status.state, `${tip.missing} while the network is ${status.state}`);
    // Your time stands from your wish to your answer, and waits a moment for a tip that comes by itself, but for nothing else.
    if (state.window === null) assert.equal(state.stands, false);
    else if (held.size || isWanted) assert.ok(state.stands);
    else if (state.stands) assert.ok(out.length && waited(page) < 1000, `it has waited for ${waited(page)} ms`);
    return undefined;
  }

  /** What the settings of the page need of its networks: the large one for tips and for the strong opponents, and the small one for those in the middle. */
  function serve({ settings: { tips, opponent }, network, small }) {
    for (const [one, isNeeded] of [[network, tips !== 'aus' || opponent === 'gross'], [small, opponent === 'klein']]) {
      if (!isNeeded) one.stand('off');
      else if (one.status.state === 'off') one.stand('loading', 0);
    }
  }

  const alive = () => pages.filter(page => page.isOpen && !page.told.includes('conflict'));
  /** The questions that wait for an answer of either network, or of whoever counts. */
  const waiting = ({ network, small, reckoner }) => [...network.left, ...small.left, ...reckoner.left];
  /** Counting leaves the network's first card, or it plays any other. */
  const counted = ({ order: [first, second = null, ...others] }) => (random() < 0.5 ? { card: first, second: pick([second, null]) } : { card: pick([second ?? first, ...others]), second: null });
  /** Nobody is waited for, neither you nor one of the others. */
  const isIdle = page => !page.state.choices.length && !page.held.size && page.state.stage !== 'bill'
    && ![...thinking, ...waiting(page).filter(({ rank }) => rank === 0)].some(({ signal }) => !signal.aborted);
  const acts = {
    async time(page, ms = pick(page.state.window !== null && asked(page).length ? [1500, 7400, 7400] : [50, 300, 700, 1500, 6200])) {
      // The time of a held game stands still. Several windows live by one clock.
      for (let passed = 0; passed < ms; passed += STEP) {
        const before = alive().map(other => ({ other, state: other.state, isIdle: isIdle(other) }));
        for (const other of alive()) {
          if (other.held.size) continue;
          other.running += STEP;
          const { window, stands, at } = other.state;
          if (window !== null && stands && other.wanted !== at) other.waited = { at, ms: waited(other) + STEP };
        }
        // Where no timer goes off nothing else can happen.
        if (clock.pass(STEP)) await settled();
        for (const { other, state, isIdle } of before) {
          if (other.told.length) continue;
          if (state.window !== null && other.state.at !== state.at) {
            count('silence');
            assert.notEqual(other.wanted, state.at, 'whoever looks at a tip has all the time');
          }
          // No picture stands longer than its time, whatever is asked for a tip.
          if (isIdle && other.state.at === state.at && other.state.stage === state.stage) other.last.idle += STEP;
          assert.ok(other.last.idle <= (factor * PAUSES[other.state.stage] || 0), `${other.state.stage} stands for ${other.last.idle} ms`);
        }
      }
    },
    choose(page) {
      const { choices, window } = page.state;
      if (!choices.length || (window !== null && random() < 0.3)) return;
      const follows = page.tip?.state === 'there' && random() < 0.5, choice = follows ? page.tip.advice.move : pick(choices), { phase } = page.state.view;
      if (follows) count('tip followed');
      assert.ok(choices.includes(choice), 'a tip can be followed');
      page.last.isCut = true;
      // A no to Kontra or Re is heard by nobody, and one to the late Tout lets the card go that was chosen before it.
      if (choice !== 32 || phase === 'say') page.chosen = choice;
      else if (phase !== 'tout') page.chosen = null;
      page.session.choose(choice);
    },
    hurry(page) {
      if (!page.held.size && page.state.window === null) page.last.isCut = true;
      page.session.hurry();
    },
    hold(page) {
      const isOut = asked(page).length > 0, reason = pick(isOut ? ['sheet', 'last', 'last', 'away', 'away'] : ['sheet', 'last', 'away']), on = !page.held.has(reason) && random() < (isOut ? 0.9 : 0.5);
      if (on) page.held.add(reason); else page.held.delete(reason);
      if (on && reason === 'away' && isOut) count('sleep');
      page.session.hold(reason, on);
    },
    release(page) {
      const reasons = [...page.held];
      page.held.clear();
      for (const reason of reasons) page.session.hold(reason, false);
    },
    answer() {
      const tips = alive().flatMap(asked), all = [...thinking, ...pages.flatMap(waiting)];
      if (!all.length) return;
      const one = pick(tips.length && random() < 0.5 ? tips : all), { signal } = one, hasFailed = random() < 0.15;
      if (signal.aborted) count('late answer');
      else if (alive().some(page => page.held.size)) count('held answer');
      if (hasFailed) count('failed answer');
      if (one.order) {
        if (hasFailed) one.fail(pick(['late', 'failed'])); else one.say(counted(one));
        return;
      }
      if (one.say) {
        const favourite = any(one.open);
        if (hasFailed) one.fail(pick(['late', 'late', new Error('lost')])); else one.say({ [favourite]: .7, [pick(one.open)]: .1 + .2 * random() });
        return;
      }
      thinking.splice(thinking.indexOf(one), 1);
      if (hasFailed) one.reject(new Error('lost')); else one.resolve(one.move);
    },
    next(page) { page.session.next(); },
    restart(page) {
      if (random() > (asked(page).length ? 0.5 : 0.1)) return;
      count('restart');
      page.isRestarted = true;
      page.chosen = null;
      page.session.restart();
    },
    async reload(page) {
      if (random() > (asked(page).length ? 0.5 : 0.2)) return;
      count('reload');
      const { state } = page;
      page.close();
      page.isOpen = false;
      const again = await open();
      if (page.isOwner) assert.deepEqual([again.state.view, again.state.totals, again.state.deal], [state.view, state.totals, state.deal]);
    },
    async window(page) {
      if (random() > (asked(page).length ? 1 : 0.3) || alive().length > 1) return;
      count('two windows');
      await open();
    },
    news() { site.deliver(); },
    want(page) {
      const { state, tip } = page;
      if (tip && tip.state !== 'there' && answers(state).length > 1) {
        page.wanted = state.at;
        count('wish');
      }
      page.adviser.want();
    },
    tips(page) {
      const tips = pick(asked(page).length ? ['aus', 'aus', 'wunsch', 'immer'] : ['aus', 'wunsch', 'wunsch', 'immer', 'immer', 'immer']);
      if (tips === 'aus') page.wanted = null;
      page.set({ tips });
      serve(page);
    },
    opponents(page) {
      const { settings: { opponent } } = page, [question] = asked(page);
      page.settings.opponent = pick(['gross', 'klein', 'einfach'].filter(other => other !== opponent));
      serve(page);
      page.look();
      if (!question) return;
      count('other opponents');
      assert.ok(asked(page).includes(question), 'your tip needs its network, whoever the opponents are');
    },
    network(page) {
      const network = pick([page.network, page.small]), { state, part } = network.status, before = asked(page)[0];
      if (state === 'loading') network.stand(...pick([['ready'], ['ready'], ['ready'], ['loading', Math.min(.99, part + .2)], ['failed']]));
      else if (state === 'failed') network.stand('loading', 0);
      else if (state === 'ready' && random() < 0.1) network.stand('failed');
      if (before && network === page.small) assert.equal(asked(page)[0], before, 'a tip has nothing to do with the small network');
    },
  };
  const OFTEN = [...Array(6).fill('time'), ...Array(5).fill('choose'), ...Array(5).fill('answer'), 'hurry', 'hold', 'hold', 'release', 'release', 'next', 'restart', 'reload', 'window', 'news', 'want', 'want', 'tips', 'opponents', 'network', 'network'];

  /** What may happen while a tip is on its way, which it is seldom, and most seldom while the time for Kontra runs. */
  const MEANWHILE = ['time', 'time', 'time', 'choose', 'answer', 'answer', 'hold', 'hold', 'restart', 'reload', 'window', 'window', 'tips', 'opponents', 'network'];
  const RUNNING = [...MEANWHILE, ...Array(12).fill('time')];

  await open();
  for (let step = 0; step < STEPS; step += 1) {
    let page = pick(alive());
    // "Hier weiterspielen", where the last window was stopped by one that is closed by now.
    page ??= await open();
    const isOut = asked(page).length > 0 && random() < 0.7, act = pick(!isOut ? OFTEN : page.state.window === null ? MEANWHILE : RUNNING), before = alive().map(other => ({ other, state: other.state, isHeld: other.held.size > 0, question: asked(other)[0] }));
    await acts[act](page);
    await settled();
    if (wrong.length) throw wrong[0];
    for (const { other, state, isHeld, question } of before) {
      if (isHeld && other.isOpen && other.held.size && ['time', 'answer', 'hurry', 'news', 'want', 'network'].includes(act)) assert.deepEqual([other.state.at, other.state.stage], [state.at, state.stage], `${act} moves nothing while the game is held`);
      if (question && !question.isAnswered && (!other.isOpen || other.told.length || other.state.at !== state.at || other.settings.tips === 'aus')) {
        count(`taken back: ${other.told.length ? 'conflict' : act}`);
        assert.equal(question.signal.aborted, true, 'nobody waits for what is over');
      }
      if (!other.isOpen || other.told.length) assert.equal(other.tip, null);
    }
    for (const other of alive()) {
      assertHelp(other);
      if (!other.isOwner) continue;
      assertSaved(other, other.state);
      const { saved } = other;
      if (saved.tipped) assert.ok(tipped.has(saved.cards.join()), 'a tip was shown in this deal');
      else if (other.tip?.state === 'there') assert.ok(other.isUnwritten, 'that a tip was shown is kept, once somebody has seen it');
    }
    if (pages.some(other => other.told.length)) count('conflict');
    assert.ok(pages.every(other => other.told.length <= 1), 'told once');
    // One for the session while nothing holds it, and two of the adviser's while a question is out.
    assert.ok(clock.timers <= alive().reduce((sum, other) => sum + (other.held.size || other.state.stands ? 0 : 1) + 2 * asked(other).length, 0), 'one timer a window, and none while it is held');
  }

  // Whatever has happened, whoever plays on comes to a bill and to the next deal.
  site.deliver();
  for (const page of alive().slice(1)) { page.close(); page.isOpen = false; }
  const page = alive()[0] ?? await open();
  acts.release(page);
  const { deal } = page.state;
  for (let step = 0; page.state.deal < deal + 2; step += 1) {
    assert.ok(step < 2000, `it goes on from ${page.state.stage}, ${page.state.view.phase}`);
    for (const { resolve, move: answer } of thinking.splice(0)) resolve(answer);
    for (const question of waiting(page)) question.say(question.order ? counted(question) : { [any(question.open)]: 1 });
    await settled();
    await acts.time(page, 3200);
    if (page.state.choices.length) acts.choose(page);
    if (page.state.stage === 'bill') page.session.next();
    await settled();
    if (wrong.length) throw wrong[0];
  }
  page.close();
}
