/** Why the KI does so: which rule is named and when, that it is the network's own in that very position, and that its sentence is so wherever it is said. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { reasonFor } from '../src/lib/reasons.js';
import { RULES } from '../src/lib/settings.js';
import { because } from '../src/lib/words.de.js';
import { card } from './fixtures/cards.js';
import { Deal } from './fixtures/engine.js';
import { chance } from './fixtures/evening.js';
import { dealAt } from './fixtures/position.js';
import { assertSo } from './fixtures/so.js';

const PASS = 32, PLAY = 33, MOVES = { Weiter: PASS, Nein: PASS, Spiele: PLAY, 'Ruf E': 34, 'Ruf G': 35, 'Ruf S': 36, Wenz: 37, 'Solo H': 45, 'Solo S': 46, Kontra: 57 };
const moveOf = name => MOVES[name] ?? card(name), openIn = ({ mask }) => [...mask.keys()].filter(move => mask[move]);
/** What the network says if it is so much for these moves, and for no other that is open. */
function advised(open, parts) {
  const shares = open.map(move => ({ move, part: parts.get(move) ?? 0 })).sort((a, b) => b.part - a.part), [{ move }] = shares;
  return { move, shares, by: 'ki', alone: move };
}
/** What is said in this position (fixtures/position.js) if the network is so much for these moves, in hundredths: "HA 60, HK 40". `game` is what it would name
 * after a yes, and `more` goes into its advice. */
function said(position, says, { game = null, ...more } = {}) {
  const deal = dealAt(position), asked = deal.question(), open = openIn(asked), named = game && moveOf(game);
  const parts = new Map(says.split(', ').map(one => { const at = one.lastIndexOf(' '); return [moveOf(one.slice(0, at)), Number(one.slice(at + 1)) / 100]; }));
  assert.ok([...parts.keys()].every(move => open.includes(move)), `${says} is not open in ${JSON.stringify(position)}`);
  const advice = { ...advised(open, parts), ...more }, reason = reasonFor(deal.view(), asked, { advice, game: named && advised([named], new Map([[named, 1]])) });
  const words = reason && assertSo(reason, advice.move, deal, named).replace(/^Warum: /, '');
  deal.free();
  return words;
}

// You are the last to play and have the called Sau. Resi plays, and has the trick with the Gras-Ober; or Toni plays, and has trumped a Gras, of which you have none.
const RESI_LEADS = { seat: 4, plays: 1, game: 'G', hand: 'EO HU H9 GA G7 EK S10 S8', played: 'GO H8 H7' }, TONI_TRUMPS = { seat: 4, plays: 3, game: 'E', hand: 'EA E9 S10 S8 HU H7 SU HK', played: 'G9 GK H9' };
// Sepp plays, and has the trick with his Gras-Sau. You are the last again, against him, and have no Gras.
const SEPP_TAKES = { seat: 4, plays: 2, game: 'E', hand: 'HA HU H8 E9 EK S9 S8 SK', played: 'GK GA G9' };
/** You have taken the first trick with a Sau, and lead. */
const YOU_PLAY = { seat: 2, plays: 2, game: 'E', hand: 'GO HO EU SU H10 H7 SA E9', played: 'S8 SA S7 SK' };
/** After three rounds of trumps nobody has one but you. */
const ALL_OUT = { seat: 1, plays: 1, game: 'G', hand: 'EO GO HO EU H9 H8 G9 SA', played: 'EO H7 HK SU GO SO HU H10 HO GU HA E7' };
const SOLO = { seat: 1, plays: 2, game: 'H-Solo', hand: 'HO SU EA E9 GK G8 S10 S7' }, WENZ = { seat: 1, plays: 2, game: 'Wenz', hand: 'GA G9 EK E8 H10 H7 S9 SO' };
/** Sepp plays, and you lead to the second trick. */
const SOUGHT = { seat: 3, plays: 1, game: 'E', hand: 'EU H7 E9 E8 GK G7 SA S10', played: 'H9 H8 EU HK' };
/** Sepp plays alone, and leads the highest trump. */
const ONE_ALONE = { seat: 3, plays: 1, game: 'G-Solo', hand: 'G10 G7 EK E9 SA S8 H10 HK', played: 'EO G9' };
const DRAWS = 'Warum Trumpf: Wer spielt, zieht ihn, sonst wird ihm die Farbe gestochen.', PLAIN = 'Warum Farbe: Wer nicht spielt, kommt nicht mit Trumpf raus.', SEEKS = 'Wer nicht spielt, sucht die Sau.', AND_SHOWS = `${SEEKS} Dann zeigt sich, wer mitspielt.`;
const THEIRS = 'Der Stich ist den Gegnern sicher, also keine Augen dazu.', SMEARS = 'Der Stich ist euch sicher, also wird geschmiert.', SAU = 'Im Wenz geht über eine Sau nur ein Unter.';
const speaks = (hand, more) => ({ seat: 1, asks: 'say', hand, ...more }), names = hand => ({ seat: 1, asks: 'name', hand }), kontra = (hand, more) => ({ seat: 4, plays: 1, game: 'E', asks: 'kontra', hand, ...more });

test('whoever looks back at another move than that of the KI hears of no rule that his own keeps as well, but of the next one that it breaks', () => {
  const back = (position, parts, instead) => {
    const deal = dealAt(position), asked = deal.question(), advice = advised(openIn(asked), new Map(Object.entries(parts).map(([name, part]) => [moveOf(name), part])));
    const reason = reasonFor(deal.view(), asked, { advice, game: null }, instead && moveOf(instead));
    deal.free();
    return reason && because(reason);
  };
  // You play and lead: another trump draws as well, and a plain card does not.
  assert.deepEqual([null, 'H7', 'SU', 'E9'].map(instead => back(YOU_PLAY, { H7: .6, SU: .35, E9: .05 }, instead)), [DRAWS, DRAWS, null, DRAWS]);
  // The trick is surely theirs, and the Unter would give them two Augen.
  const lost = { seat: 3, plays: 1, game: 'E', hand: 'HU H7 E9 E8 GK G7 SA S10', played: 'EO H8' };
  assert.deepEqual([null, 'H7', 'HU'].map(instead => back(lost, { H7: .98, HU: .02 }, instead)), Array(3).fill(`Warum: ${THEIRS}`));
  // With a hand to play, "Weiter" keeps no rule that speaks for playing.
  assert.equal(back(speaks('EO SO GU HU H9 H7 EA S8'), { Spiele: 1 }, 'Weiter'), back(speaks('EO SO GU HU H9 H7 EA S8'), { Spiele: 1 }, null));
});

test('each rule is named by its sentence where the network keeps to it', () => {
  assert.equal(said(YOU_PLAY, 'H7 60, SU 35, E9 5'), DRAWS);
  assert.equal(said({ seat: 1, plays: 1, game: 'Wenz', hand: 'EU SA S10 SK GA G10 E9 E8' }, 'EU 100'), DRAWS, 'the highest Unter of a Wenz draws alone');
  assert.equal(said({ seat: 1, plays: 3, game: 'G', hand: 'EO HA H9 H8 GA E10 E7 SK' }, 'H8 100'), 'Warum Trumpf: Wer mitspielt, zieht auch, sonst wird euch die Farbe gestochen.');
  assert.equal(said(ALL_OUT, 'SA 99, EU 1'), 'Die Gegner haben keinen Trumpf mehr, jetzt kommt Farbe.');
  assert.equal(said(SOUGHT, 'E9 70, E8 25, SA 5'), AND_SHOWS);
  assert.deepEqual([said({ seat: 1, plays: 3, game: 'G', hand: 'HO EU H10 H8 EK E8 S9 SA' }, 'SA 92, H8 8'), said(SOLO, 'GK 100')], [PLAIN, PLAIN]);
  assert.equal(said(WENZ, 'GA 97, E8 3'), SAU);
  assert.equal(said(RESI_LEADS, 'H9 90, HU 8, EO 2'), 'Den Stich hat Resi, und ihr gehört zusammen.');
  assert.equal(said(TONI_TRUMPS, 'S10 100'), SMEARS);
  assert.equal(said({ seat: 3, plays: 1, game: 'E', hand: 'HU H7 E9 E8 GK G7 SA S10', played: 'EO H8' }, 'H7 98, HU 2'), THEIRS);
  assert.equal(said(SEPP_TAKES, 'HU 60, H8 39, E9 1'), '15 Augen liegen schon da, und nach dir kommt keiner mehr.');
  assert.equal(said(SEPP_TAKES, 'HA 100'), 'Nach dir kommt keiner mehr, da ist die Herz-Sau sicher daheim.');
  assert.deepEqual(['EU H9 H7 EA E8 GK S10 S9', 'EO H10 HK H8 E10 E8 GA SA', 'HA H10 HK H9 H8 EA E8 GK'].map(hand => said(speaks(hand), 'Weiter 100')), ['Für ein Spiel fehlen dir Trümpfe.', ...Array(2).fill('Für ein Spiel fehlen dir hohe Trümpfe.')]);
  assert.deepEqual(['spiele', 'spiele spiele spiele'].map(before => said(speaks('EO GU HK H9 H7 EA E9 S8', { seat: 2, said: before }), 'Weiter 100')), ['Für einen Wenz fehlen dir Unter, für ein Solo Trümpfe.', 'Für ein Solo fehlen dir Trümpfe.']);
  assert.deepEqual([['EO HO EU SU HA H8 G9 S7', 'Ruf G'], ['EO GO HO EU SA S10 SK S8', 'Solo S']].map(([hand, game]) => said(speaks(hand), 'Spiele 100', { game })), ['Rufspiel', 'Solo'].map(game => `Das ist Trumpf genug für ein ${game}.`));
  assert.deepEqual([said(names('EO HO GU HA H8 G10 S9 S7'), 'Ruf G 96, Ruf S 4'), said(names('GO HK H8 EK E9 S9 S8 S7'), 'Ruf E 100')], ['Von Gras hast du nur 1 Karte, da bist du schnell frei.', 'Von Eichel hast du nur 2 Karten, da bist du schnell frei.']);
  assert.deepEqual([said(names('EO GU SU HK H9 H7 S10 E7'), 'Ruf S 95, Ruf E 5'), said(names('EO HO EU H9 H8 EK G9 S8'), 'Ruf E 100')], ['Bei der gerufenen Sau ist deine Schellen-Zehn gut aufgehoben.', 'Bei der gerufenen Sau ist dein Eichel-König gut aufgehoben.']);
  assert.deepEqual([said(kontra('EO GO HO EU GU H9 S8 S7'), 'Kontra 97, Nein 3'), said(kontra('EU GU HU EA E9 GK G9 S8', { plays: 2, game: 'Wenz' }), 'Kontra 100')], ['Resi', 'Sepp'].map(who => `Deine hohen Trümpfe fehlen ${who}.`));
  assert.equal(said(kontra('SO H9 H7 E10 EK GK S8 S7'), 'Nein 100'), 'Für ein Kontra fehlen dir sichere Trumpfstiche.');
});

test('whoever is alone against you is named, and of several opponents none', () => {
  assert.deepEqual([said(ONE_ALONE, 'G7 98, G10 2'), said({ ...ONE_ALONE, game: 'Wenz', played: 'EU G9' }, 'E9 98, SA 2')], Array(2).fill('Den Stich hat Sepp sicher, also keine Augen dazu.'));
  // You play alone yourself, and cannot take the Eichel-Ober.
  assert.equal(said({ seat: 2, plays: 2, game: 'G-Solo', hand: 'GO HO SO EU GU GA G7 S9', played: 'EO' }, 'G7 100'), THEIRS);
});

test('in a Tout nothing is said of Augen, of which none counts there', () => {
  // Resi plays alone and has led Schellen, and you are the last. She has the trick, or Sepp has it; and of Schellen you have none, or once you have.
  const theirs = { seat: 4, plays: 1, hand: 'G10 G7 EK E9 EA H8 H10 HK', played: 'SA S7 SK' }, ours = { seat: 4, plays: 1, hand: 'S10 SK EA E9 H10 H9 G7 EK', played: 'S9 SA S7' }, away = { ...ours, hand: 'G7 EK E9 EA H8 H10 HK H9' };
  const told = [[ONE_ALONE, 'G7 98, G10 2'], [ours, 'S10 100'], [theirs, 'G7 95, H8 5'], [theirs, 'G10 100'], [away, 'H8 100'], [SOLO, 'S10 100']], sayIn = game => told.map(([position, says]) => said({ ...position, game }, says));
  const OURS = 'Den Stich hat Sepp, und ihr gehört zusammen.';
  assert.deepEqual(sayIn('G-Solo'), ['Den Stich hat Sepp sicher, also keine Augen dazu.', SMEARS, '15 Augen liegen schon da, und nach dir kommt keiner mehr.', 'Nach dir kommt keiner mehr, da ist die Gras-Zehn sicher daheim.', OURS, PLAIN]);
  assert.deepEqual(sayIn('G-Solo-Tout'), [null, null, null, null, OURS, PLAIN]);
  assert.equal(said({ ...WENZ, game: 'Wenz-Tout' }, 'GA 97, E8 3'), SAU);
});

test('that the partner shows is only said to whoever cannot know him yet', () => {
  const says = 'E9 70, E8 25, SA 5';
  // The other one who is against Sepp says Kontra; or you do, and then Toni says Re, who has the Sau. Neither your own Kontra nor a Re by Sepp tells who has her.
  assert.deepEqual([{ kontra: 4 }, { kontra: 3, re: 2 }].map(more => said({ ...SOUGHT, ...more }, says)), [SEEKS, SEEKS]);
  assert.deepEqual([{ kontra: 3 }, { kontra: 3, re: 1 }].map(more => said({ ...SOUGHT, ...more }, says)), [AND_SHOWS, AND_SHOWS]);
});

test('nobody is told why he leads no trump once it is the last, or one of his last two cards, nor of an Unter that Resi cannot have any more', () => {
  // A trump and two plain cards, while others have trumps as well; a trump and one plain card; and the last trump of all.
  assert.equal(said({ seat: 4, plays: 3, game: 'E-Solo', hand: 'E7 E10 HK SA EU G8 HO HA', played: 'G9 GA G10 G8 H10 E8 HK H8 GO E7 SU EK EO E10 GU H9 SO HO GK S10' }, 'SA 99, HA 1'), PLAIN);
  assert.equal(said({ seat: 1, plays: 3, game: 'E', kontra: 1, hand: 'EO G10 H8 SA GO GA S9 SO', played: 'H8 HK HU EU G7 GA G8 H10 S8 E10 SA S7 GO GK HA H9 S9 S10 SK SU E7 SO EA E9' }, 'G10 100'), null);
  assert.equal(said({ seat: 4, plays: 3, game: 'E', hand: 'GU HO HK S9 G7 H8 SO SK', played: 'S7 S8 SA S9 H7 GU GO SU H9 HA EO H8 HU SO H10 G10 HO G8 GK EU' }, 'G7 61, SK 39'), null);
  // Resi plays a Wenz. She has followed with an Unter and may have another one, or has shown that she has none; or all four are gone.
  const youLed = played => ({ ...WENZ, hand: 'EU GA G9 EK E8 H10 H7 S9', played });
  assert.deepEqual(['EU SU GU H8', 'EU H8 GU HU', 'EU GU HU SU'].map(played => said(youLed(played), 'GA 100')), [SAU, null, null]);
  // The last one is with Sepp, who is with you: you still have the Gras-Unter, and would draw it from him.
  assert.equal(said({ ...youLed('EU H8 HU S7'), hand: 'EU GU GA G9 EK E8 H10 S9' }, 'G9 100'), PLAIN);
});

test('of a rule that the tip breaks nothing is said, nor where counting has decided, where no rule has anything to say or there is no choice about it', () => {
  assert.deepEqual([said(YOU_PLAY, 'E9 95, H7 5'), said(ALL_OUT, 'EU 100')], [null, null], 'where there is no trump left to be drawn neither');
  assert.equal(said(YOU_PLAY, 'H7 100', { by: 'counted', alone: card('GO') }), null);
  assert.equal(said(kontra('EO GO H7 GK G9 S9 S8 S7'), 'Nein 100'), null, 'two sure tricks are a matter of taste');
  assert.equal(said({ seat: 1, plays: 1, game: 'G', asks: 're', kontra: 2, hand: 'EO GO HO EU H9 H8 G9 SA' }, 'Kontra 100'), null, 'nobody teaches when to say Re');
  assert.equal(said({ seat: 1, plays: 1, game: 'G-Solo', hand: 'EO GO HO SO EU GU HU GA' }, 'EO 100'), null, 'all eight are trumps');
});

test('a rule is the network\'s own from nine tenths on, of what it gives to the moves that the rule is about', () => {
  const HOME = 'Nach dir kommt keiner mehr, da ist die Herz-Sau sicher daheim.';
  assert.deepEqual(['H7 90, E9 10', 'H7 45, SU 45, E9 10', 'H7 89.9, E9 10.1', 'H7 60, E9 40'].map(says => said(YOU_PLAY, says)), [DRAWS, DRAWS, null, null]);
  // In whole thousandths, as a deal that is kept has them: 899 of 998.
  assert.equal(said({ seat: 1, plays: 1, game: 'G', hand: 'EO HO EU HU HK H8 G9 S7' }, 'H8 89.95, G9 5.09, S7 4.96'), DRAWS);
  // With which card one takes the trick is a matter of those that take it, whatever is given to the others.
  assert.deepEqual(['HA 50, H8 5, E9 45', 'HA 50, H8 6, E9 44'].map(says => said(SEPP_TAKES, says)), [HOME, null]);
  // A game that has no Sau to call is no matter of which one is called.
  assert.equal(said(names('EO HO GU HA H8 G10 S9 S7'), 'Ruf G 60, Solo H 39, Ruf S 1'), 'Von Gras hast du nur 1 Karte, da bist du schnell frei.');
});

test('of several rules the one is said that the network is clearest for, as the page writes it, and of these the one that the fewest moves keep', () => {
  const OURS = 'Den Stich hat Toni, und ihr gehört zusammen.';
  assert.deepEqual(['S10 97, S8 2, SU 1', 'S10 99.4, S8 .5, SU .1', 'S10 98.4, S8 1.6', 'S10 60, S8 40'].map(says => said(TONI_TRUMPS, says)), [OURS, SMEARS, OURS, OURS]);
  assert.deepEqual(['HA 95, H8 4, E9 1', 'HA 99, H8 1'].map(says => said(SEPP_TAKES, says)), ['15 Augen liegen schon da, und nach dir kommt keiner mehr.', 'Nach dir kommt keiner mehr, da ist die Herz-Sau sicher daheim.']);
});

test('what the edges of the rules are', () => {
  const kept = 'EO H7 G9 E9 E8 E7 S9 S8', plays = more => ({ seat: 1, plays: 1, game: 'G', ...more });
  assert.deepEqual([said(plays({ hand: kept }), 'H7 100'), said(plays({ hand: kept.replace('H7', 'EA'), game: 'G' }), 'EO 100')], [DRAWS, null], 'the last trump is kept for the end');
  assert.deepEqual(['EU GA', 'GU GA', 'GU SU'].map(two => said({ seat: 1, plays: 1, game: 'Wenz', hand: `${two} SA S10 SK G10 E9 E8` }, `${two.slice(0, 2)} 100`)), [DRAWS, null, DRAWS], 'and a single Unter under a higher one draws nothing');
  // Her suit was led before, so nobody seeks her any more.
  assert.equal(said({ seat: 3, plays: 1, game: 'G', hand: 'EO H7 G10 E9 E8 SA S9 S8', played: 'G9 GA G10 G7 E7 E8 EA EK SK S10 S7 SA' }, 'S9 100'), PLAIN);
  // With six trumps for a Solo, two Unter, or one and three Sauen nobody is told that something is missing.
  assert.deepEqual(['EO GO H10 H9 H8 HK E9 GK', 'EU GU E9 E8 GK G9 S9 S8', 'EU EA GA HA G9 S9 S8 S7'].map(hand => said(speaks(hand, { seat: 2, said: 'spiele' }), 'Weiter 100')), [null, null, null]);
  // Nobody is rid of a suit soon of which he has three, and a Neun is worth no more than a Sieben.
  assert.deepEqual([said(names('EO EK E9 E7 S10 S9 S8 S7'), 'Ruf E 100'), said(names('EO HO GU H8 H7 E9 G7 S8'), 'Ruf E 100')], [null, null]);
  assert.equal(said(speaks('EO HO EU SU HA H8 G9 S7'), 'Spiele 100', { game: 'Wenz' }), null, 'enough trumps for another game than the one that is meant');
  // The Eichel-Ober that you have led yourself is as good as a trick; so the Gras-Ober is one more.
  assert.equal(said(kontra('EO GO E9 GK G9 S9 S8 S7', { seat: 1, plays: 2, game: 'S', played: 'EO' }), 'Nein 100'), null);
  assert.deepEqual(['EU HU EA GK G9 S9 S8 S7', 'HU EA GA H9 H8 S9 S8 S7', 'HU EA GK H9 H8 S9 S8 S7'].map(hand => said(kontra(hand, { game: 'Wenz' }), 'Nein 100')), [null, null, 'Für ein Kontra fehlen dir sichere Trumpfstiche.'], 'against a Wenz two Sauen are something as well');
});

/** Every question in deals that are played by the engine's own player and by chance, as the one who is asked has it. */
function* questions(deals) {
  const random = chance(7);
  for (let number = 1; number <= deals; number++) {
    const table = Deal.fresh(RULES, 0, 3, number), { cards } = table.record();
    while (table.turn() >= 0) {
      const deal = Deal.restore(RULES, table.turn(), cards, table.record().moves), open = openIn(deal.question()), isWord = deal.view().phase !== 'play';
      if (open.length > 1) yield { deal, open, random };
      deal.free();
      table.play(number % 2 || isWord && random() < .8 ? table.plain(random()) : open[Math.floor(random() * open.length)]);
    }
    table.free();
  }
}

test('whatever the network is for, and however the cards lie, each sentence is so', t => {
  const heard = {}, inTouts = {};
  for (const { deal, open } of questions(500)) {
    const view = deal.view(), asked = deal.question(), after = deal.ifYes(), games = after ? openIn(after).map(named => advised([named], new Map([[named, 1]]))) : [null];
    // For one move alone, or as much for another, so that each of several rules has its turn.
    for (const move of open) for (const other of open) for (const game of move === PLAY && move === other ? games : [null]) {
      const advice = advised(open, new Map([[other, .5], [move, move === other ? 1 : .5001]])), reason = reasonFor(view, asked, { advice, game });
      if (!reason) continue;
      assertSo(reason, move, deal, game?.move);
      // Two of them have another sentence where they name somebody, or know him.
      const rule = `${reason.rule}${['seeks', 'little'].includes(reason.rule) && reason.who ? ' who' : ''}`, counts = view.game?.tout ? [heard, inTouts] : [heard];
      for (const count of counts) count[rule] = (count[rule] ?? 0) + 1;
    }
  }
  t.diagnostic(`${JSON.stringify(heard)}, in Touts ${JSON.stringify(inTouts)}`);
  const RULES_SAID = ['draws', 'helps', 'stops', 'seeks', 'seeks who', 'plain', 'sau', 'leaves', 'smears', 'little', 'little who', 'takes', 'home', 'weak', 'higher', 'strong', 'short', 'fat', 'kontra', 'unsure'];
  assert.deepEqual(RULES_SAID.filter(rule => !(heard[rule] >= 10)), [], 'each of them has come up often enough');
  assert.equal(Object.keys(heard).length, RULES_SAID.length);
  assert.ok(inTouts.leaves > 10 && inTouts.draws > 10, 'and Touts have');
});

test('whoever looks back at a deal finds the same reason, from the shares as they are kept, and nothing that he gives is changed', () => {
  /** In thousandths, rounded down, and without the moves that have none. */
  const asKept = shares => shares.map(({ move, part }) => ({ move, part: Math.floor(part * 1000) / 1000 })).filter(({ part }) => part > 0);
  let same = 0, near = 0, alone = 0;
  for (const { deal, open, random } of questions(100)) {
    const view = Object.freeze(deal.view()), asked = Object.freeze(deal.question()), planes = asked.planes.slice(), weights = open.map(() => random() ** 12), all = weights.reduce((sum, weight) => sum + weight, 0);
    const advice = advised(open, new Map(open.map((move, at) => [move, weights[at] / all]))), kept = asKept(advice.shares), before = structuredClone([view, advice]), reason = reasonFor(view, asked, { advice, game: null });
    assert.deepEqual(reasonFor(view, asked, { advice: { ...advice, shares: kept }, game: null }), reason);
    assert.deepEqual([[view, advice], asked.planes], [before, planes]);
    same += Number(reason !== null);
    near += Number(reason !== null && advice.shares[0].part < .95);
    alone += Number(reason !== null && kept.length < 2);
  }
  assert.ok(same > 300 && near > 30 && alone > 30, `${same} reasons, ${near} of them where it was not so clear, ${alone} where nothing is kept of the other moves`);
});

test('a reason is the same however the cards lie that one does not see', () => {
  // Sepp plays, and you lead to the second trick, five times with the others' cards dealt otherwise.
  const says = new Set([1, 2, 3, 4, 5].map(seed => {
    const position = { seat: 3, plays: 1, game: 'E', hand: 'EU H7 E9 E8 GK G7 SA S10', played: 'H9 H8 EU HK', seed }, deal = dealAt(position), asked = deal.question();
    const words = JSON.stringify([because(reasonFor(deal.view(), asked, { advice: advised(openIn(asked), new Map([[card('E9'), 1]])), game: null }))]), others = deal.record().cards.join();
    deal.free();
    return `${words} ${others}`;
  }));
  assert.equal(says.size, 5, 'other cards');
  assert.equal(new Set([...says].map(one => one.replace(/ [\d,]+$/, ''))).size, 1);
});
