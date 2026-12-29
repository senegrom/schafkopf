/** How the page puts the review of a deal together, by the types of its parts, and that there are words for all it is given. It is only checked, never run
 * (types.test.js). */
import { pastOf } from '../../src/lib/past.js';
import { questionOf, wordsOf } from '../../src/lib/screen.js';
import { WayBack } from '../../src/lib/way-back.js';
import { asTheKi, bothHad, cardsDo, column, endedWith, kiSays, openCards, partMeans, stepSpoken, tookIt, yourHand } from '../../src/lib/words.de.js';
import type { Advise, Bill, Deals, Held, Kept, NetworkStatus, Past, Reached, Reckoner, Review, Reviewed, Reviewer, Rules } from '../../src/lib/types.ts';

declare const Engine: typeof Review, AllDeals: typeof Deals, Counting: typeof Reckoner, Reviewing: typeof Reviewer;
declare const storage: Storage | null, advise: Advise, status: NetworkStatus, rules: Rules, kept: Kept;
declare let held: Held;

const deals = new AllDeals(storage), reckoner = new Counting(), reviewer = new Reviewing({
  advise, status: () => status, net: '904600c3960f 1', needs() {}, reckoner, deals, onChange: review => { held = { ...held, review }; },
});
deals.add(kept);
if (reviewer.has(kept)) reviewer.open(kept);
reviewer.show(0);
reviewer.go(1);
reviewer.look();
reviewer.close();
/** What the sheet draws, and the way back that closes it. */
const drawn: Past | null = held.review && pastOf(held.review, held.asked, status), wayBack = new WayBack();
wayBack.open(() => reviewer.close());
wayBack.close(true);

/** What the engine's review knows of a step is what the page is given of it. */
const review = Engine.of(rules, kept.seat, kept.cards, kept.moves), [step] = review.steps();
const known: Pick<Reviewed['steps'][number], 'at' | 'kind' | 'trick' | 'move' | 'hands' | 'points' | 'after' | 'reached'> = { ...step, hands: review.hands(0), points: review.points(0), after: review.after(0), reached: review.reached(0, 1e6) };
const counted: Promise<Reached[] | null> = reckoner.reached(kept, 0, new AbortController().signal);

const said = ({ over, bill, steps, on }: Reviewed): string[] => {
  const { kind, trick, move, view, like, advice, facts, hand, points, after, reached } = steps[on ?? 0], [own] = reached ?? [];
  return [
    asTheKi(kept.deal, endedWith(true, 71), 5, 8), column({ kind, trick, repeats: view.repeats }), stepSpoken({ question: questionOf(view), trick, move: wordsOf(move, { view }), like, before: own.paid > 0, after: null, nth: 1, steps: steps.length }),
    bothHad([[0, 3], [1, 2]], points, Boolean(over.game?.tout)), after ? tookIt(after.best, after.points) : '', ...cardsDo({ card: move, facts: facts[move] }), hand ? yourHand(hand.strength, hand.game) : '',
    like && advice ? kiSays(like, advice.by, wordsOf(advice.move, { view }), kind === 'card') : '', openCards(own, null, own, { isPlayed: false }), bill?.points ? endedWith(bill.paid[0] > 0, bill.points[0]) : '',
  ];
};
/** A line of the bill, for which it takes all of it. */
const means = (bill: Bill): string => partMeans(bill.parts[held.part ?? 0].what, bill);
void [known, counted, said, drawn, means];

// @ts-expect-error What a review has found has to be kept somewhere.
new Reviewing({ advise, status: () => status, net: '', needs() {}, reckoner, deals: { all: () => [] }, onChange() {} });
// @ts-expect-error Only a deal that is kept can be looked at, and so one that is over.
reviewer.open({ seat: 0, cards: [], moves: [] });
