/** What the engine, the session and the screen hand to each other. The engine's half is made by engine/schafkopf-wasm, and
 * tests/engine.test.js holds the built module to it. */

/** 0 you, 1 left, 2 opposite, 3 right: clockwise, as cards are played. */
export type Place = 0 | 1 | 2 | 3;

export interface Rules { farbwenz: boolean; geier: boolean; kontra: boolean; partnerRe: boolean; klopfen: boolean; ruf: number; solo: number; extra: number }
export interface Game { kind: 'ruf' | 'farbwenz' | 'geier' | 'wenz' | 'solo' | 'sie'; suit: number | null; tout: boolean }

export type Word = 'weiter' | 'spiele' | 'auch' | 'selbst' | 'haette' | 'game' | 'tout' | 'kontra' | 're' | 'klopfe';
/** `class` is what the word binds its speaker to, 0 for a word that binds to nothing. */
export interface Said { place: Place; word: Word; class: number; game: Game | null }

/** The cards by place. `best` takes the trick as it lies. */
export interface Trick { cards: (number | null)[]; led: Place; best: Place }

/** All that the person at the screen may know. */
export interface View {
  phase: 'knock' | 'say' | 'name' | 'kontra' | 're' | 'tout' | 'play' | 'over';
  /** Kontra or Re is asked for once more: before the first card it has been already. */
  repeats: boolean;
  dealer: Place;
  /** Who speaks or plays next. In kontra, re and tout who plays the next card: who is asked shows nowhere. */
  turn: Place | null;
  /** Sorted, `gap` of them before the gap; `hidden` more lie face down, while Klopfen is asked for. */
  hand: number[]; gap: number; hidden: number;
  /** All trumps from the highest, none before the game is named. */
  trumps: number[];
  /** In order, without any "no" to Klopfen, Kontra, Re or a late Tout. */
  said: Said[];
  /** Who would play as things stand, and the class he promised, 0 for none. */
  holder: Place | null; promised: number;
  /** What your "Ich spiele" would say, and the lowest class you could then name. */
  yes: { word: Word; class: number; least: number } | null;
  game: Game | null; declarer: Place | null;
  /** Only once he is open, or if it is you. */
  partner: Place | null;
  stake: number;
  trick: Trick | null; last: Trick | null;
  /** Tricks by place. */
  won: number[];
  /** The eight cards of a Sie. */
  sie: number[] | null;
}

export type Part = 'game' | 'schneider' | 'schwarz' | 'laufende' | 'tout' | 'sie' | 'klopfen' | 'kontra' | 're';
export interface Bill {
  /** Who played, the declarer first, and whether they won. */
  side: Place[]; won: boolean;
  /** Theirs, then the others'. */
  points: [number, number]; tricks: [number, number];
  /** `count` is how many Laufende or knocks, else 1. A price has `times` 1, and what multiplies has `value` 0. */
  parts: { what: Part; count: number; value: number; times: number }[];
  /** The values added, times all times: what one pays another. */
  value: number;
  /** What each place gets. */
  paid: number[];
  /** No tricks for a Sie, which is not played out. */
  all: (Trick & { points: number })[];
}

/** A game with real cards as far as it has been told, null where nobody has said anything yet. The places are those at the table where it was played, 0 whoever
 * holds the phone. `partner` is for a Rufspiel alone. `points` are the Augen of whoever played, and of his partner. `runs` are the Laufende that count, whichever
 * side had them: none, or as many as `Priced` allows. `schwarz`: one of the two sides took no trick. `all`: whether whoever played a Tout took every trick.
 * `knocks` are told where there is Klopfen. */
export interface Told {
  declarer: Place | null; kind: Game['kind'] | null; partner: Place | null; points: number | null; runs: number;
  tout: boolean; schwarz: boolean; all: boolean | null; kontra: boolean; re: boolean; knocks?: number;
}
/** What of a bill hangs on no card. */
export type Price = Pick<Bill, 'won' | 'parts' | 'value' | 'paid'>;
/** What comes of a game that is told: what `cannot` be beside all the rest; or else what it still `lacks`, each the first of it; or else its `price`. `laufende`:
 * from how many on they count in this game, and how many there can be; null until a game is told, and for a Sie, which has its own. */
export interface Priced { cannot: keyof Told | null; lacks: keyof Told | null; laufende: [number, number] | null; price: Price | null }
/** Asks the engine. What is no such thing at all, as a place 4, is thrown as an Error. */
export declare function price(rules: Rules, game: Told): Priced;

/** Why a card or a game is closed: trump or `suit` is led; the called Sau is sought, or stays in the hand, or alone may be led of its suit; it is
 * your own; no plain card of `suit` is in your hand; you promised more. */
export interface Why { reason: 'trump' | 'suit' | 'sought' | 'stays' | 'only' | 'own' | 'missing' | 'less'; suit: number | null }

/** What a network is asked: what its player knows, and which moves are open. */
export interface Question { planes: Uint8Array; mask: Uint8Array }

/** How the trick would stand with a card of yours, as far as you can know it. You lead: a called Sau that is not yours has to come; nobody who may be
 * against you can be above; higher trumps are out; somebody surely has none of its suit, and may trump it; a higher one of its suit is out, and it is worth
 * something or there is nothing else to say; it is only the top of its suit. You do not lead: it takes the trick for certain, or somebody can still be above; it does not take
 * it; your side has the trick already, for certain, or somebody can still be above; it takes it from your own side for nothing. */
export type About = 'comes' | 'safe' | 'higher' | 'ruffed' | 'under' | 'top' | 'takes' | 'open' | 'misses' | 'ours' | 'oursOpen' | 'robs';
/** What else the card does: it seeks the called Sau of the other side, draws trumps, or runs away from your own Sau; it gives Augen to your side, or to the
 * others, or adds them to a trick that may still be yours; it is the lowest that surely takes the trick, or has the fewest Augen of all that may go, where
 * they could be lost; it is your last of a plain suit, or the first of one that anybody leads. */
export type Does = 'seeks' | 'draws' | 'runs' | 'smears' | 'gives' | 'adds' | 'lowest' | 'least' | 'frees' | 'fresh';
/** `who` are the places that `about` speaks of, else none: who can be above, or still take a trick that the card does not. `count` is how many higher trumps
 * are out if it speaks of them, else 0, and `over` the highest card of its suit that is. `ours`: whether your side has the trick before this card, null if
 * you cannot know it, or lead. `there` are the Augen of the trick with this card. Of what it `does` at most two, in the order of the type, with the `suit`
 * that it is about, or the `points` that it gives. */
export interface Facts {
  about: About | null; who: Place[]; count: number; over: number | null; ours: boolean | null; there: number; does: { what: Does; suit: number | null; points: number }[];
}
/** A hand in one game: its trumps, the Ober and the Unter among them, the Sauen beside them, and the plain suits of which it has no card. */
export interface Strength { trumps: number; ober: number; unter: number; saus: number; free: number[] }

/** One deal. Moves: 0 to 31 a card, suit x 8 + rank (Eichel, Gras, Herz, Schellen; 7 8 9 U O K 10 A); 32 "Weiter" or "Nein"; 33 "Ich spiele"; 34 + n
 * the game n; 57 Kontra or Re; 58 Klopfen. Games n: 0 to 2 Rufspiel (Eichel, Gras, Schellen), 3 Wenz, 4 Geier, 5 to 8 Farbwenz, 9 to 12 Solo, n + 10 the
 * same as Tout. Classes: 1 Rufspiel, 2 Farbwenz, 3 Geier, 4 Wenz, 5 Solo, 6 to 9 the last four as Tout. What cannot be is thrown as an Error. */
export declare class Deal {
  private constructor();
  /** `seat` is your place in the engine's order: 0 speaks and leads first, 3 deals. `high` and `low` are two random whole numbers below 2 ** 32. */
  static fresh(rules: Rules, seat: number, high: number, low: number): Deal;
  static restore(rules: Rules, seat: number, cards: number[], moves: number[]): Deal;
  /** 32 cards, eight a seat in the engine's order, its first packet first; every move so far. */
  record(): { cards: number[]; moves: number[] };
  view(): View;
  /** What you may do now, [] if it is not your turn. In a question for Kontra or Re also your open cards, if the next card is yours: to play one, say no first. */
  choices(): number[];
  why(move: number): Why | null;
  /** Your hand as it would lie in game n. */
  sorted(game: number): { hand: number[]; gap: number; trumps: number[] };
  /** The place the engine waits for, -1 at the end. Never to be drawn: it tells who is asked for Kontra. */
  turn(): number;
  /** What the engine's own player would do at that place, which may hang on `random`, any number. */
  plain(random: number): number;
  play(move: number): void;
  /** null for a deal thrown in, and until the deal is over. */
  bill(): Bill | null;
  /** What that place knows, for the network, which divides by 255 itself. */
  question(): Question;
  /** The question which game that place would name, as it comes if it says yes and all others pass; null where a yes is not open. */
  ifYes(): Question | null;
  /** Whether that place is asked for a yes, nobody holds the game yet, and its hand is too thin for a Rufspiel. */
  isThin(): boolean;
  /** The question to which whoever names his game now has last said yes, as it was asked; null where no game is being named. */
  beforeYes(): Question | null;
  /** The question for Kontra or Re to which whoever is asked for it once more now has said no before the lead, as it was asked; null where nothing is asked again. */
  beforeLead(): Question | null;
  /** What an open card of yours would do, null for any other. */
  facts(card: number): Facts | null;
  /** Your hand in game n. */
  strength(game: number): Strength;
  /** The move to be made in place of the first of these, which are the open ones in the order in which a network likes them: another card if counting finds that
   * it is paid more, and of several the one that comes first. It counts from the fifth trick on, over any deals that fit; or from the fourth on, over those that
   * are likely by `hands`, and then only if it is paid more by more than chance. That is what a network says of the other hands: for each of the three from the
   * next to play on, a number for each card, the larger, the likelier. */
  counted(order: number[], hands?: Float32Array | null): number;
  /** The same in place of this move alone, for a network that needs rules of thumb beside the counting: as the last to play also a card that gives the other side
   * less or his own more, and of trumps that are thrown away the lowest that is worth as much. */
  corrected(move: number): number;
  free(): void;
}

/** What a decision was about: for a word the phase in which it was asked for, or a card. */
export type StepKind = 'say' | 'name' | 'kontra' | 're' | 'tout' | 'card';
/** A decision of yours in a deal that is over, where more than one move was an answer: before which of the deal's moves it stood, counted from 0; in which trick,
 * from 0 too, and null for a word; and what you did. */
export interface Step { at: number; kind: StepKind; trick: number | null; move: number }
/** What an open card comes to if from there on everybody plays his best and sees all hands: the Augen of your side in the end, whether it takes all tricks or
 * none, and what that pays you. */
export interface Reached { card: number; points: number; all: boolean; none: boolean; paid: number }
/** A deal that is over, with all hands open. Of one that goes on there is none: that is thrown as an Error. No module but review.js and the reckoner's worker
 * may name this class, for nothing else in the page is to know a hidden card. */
export declare class Review {
  private constructor();
  /** `seat`, `cards` and `moves` are those of `Deal.restore`. */
  static of(rules: Rules, seat: number, cards: number[], moves: number[]): Review;
  /** Your decisions in the order of play, [] after a Sie. Below, `step` is the place in this list, from 0. */
  steps(): Step[];
  /** The deal as it stood just before your move, to be asked for all that it told you then, and to be freed by whoever asks for it. */
  at(step: number): Deal;
  /** What each place held just before your move, sorted as in `View.hand`. */
  hands(step: number): number[][];
  /** The Augen that each place had taken by then. */
  points(step: number): number[];
  /** The trick to which you played this card as it ended, null for a word. */
  after(step: number): (Trick & { points: number }) | null;
  /** What each open card comes to, in any order; null for a word, and where counting it out takes more than `most` positions. */
  reached(step: number, most: number): Reached[] | null;
  free(): void;
}

export type Player = (deal: Deal, signal: AbortSignal) => number | Promise<number>;
/** `cards` is the id of a set of cards; `opponent` is who plays for the other three: the large network, the small one, or the engine's own player. `tips` come
 * never, on request or with every question, and `shares` go with them; `offered` is in how many deals the page has offered its help, and `offeredIn` the last
 * of these by its number, null before the first. */
export interface Settings {
  pace: 'ruhig' | 'normal' | 'flott'; twice: boolean; cards: string; opponent: 'gross' | 'klein' | 'einfach';
  tips: 'aus' | 'wunsch' | 'immer'; shares: boolean; offered: number; offeredIn: number | null; rules: Rules;
}
/** Which network, as network/files.js calls the small one and the large one. */
export type NetworkName = 'network' | 'large';
/** How it stands with a network: `part` of its files has come. `isGivenUp`: it is only tried again once somebody chooses it anew (heavy-start.js). `size`: its bytes,
 * where it is not on the device and is only on offer; `isAsked`: it comes because you have said so there, and can be called off again (networks.js). */
export interface NetworkStatus { state: 'off' | 'loading' | 'ready' | 'failed'; part: number; isGivenUp?: boolean; size?: number; isAsked?: boolean }

/** Why the network has no answer: it is not wanted, on its way or did not come; it took too long; or nobody waits for this one any more. */
export type Missing = 'off' | 'loading' | 'failed' | 'late' | 'dropped';
/** Why there is no tip: for one of these reasons; a single card may go; it is not your turn; you have to name a game with a hand on which the KI hardly ever
 * says yes, which it has not learned; or something is wrong with the page itself. */
export type Without = Missing | 'single' | 'turn' | 'passed' | 'broken';
/** Whose question goes first: 0 the table's, 1 a tip's, 2 one about a deal that is over. `signal` says that nobody needs the answer any more. */
export interface How { rank: 0 | 1 | 2; signal: AbortSignal }
/** What a network says: a number for each of the 59 moves, the best the highest; and, for the large one alone, who of the other three has each card, as
 * `Deal.counted` wants it. */
export interface Answer { ratings: Float32Array; hands: Float32Array | null }
/** The network's worker, which answers one question after another (network-client.js). */
export declare class NetworkClient {
  constructor(onStatus: (status: NetworkStatus) => void, create?: () => Worker);
  readonly status: NetworkStatus;
  /** Loads this network, unless it is there or on its way. Another one is let go first. */
  start(name: NetworkName): void;
  /** Lets it go. */
  stop(): void;
  /** Asks at once again for what did not come. */
  retry(): void;
  /** Without an answer it is an Error that says why as `missing`, at once while the network is not there; and a network that has failed is tried again at the first
   * question after its time. */
  answer(asked: Question, how: How): Promise<Answer>;
}

/** All of a deal that help is ever given. Nothing in it hangs on how the cards lie that you cannot see, and none of it is a rule of thumb. */
export type Seen = Pick<Deal, 'question' | 'ifYes' | 'beforeYes' | 'beforeLead' | 'counted' | 'facts' | 'strength'>;
/** What of that the KI is asked by, and has counted. */
export type Asks = Pick<Seen, 'question' | 'beforeYes' | 'beforeLead' | 'counted'>;
/** How much the network is for a move: the parts of all open moves add up to 1, and the largest comes first. */
export interface Share { move: number; part: number }
/** What to do, and `by` what: the large network's own first choice, which is always `alone`; or another card, that was `counted` out. */
export interface Advice { move: number; shares: Share[]; by: 'ki' | 'counted'; alone: number }
/** The rules of thumb that a tip may be explained by (reasons.js). Leading: whoever plays draws trumps, and whoever plays with him helps; he stops once no opponent has
 * one; who does not play seeks the called Sau, or leads a plain card, and against a Wenz a Sau. Following: one leaves a trick to one's own side, or smears, and gives
 * the others as little as one can; the last takes a rich trick, and so brings home a Sau or a Zehn. In words: a hand is too weak to play, or for a higher game, or strong
 * enough; one calls the Sau of the shortest suit, or of two as short that to which one has the fatter card; and high trumps are good for a Kontra, or one is unsure. */
export type Rule = 'draws' | 'helps' | 'stops' | 'seeks' | 'plain' | 'sau' | 'leaves' | 'smears' | 'little' | 'takes' | 'home' | 'weak' | 'higher' | 'strong' | 'short' | 'fat' | 'kontra' | 'unsure';
/** Why the KI does so, and what the sentence speaks of. `who`: has the trick, or plays; of those against you only who plays alone; and who has the called Sau that you seek,
 * if you know it. `card`: the one that is played, or your best of the suit that is called. `count`: the Augen that lie there, your trumps, or your cards of that suit.
 * `class`: the lowest that you could still name, or the one of the game that it would be. */
export interface Reason { rule: Rule; who?: Place; card?: number; count?: number; class?: number }
/** One function for the strong opponents, for your tip and for the review, so that neither names a card which they would not play themselves. `hands` is what the
 * network says of the other hands, by which another card would be counted out in the same way. */
export type Advise = (seen: Asks, how: How) => Promise<Advice & { hands: Float32Array | null }>;
/** The tip for the position `at`. There is `none` until it is asked for, or for the reason that `missing` gives. `asked` means that the answer takes a while.
 * As you are asked whether you play, `game` is the advice which game it would be. With a card come its `facts`, and with everything that is said your `hand` in
 * the game that is named, or would be, and with a "Weiter" as in a Rufspiel. `second` is the KI's second choice if it is nearly as much for that, unless counting
 * would play another card in its place, and `reason` the rule of thumb by which the tip can be explained, if there is one. */
export interface Tip {
  at: State['at']; state: 'none' | 'asked' | 'there'; missing: Without | null;
  advice: Advice | null; game: Advice | null; facts: Facts | null; hand: Strength | null; second: number | null; reason: Reason | null;
}
/** Asks for your tips (adviser.js), and tells of each change; null while they are off. */
export declare class Adviser {
  /** `status` is that of the large network. */
  constructor(parts: { advise: Advise; status: () => NetworkStatus; when: () => Settings['tips']; onChange(tip: Tip | null): void });
  /** To be called with every picture of the session, and when a setting or the network has changed. What was asked for another position is dropped, and the
   * same one is asked again only if there is no tip for it and none on its way. Of the session it reads what is yours to know, null while nothing is asked
   * of you; it stops the time for Kontra while you look at a tip; and it says when you have been shown one. */
  look(state: State, session: { peek<T>(read: (seen: Seen) => T): T | null; hold(reason: 'tip', on: boolean): void; tipped(): void }): void;
  /** You ask for a tip. */
  want(): void;
  /** Nobody plays here any more. */
  drop(): void;
}

/** A deal that is over, as it is kept: its number and your place as in `Saved`, the cards as they were dealt, which tell one deal from another, and every move;
 * what it paid you; whether a tip was shown in it; and what a review has found. */
export interface Kept { deal: number; seat: number; cards: number[]; moves: number[]; paid: number; tipped: boolean; found: Found | null }
/** What a review has found, so that it is there at once when the deal is opened again. `net` is the KI that was asked, by its network and by what is made of that
 * (advise.js): what another one says is asked anew, while what was counted with open cards stands. Of each step, in their order: the mark; what the KI would have done and by what,
 * and which game it would have been, with its shares in thousandths by move; and what each open card comes to, `tricks` being 8 for all of them, 0 for none and
 * else 4. `reached` is null as long as it was not counted, and empty where that takes too long. Only review.js reads it. */
export interface Found {
  net: string;
  steps: {
    like: Like | null; move: number | null; by: Advice['by'] | null; shares: [move: number, thousandths: number][]; game: [move: number, thousandths: number][];
    reached: [card: number, points: number, paid: number, tricks: number][] | null;
  }[];
}
/** The deals that are kept, the last 60 (deals.js). */
export declare class Deals {
  constructor(storage: Storage | null);
  /** In the order in which they were played. */
  all(): Kept[];
  /** Keeps a deal that is over, each only once. */
  add(kept: Kept): void;
  /** Keeps what was found in it. */
  found(kept: Kept, found: Found): void;
}
/** The engine once more, in a worker of its own, for whatever takes longer than a picture (reckoner.js). It starts at the first question. */
export declare class Reckoner {
  constructor(create?: () => Worker);
  /** `Review.reached` of a kept deal, null where it takes too many positions. If there is no worker, or nobody needs the answer any more, it is an Error. A question
   * that is being counted by then ends together with its worker. */
  reached(kept: Kept, step: number, signal: AbortSignal): Promise<Reached[] | null>;
  /** Lets the worker go. */
  stop(): void;
}

/** Your move beside the KI's: the same, or a card that makes no difference beside its own (alike.js); another one; or another one that is `far` off, as the KI gave it under 5
 * in 100 and its own 60 or more, or as counting finds a card that is surely paid more than yours. And where there is nothing to be compared, since the KI has never learned
 * it: with a hand on which it would have `passed` it names no game, and it hardly ever names a game as a `tout`. */
export type Like = 'same' | 'other' | 'far' | 'passed' | 'tout';
/** One of your decisions, as far as the review has come with it. There from the start: the deal as you had it (`view`); every move that was an answer to the
 * question, without the cards that could be picked instead of a Kontra or a Re; what each open card does; and `hands`, `points` and `after` as in `Review`. `lies` is your own
 * card where you had led already as you were asked for a word, else null.
 *
 * `asking`: the KI's answer is still to come. `like` is null until then, and where it does not come; `advice` and `game` are those of a tip,
 * and null as long as `like` is null, and where it is 'passed'. `counts`: the step stands in the strip. A "Weiter" or "Nein" does not once the KI has said
 * the same and was sure to 99 in 100, unless you had nothing else to decide, or it has been on show by then, and so the step on show always does; and `tells`: it is one of
 * those by which is told how often you did as the KI, which such a word is not, shown or not. `hand` is what you held, for a word: in the game that is named; in the
 * auction in the one that you have named in the end, else in the one that the KI would name, and where that is not known in a Rufspiel.
 *
 * `counting`: what the cards come to is still to come. `reached` is null until then, for a word, and where it takes too long. */
export interface Judged extends Step {
  view: View; open: number[]; facts: Record<number, Facts>; hands: number[][]; points: number[]; after: (Trick & { points: number }) | null;
  lies: number | null; asking: boolean; like: Like | null; advice: Advice | null; game: Advice | null; counts: boolean; tells: boolean; hand: { game: Game; strength: Strength } | null;
  counting: boolean; reached: Reached[] | null;
}
/** What the review shows (review.js): a deal that is over, how it stood in the end, with its bill or null if it was thrown in, and all your decisions in the
 * order of play. `on` is the one on show, and null for the first second at most, until it is known where to begin: at the last card with which you have lost the deal, else at
 * the first that is 'far', else at the first that counts, or that is a card as long as the KI has not said something of each. `earlier` and `later`: there is a step to go
 * to, in this deal or in one that was kept before or after it. */
export interface Reviewed { kept: Kept; over: View; bill: Bill | null; steps: Judged[]; on: number | null; earlier: boolean; later: boolean }
/** Goes through a deal that is over (review.js): asks the KI about every decision and has every card counted out, the step on show first, and tells of each
 * change; null once it is closed. */
export declare class Reviewer {
  /** `status` is that of the large network, and `net` its name as in `Found`; `needs` is told as a deal is opened of which that has not said everything yet. `Engine` is
   * another one than that of the page, for the tests. */
  constructor(parts: { advise: Advise; status: () => NetworkStatus; net: string; needs(): void; reckoner: Pick<Reckoner, 'reached'>; deals: Pick<Deals, 'all' | 'found'>;
    onChange(reviewed: Reviewed | null): void }, Engine?: typeof Review);
  /** Whether you had anything to decide in this deal. */
  has(kept: Kept): boolean;
  /** Looks at this deal, in place of the one that was open. */
  open(kept: Kept): void;
  /** Another step is looked at, by its place in `steps`. */
  show(step: number): void;
  /** To the step before or after, of those that count, and from the first or the last on into the deal before or after. */
  go(by: -1 | 1): void;
  /** To be called when it stands otherwise with the network. */
  look(): void;
  /** Nothing more is asked or counted, and what was found is kept. */
  close(): void;
}

/** Pictures of one size in columns and rows; `size` is that of the whole sheet. */
export interface Sheet { url: string; size: [number, number]; wide: number; high: number; gap: number }
/** What cards/sets.js says of the pictures of a set. */
export interface Pictures {
  whole: Sheet; figures: Sheet; signs: { url: string; size: [number, number]; rim: number; boxes: [number, number, number, number][] };
  tab: [number, number]; pips: number; strip: number; red: string;
}
/** What lies where on a card of 100 by 180 that is printed from pictures: parts of them on its ground, over these the fields, the letter and the edge, which
 * is a dark line, and for a trump a gold border `gold` wide around it. A box is [left, top, wide, high]; `round` is the corner of a field at its lower left. */
export interface Face {
  ground: string; edge: number; gold: number;
  prints: { url: string; from: [number, number, number, number]; to: [number, number, number, number] }[];
  fields: { box: [number, number, number, number]; colour: string; round?: number }[];
  letter: { rank: number; colour: string; box: [number, number, number, number] };
}
export interface CardSet { id: string; name: string; by: string; preview: string | null; pictures: Pictures | null }

/** What the session shows. `window`: the milliseconds left for Kontra, and `stands`: something holds that time; `anew`: dealt again, because the saved deal
 * could not be read; `at`: another number after every move and with every deal, and the same for all pictures between two moves. */
export interface State {
  stage: 'dealt' | 'say' | 'named' | 'play' | 'full' | 'thrown' | 'sie' | 'bill';
  view: View; choices: number[]; bill: Bill | null;
  deal: number; totals: number[]; window: number | null; stands: boolean; anew: boolean; at: number;
}

/** The deal as it is kept. The totals are by place, and those before this deal. `tipped`: a tip was shown in it. */
export interface Saved { format: 1; rules: Rules; deal: number; seat: number; totals: number[]; cards: number[]; moves: number[]; tipped?: boolean }

/** An evening with real cards as it is kept: what each place has by now, and the last bills, the newest at the end, each with the game as it was told and what each
 * place got for it. */
export interface Evening { format: 1; totals: number[]; bills: Written[] }
export interface Written { told: Told; paid: number[] }
/** What is on the sheet for such an evening (real.js): the game that is being told, whether that has `begun`, and what comes of it; what can be told beside the rest, of
 * the two numbers on either side, less first; `news` for a moment, why something cannot be, what is still to be told, that the game was written down, that the last
 * one was taken back or the sheet was cleared, or that there is nothing to take back; what each place has by now, without this game; the bill that was written last,
 * null if there is none, its game null if that cannot be read any more; `asks`: whether all of it shall go; whether the browser keeps it; and whether a `newer`
 * version of the page has written there. */
export interface Real {
  told: Told; begun: boolean; priced: Priced; open: Record<'tout' | 'schwarz' | 'kontra' | 're', boolean> & Record<'points' | 'runs', [boolean, boolean]>;
  news: { what: 'cannot' | 'lacks'; part: keyof Told } | { what: 'written' | 'back' | 'cleared' | 'nothing' } | null;
  totals: number[]; last: { told: Told | null; paid: number[] } | null; asks: boolean; saved: boolean; newer: boolean;
}
export declare class RealEvening {
  /** `price` asks the engine by the rules of the page. */
  constructor(parts: { price: (told: Told) => Priced; storage: Storage | null; onChange(real: Real): void });
  readonly state: Real;
  /** Tells one part of the game. What does not go with it any more is asked anew, unless it is this that cannot be: then nothing changes, and `news` says why.
   * A Schwarz brings its Augen along, and takes them with it, unless somebody has counted them. */
  tell<Part extends keyof Told>(part: Part, value: Told[Part]): void;
  /** Tells the Augen as the field has them after a digit; it `goesOn` with those that were typed there just before. */
  type(points: number | null, goesOn: boolean): void;
  /** The next number that can be, above or below. */
  step(part: 'points' | 'runs', up: boolean): void;
  /** Adds the game to the totals, and begins anew. */
  write(): void;
  /** Clears what is told of a game that is not written. Without one it takes the last bill back, and lays its game on the sheet again. */
  back(): void;
  /** Asks whether all shall go, or does not ask any more. Where nothing is written yet it only clears the sheet. */
  ask(on: boolean): void;
  /** All of it goes. */
  restart(): void;
  /** Another window has written, says the browser. */
  changed(event: Pick<StorageEvent, 'key'>): void;
  dispose(): void;
}

/** Which sheet is open: `more` is what stands behind a tip, `guide` explains the marks, `review` looks back at a deal that is over, and `price` is the bill for a
 * game with real cards. */
export type Open = null | 'said' | 'bill' | 'tricks' | 'settings' | 'help' | 'more' | 'guide' | 'review' | 'price';
/** Why there is no tip, for the line to say; `part` of the network has come. */
export interface NoTip { missing: Exclude<Without, 'dropped' | 'single' | 'turn'>; part: number }
/** What only the screen knows. `why` stands in the line for a moment, `waits` is a new version. Once a deal is over: `part` is the line of the bill that is open,
 * by its place in `Bill.parts`; `decided`: you had something to decide in it, so there is a `review`; `asked` is the open card that you ask about there in place of
 * the one you played, and `explains`: its marks are explained over it. `real` is the evening with real cards, once its sheet was opened. */
export interface Held {
  lifted: number | null; picked: number | null; tout: boolean; last: boolean; why: Why | NoTip | null; sheet: Open; waits: boolean; tip: Tip | null;
  part: number | null; decided: boolean; review: Reviewed | null; asked: number | null; explains: boolean; real?: Real;
}

export interface Button { id: string; words: string; small: string; faint: boolean }
export interface SeatView { name: string; total: string; tag: string; won: number; next: boolean; words: string; card: number | null; led: boolean; takes: boolean }
/** What stands over a card or on a button: the tip, or the network's share of another move; `spoken` goes with the name of the card. */
export interface Flag { kind: 'tip' | 'share'; words: string; spoken: string }
/** The button for a tip, then for what stands behind it, and before all that the offer of help: in the lower right corner of the table where the foot asks a
 * question, else on this side of the foot. */
export interface Ask extends Button { id: 'tip' | 'more' | 'help'; place: 'corner' | 'left' | 'right' }
/** What is drawn. `seats` begins with you. `help`: some of it is on. `flags` are by move; that of a Tout is for its switch. `tip` is heard as the tip comes. */
export interface Picture {
  bar: string; stake: string; line: string; large: string; largeCard: number | null; largeSign: number | null; seats: SeatView[];
  outline: boolean; left: Button | null; right: Button | null; wide: boolean; dot: boolean;
  help: boolean; ask: Ask | null; flags: Record<number, Flag>; tip: string;
}
/** What stands behind a tip: what is said of it, one paragraph after another, and how much the KI is for each move, but for those that it hardly thinks of;
 * no `rows` during the bidding, nor where the engine has decided. `card` is null for a word. */
export interface More { title: string; says: string[]; rows: { move: number; card: number | null; words: string; part: number; isTip: boolean }[] }

/** A column of the strip, for the decision at this place in `Reviewed.steps`. `words` stand over it, and where there are none a bubble does. `mark` is 'asked' while the KI's
 * answer is still to come, and null where there is none. `won`: with open cards your side would have won from before your card on, and from after it, null where that is
 * not known; for a word there is no such line at all. */
export interface Column { step: number; words: string; mark: 'same' | 'other' | 'far' | 'asked' | null; won: [boolean | null, boolean | null] | null }
/** One of the other three just before your move: who he is and what he was in this deal, and his hand, `gap` of it before the gap. `lies` is his card in the trick,
 * which may have led it, have taken it in the end, or have come only after yours (`later`). */
export interface Other { place: Place; name: string; tag: string; lies: number | null; led: boolean; takes: boolean; later: boolean; hand: number[]; gap: number }
/** A card of yours there. `open`: it might have gone, and so can be asked about; `closed`: it might not; for a word it is neither. `lies`: you had led it already as you were
 * asked for the word. `asked`: what is said is about this one. */
export interface Own { card: number; open: boolean; closed: boolean; played: boolean; lies: boolean; asked: boolean; flag: Flag | null }
/** An answer that there was to a question, in full and as short as beside the sign of its `suit`. */
export interface Reply { move: number; words: string; short: string; suit: number | null; said: boolean; flag: Flag | null }
/** What is drawn of a review: of the whole deal its title, which is only heard, what was played and for what stake, and in the line `count` how it ended and how often you did
 * what the KI would have done; and of the step on show, which is the column `at`, or -1 while there is none, how all four hands lay, and what there is to be said of it. `had`
 * is what both sides had before a card, or the question to which a word was the answer. Of what is said a card's name or the like comes first (`about`), what is not `known`
 * stands in place of something that is still to come, and `press` is on the button that `does` bring the KI, or stop it. */
export interface Past {
  title: string; played: string; stake: string; count: string; columns: Column[]; at: number; spoken: string; earlier: boolean; later: boolean;
  trumps: number[]; had: string; took: string; others: Other[]; hand: Own[]; gap: number; answers: Reply[];
  says: { about: string; words: string; known: boolean; press: { does: 'bring' | 'stop'; words: string } | null }[];
}

/** The hand under a finger, a mouse or a key: the card lifted, the card touched, where, and in which turn that touch began. */
export interface Press { lifted: number | null; down: number | null; x: number; y: number; turn: number }
