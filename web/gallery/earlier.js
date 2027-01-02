/** Lists of earlier deals, as the page has them while the sheet with them is open (`Earlier` in types.ts). They are made up: who has played what, what that paid you, and what your cards have cost. */
const SUITS = { E: 0, G: 1, H: 2, S: 3 }, [DU, RESI, SEPP, TONI] = [0, 1, 2, 3], SIE = { kind: 'sie', suit: null, tout: false }, WENZ = { kind: 'wenz', suit: null, tout: false };
const ruf = suit => ({ kind: 'ruf', suit: SUITS[suit], tout: false }), solo = (suit, tout = false) => ({ kind: 'solo', suit: SUITS[suit], tout });
/** What of a deal is no number: nobody has looked at it yet; a word was another than the KI's, and the cards have cost nothing; or nobody has played. */
const LEFT = null, WORD = { cost: 0, isTold: false, same: 5, judged: 8 }, THROWN = { cost: null, isTold: false, same: 1, judged: 1 };

/** One deal: its number, who has played what, null where it was thrown in, what it paid you, and what your cards have cost; `isThere` at the real table. */
function listed([deal, place, game, paid, cost, more = {}], isThere) {
  const kept = { deal, seat: 0, paid, tipped: false, found: null, ...(isThere ? { name: `deal ${deal}`, hand: [], entries: [], told: null } : { cards: [deal], moves: [] }), ...more };
  return { key: `deal ${deal}`, kept, over: { declarer: place, game }, bill: game && { side: [place], points: null, paid: [paid] }, decided: game !== SIE, sum: typeof cost === 'number' ? { cost, isTold: true, same: 7, judged: 8 } : cost };
}
const earlier = (rows, { isThere = false, ...more } = {}) => ({ all: rows.map(row => listed(row, isThere)), only: false, round: null, isLost: false, top: 0, ...more });
const TIPPED = { tipped: true };

const NEWEST = [
  [64, RESI, ruf('G'), 40, LEFT], [63, TONI, solo('H'), -50, LEFT], [62, DU, ruf('E'), 30, 7], [61, null, null, 0, THROWN], [60, SEPP, WENZ, 70, 0], [59, DU, solo('S'), 180, 15, TIPPED], [58, TONI, ruf('S'), -20, WORD], [57, RESI, SIE, -520, LEFT],
  [56, SEPP, ruf('E'), 20, 0], [55, DU, ruf('G'), -40, 24],
];
/** Thirty more before these, so that there are averages. */
const OLDER = Array.from({ length: 30 }, (_, nth) => [54 - nth, nth % 4, nth % 7 === 3 ? solo('EGHS'[nth % 4]) : ruf('EGS'[nth % 3]), nth % 3 ? 20 : -30, [0, 4, 0, 11, 2, 0, 9][nth % 7]]);
const ALL = [...NEWEST, ...OLDER], DONE = ALL.map(([deal, place, game, paid, cost, ...more]) => [deal, place, game, paid, cost === LEFT && game !== SIE ? 3 : cost, ...more]);

export const LISTS = {
  some: earlier(ALL),
  first: earlier(NEWEST.slice(0, 2).map(([, ...row], nth) => [2 - nth, ...row])),
  none: earlier([]),
  given: earlier(DONE, { only: true }),
  // Nobody has looked at any of them yet.
  'given-left': earlier(NEWEST.slice(0, 2), { only: true }),
  // All were looked at, and too few of them have a sum.
  few: earlier(DONE.slice(0, 11).map(([deal, place, game, paid, cost], nth) => (nth % 4 === 3 ? [deal, null, null, 0, THROWN] : [deal, place, game, paid, cost]))),
  'given-none': earlier([[2, RESI, ruf('G'), 40, 0], [1, SEPP, WENZ, 50, WORD]], { only: true }),
  counting: earlier(ALL, { round: { nth: 1, of: 2, key: 'deal 64', part: null } }),
  loading: earlier(ALL, { round: { nth: 1, of: 2, key: null, part: .41 } }),
  failed: earlier(ALL, { isLost: true }),
  tips: earlier(NEWEST.slice(0, 7).map(([deal, place, game, paid, cost]) => [deal, place, game, paid, cost, TIPPED])),
  /** The longest that can stand in every place. */
  longest: earlier([
    [1128, TONI, solo('S', true), -2520, 1128, TIPPED], [1127, null, null, 0, THROWN, TIPPED], [1126, RESI, solo('S', true), 1340, WORD, TIPPED], [1125, SEPP, solo('E'), -1340, 528], ...Array.from({ length: 36 }, (_, nth) => [1124 - nth, nth % 4, solo('EGHS'[nth % 4]), -1340, 480 + nth]),
  ]),
  there: earlier([[7, DU, solo('S', true), 420, LEFT], [6, TONI, ruf('G'), -40, 12], [5, null, null, 0, THROWN], [4, SEPP, solo('S'), -50, WORD], [3, SEPP, ruf('S'), 20, 0, TIPPED], [2, RESI, WENZ, 50, LEFT], [1, SEPP, solo('H', true), -100, 31]], { isThere: true }),
};
