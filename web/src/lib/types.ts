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
 * it; your side has the trick already, for certain, or somebody can still be above; it takes it from your own side for nothing. Or the trick would be your side's, but a called
 * Sau of the other side still has to come and takes it (`comes` as well): this is only said by all that can be concluded. */
export type About = 'comes' | 'safe' | 'higher' | 'ruffed' | 'under' | 'top' | 'takes' | 'open' | 'misses' | 'ours' | 'oursOpen' | 'robs';
/** What else the card does: it seeks the called Sau of the other side, draws trumps, or runs away from your own Sau; it gives Augen to your side, or to the
 * others, or adds them to a trick that may still be yours; it is the lowest that surely takes the trick, or has the fewest Augen of all that may go, where
 * they could be lost; it is your last of a plain suit, or the first of one that anybody leads. */
export type Does = 'seeks' | 'draws' | 'runs' | 'smears' | 'gives' | 'adds' | 'lowest' | 'least' | 'frees' | 'fresh';
/** `who` are the places that `about` speaks of, else none: who can be above, or still take a trick that the card does not; beside `top` only by all that can be concluded. `count` is how many higher trumps
 * are out if it speaks of them, else 0, and `over` the highest card of its suit that is, or that called Sau which comes to a trick. `ours`: whether your side has the trick before this card, null if
 * you cannot know it, or lead. `there` are the Augen of the trick with this card. Of what it `does` at most two, in the order of the type, with the `suit`
 * that it is about, or the `points` that it gives. */
export interface Facts {
  about: About | null; who: Place[]; count: number; over: number | null; ours: boolean | null; there: number; does: { what: Does; suit: number | null; points: number }[];
}
/** A hand in one game: its trumps, the Ober and the Unter among them, the Sauen beside them, and the plain suits of which it has no card. */
export interface Strength { trumps: number; ober: number; unter: number; saus: number; free: number[] }
/** Whether somebody has any of the trumps, or of a plain suit: none for certain, one at least for certain, or both can be. */
export type Has = 'free' | 'has' | 'may';
/** Those who play together, by place, and the Augen in their tricks. `lacks` is how many they still need: to win, and once the others have `won`, to be out of Schneider. */
export interface Side { places: number[]; points: number; lacks: number; won: boolean }
/** What you can keep count of. All of it follows from the rules, from your own cards and from what everybody has said and played: what stands there as certain is so in every deal
 * that fits, and nothing certain is missing. `out` are the cards that are neither played nor yours, sorted as in a hand; `sorts` the same for the trumps, whose `suit` is null, and then
 * for each plain suit, with who has any. By place: `may` is what he can still have, `left` how many cards that are, and `free` of what he surely has none, and what was certain of that
 * before his last card. `taken` are the Augen in the tricks of each place, null in a Tout; `sides` yours and the other one, null in a Tout, and as long as you cannot know who plays
 * together; and `sau` who can have the called Sau, null if none was called, if she was played, or if she is yours. */
export interface Tally {
  out: number[]; sorts: { suit: number | null; out: number[]; has: Has[] }[]; may: number[][]; left: number[]; free: (number | null)[][];
  taken: number[] | null; sides: Side[] | null; sau: number[] | null;
}
/** The deal as whoever has the turn knows it, for the engine in the worker (reckoner.js): the cards that he has not seen lie in it as they may, and not as they
 * do. */
export interface Position { rules: Rules; cards: number[]; moves: number[] }
/** What counting makes of a card: the one to be played, and the network's second choice, null where another one is played or counting would not leave that one
 * either, had it come first. */
export interface Counted { card: number; second: number | null }
/** How much less a card brings on average than the KI's, by what counting makes of both, in points of the bill, and the error of that; and in how much of the deals it brings less, and more. */
export interface Less { card: number; less: number; error: number; worse: number; better: number }
/** When a card would have been the better one after all: if this place, counted from whoever had the turn, has this card; or, without one, if it has none of this suit, or of the trumps where there is no suit either. */
export interface Only { place: Place; card: number | null; suit: number | null }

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
  /** In a question for Kontra or Re the one that comes next if you say no and nobody else doubles: which card. null where you cannot pick one yet. */
  ifNo(): Question | null;
  /** Whether that place is asked for a yes, nobody holds the game yet, and its hand is too thin for a Rufspiel. */
  isThin(): boolean;
  /** The question to which whoever names his game now has last said yes, as it was asked; null where no game is being named. */
  beforeYes(): Question | null;
  /** The question for Kontra or Re to which whoever is asked for it once more now has said no before the lead, as it was asked; null where nothing is asked again. */
  beforeLead(): Question | null;
  /** What an open card of yours would do, null for any other; `counts`: by all that can be concluded, as in `tally`, wherever there is one. */
  facts(card: number, counts?: boolean): Facts | null;
  /** From the first card on, null before that and while something is asked, in a Sie, and if nobody played. */
  tally(): Tally | null;
  /** Your hand in game n. */
  strength(game: number): Strength;
  /** The move to be made in place of the first of these, which are the open ones in the order in which a network likes them: another card if counting finds that
   * it is paid more, and of several the one that comes first. It counts from the fifth trick on, over 16 of the deals that fit; or from the fourth on, over 16
   * that are likely by `hands`, and then only if it is paid more by more than chance. That is what a network says of the other hands: for each of the three from
   * the next to play on, a number for each card, the larger, the likelier. It is done in a moment, and stands in where the engine's worker does not come. */
  counted(order: number[], hands?: Float32Array | null): number;
  /** What that worker needs to count a card out, from the second trick on; null before that, and where a single card may go. */
  position(): Position | null;
  /** The same as `counted` in the worker, in such a position: over 64 deals in the second trick and 192 from the third on, which may take a second or two. */
  best(order: number[], hands: Float32Array | null): Counted;
  /** How much less each of the others would bring than the first of `order` in such a position, behind a tip and for whoever looks back at a deal: over 128 deals, others than those of `best`. null where
   * that takes too many positions. */
  apart(order: number[], hands: Float32Array | null): Less[] | null;
  /** When this open card would be better than `beside`, the one of the KI, in such a position: it is looked for in 200 deals, and told only if it shows again in 200 others. null where there is no such case, which is mostly so. */
  onlyIf(card: number, beside: number, hands: Float32Array | null): Only | null;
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
  /** Of a deal with real cards, by what `Real.restore` takes. The page says that nobody plays on, for people lay their cards down before the last one, so one that goes on is taken
   * too. Unless all cards are known, those of the others that nobody has seen stay `closed`, and nothing that is told hangs on where they are. */
  static real(rules: Rules, seat: number, hand: number[], entries: Entry[]): Review;
  /** Whether all four hands are known. */
  isOpen(): boolean;
  /** The deal as it stood in the end; and its bill, null if it was thrown in or ended before its last card. */
  view(): View;
  bill(): Bill | null;
  /** The places of all who can be the partner in a Rufspiel, by what is known in the end: one if that is certain, and none in any other game. */
  partners(): Place[];
  /** Your decisions in the order of play, [] after a Sie. Below, `step` is the place in this list, from 0. */
  steps(): Step[];
  /** The deal as it stood just before your move, to be asked for all that it told you then, and to be freed by whoever asks for it. */
  at(step: number): Deal;
  /** What each place held just before your move, sorted as in `View.hand`, but for what stays closed; and how many cards that is. */
  hands(step: number): number[][];
  closed(step: number): number[];
  /** The Augen that each place had taken by then. */
  points(step: number): number[];
  /** The trick to which you played this card as it ended, or as far as it came, null for a word. */
  after(step: number): (Trick & { points: number }) | null;
  /** What each open card comes to, in any order; null for a word, where not all cards are known, and where counting it out takes more than `most` positions. */
  reached(step: number, most: number): Reached[] | null;
  free(): void;
}

/** What is entered at a real table: who it was, and his move by the numbers of `Deal`, or 59 for a Sie that he lays open. Kontra and Re are asked of all four at
 * once: that is one entry, the 57 of whoever says it, or the 32 of nobody. */
export interface Entry { place: Place | null; move: number }
/** Which entry cannot have been, by its number from 0 on and by its place, and why. `turn`: somebody else has the turn, or something else is asked. `yours`: you have
 * that card yourself; and `theirs`: you are to have played it, and it is none of yours. `fallen`: it has been played already. `shown`: he had nothing of `suit` when it
 * was led, or no trump, if that is null. `kept`: he did not bring the called Sau when she was sought. The reasons of `Why`: by what one knows of his cards the rules
 * close it to him, and `own` is the called Sau with whoever has called her. `never`: with all that was said and played before it cannot have been. */
export interface Refused {
  at: number; place: Place | null; reason: Why['reason'] | 'turn' | 'yours' | 'theirs' | 'fallen' | 'shown' | 'kept' | 'never'; suit: number | null;
}
/** A deal with real cards. You have the phone: it knows your eight cards, and what everybody says and plays you enter. What a `Deal` offers for your own place is there
 * too and gives the same answers. While somebody else has the turn there is no `question`, and nothing is `counted`: that is an Error, since it would hang on his cards.
 * As soon as Kontra or Re is asked for, the question stands before you, whoever says it in the end. */
export declare class Real {
  private constructor();
  /** `seat` is as in `Deal.fresh`. With Klopfen the four cards that you see before it come first in your hand. */
  static begin(rules: Rules, seat: number, hand: number[]): Real;
  /** Begun anew with as many of the entries as you like, from the first one on; or with another hand, if a card of your own was entered wrongly. If one of them cannot
   * have been, that is thrown as an Error; `play` would say why. */
  static restore(rules: Rules, seat: number, hand: number[], entries: Entry[]): Real;
  entries(): Entry[];
  /** All that can come next, as far as you can know, and each of them is taken: first what can be said, then the cards, trumps first. The first one tells whose turn it
   * is, or with nobody's that all four are asked. If it is a single one, nobody has to be asked. [] at the end. */
  open(): Entry[];
  /** Enters it; or says why it cannot have been, and then nothing has changed. */
  play(entry: Entry): Refused | null;
  /** Puts this entry in the place of number `at`. If its card has been entered elsewhere too, the two change places; and of two Kontras, or two Re, the other one
   * goes. All the rest stays, in its order, if it can still have been so; if not, nothing changes, and you are told the first entry that cannot. Only a no that
   * nobody hears, to Kontra, to Re or to a late Tout, comes and goes with its question: with another word or another game there can be more entries then, or fewer. */
  exchange(at: number, entry: Entry): Refused | null;
  /** By place the cards that he can still have, trumps first; `open` has only those of them that he can play now. */
  may(): number[][];
  /** The whole deal, as `Deal.restore` takes it, once all 32 cards have been seen or can be concluded; else null, and so for good after a Sie or if it was thrown in. */
  record(): { cards: number[]; moves: number[] } | null;
  /** What is certain of a game that goes on, however the cards lie; null before it is named, and once it is over. */
  soFar(): SoFar | null;
  free(): void;
}
/** `told` is the game as `price` takes it: the partner only if no other can be he, that a Tout is lost with the first trick of somebody else, and never the Augen; its `runs` are the
 * fewest Laufende that there can be, and those of `SoFar` the fewest and the most, 0 for too few to count. `taken` are the Augen in the tricks of each place. */
export interface SoFar { told: Told; runs: [number, number]; taken: number[] }
export interface Real extends Pick<Deal, 'view' | 'choices' | 'why' | 'sorted' | 'bill' | 'best' | keyof Seen> {}

export type Player = (deal: Deal, signal: AbortSignal) => number | Promise<number>;
/** `cards` is the id of a set of cards; `opponent` is who plays for the other three: the large network, the small one, or the engine's own player. `tips` come
 * never, only to warn you of a card that you lift, on request or with every question, and `shares` go with them; `tally`: what you can keep count of is on show, here and at the real table; `offered` is in how many deals the page has offered its help, and `offeredIn` the last
 * of these by its number, null before the first. `realTips`: whether there are tips at the real table, null until somebody has come there, who is told what they cost first. */
export interface Settings {
  pace: 'ruhig' | 'normal' | 'flott'; twice: boolean; cards: string; opponent: 'gross' | 'klein' | 'einfach';
  tips: 'aus' | 'warnen' | 'wunsch' | 'immer'; shares: boolean; tally: boolean; offered: number; offeredIn: number | null; realTips: boolean | null; rules: Rules;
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
 * `Deal.best` wants it. */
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
/** The engine once more, in a worker of its own, for whatever may take longer than a picture (reckoner.js). It starts at the first question, or as it is woken for
 * one that will come soon. Whoever gets no answer gets an Error with `missing`: the worker fails, is too slow or was let go, or nobody waits any more. */
export declare class Reckoner {
  constructor(create?: () => Worker);
  wake(): void;
  /** `Deal.best` in this position. For a while after the worker has failed that is an Error at once, and then it is tried again. */
  best(position: Position, order: number[], hands: Float32Array | null, how: How): Promise<Counted>;
  /** `Deal.apart` in this position, for a tip or a deal that is over. */
  apart(position: Position, order: number[], hands: Float32Array | null, how: How): Promise<Less[] | null>;
  /** `Deal.onlyIf` in this position, for a deal that is over. */
  onlyIf(position: Position, card: number, beside: number, hands: Float32Array | null, how: How): Promise<Only | null>;
  /** `Review.reached` of a deal that is over, null where it takes too many positions. */
  reached(kept: Kept | RealKept, step: number, signal: AbortSignal): Promise<Reached[] | null>;
  /** Lets the worker go. */
  stop(): void;
}

/** All of a deal that help is ever given. Nothing in it hangs on how the cards lie that you cannot see, and none of it is a rule of thumb. */
export type Seen = Pick<Deal, 'question' | 'ifYes' | 'ifNo' | 'beforeYes' | 'beforeLead' | 'position' | 'counted' | 'facts' | 'strength' | 'tally'>;
/** What of that the KI is asked by, and has counted. */
export type Asks = Pick<Seen, 'question' | 'beforeYes' | 'beforeLead' | 'position' | 'counted'>;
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
/** One function for the strong opponents, for your tip and for the review, so that neither names a card which they would not play themselves. `second` is the KI's second
 * choice if it is nearly as much for that, unless counting would play another card in its place; null where counting has put one in place of the first, and for the table,
 * which has no use for it. `apart` is for a tip and for the review, and null for the table and where nothing can be counted: it has counted how much less the other cards would bring
 * than this one. `onlyIf` is for the review alone, in the same positions: it has it looked for when one card would have been better than another. Until they are called that takes no time. */
export type Advise = (seen: Asks, how: How) => Promise<Advice & { second: number | null; apart: Apart | null; onlyIf: OnlyIf | null }>;
export type Apart = (signal: AbortSignal) => Promise<Less[] | null>;
export type OnlyIf = (card: number, beside: number, signal: AbortSignal) => Promise<Only | null>;
/** The tip for the position `at`. There is `none` until it is asked for, or for the reason that `missing` gives. `asked` means that the answer takes a while. One that is `quiet` has come only
 * to warn you: nothing of it is shown until you lift a card that costs something, or want it; and `isWarned` stays from the first such card on.
 * As you are asked whether you play, `game` is the advice which game it would be. With a card come its `facts`, and with everything that is said your `hand` in
 * the game that is named, or would be, and with a "Weiter" as in a Rufspiel. `second` is as in `Advise`, and `reason` the rule of thumb by which the tip can be
 * explained, if there is one.
 *
 * `costs` are the points of the bill that each other open card brings less than this one on average, by card, 0 where that is hardly any difference (cost.js). It is null until somebody looks
 * behind the tip, or is to be warned, and as long as that is `weighing`; for a word, in the first trick, and where it did not come. `against` are the cards of the first trick that the KI
 * is clearly against; while you are asked for Kontra and could play one already, by what it would say after a "Nein", and then only for whoever is to be warned. */
export interface Tip {
  at: State['at']; state: 'none' | 'asked' | 'there' | 'quiet'; missing: Without | null;
  advice: Advice | null; game: Advice | null; facts: Facts | null; hand: Strength | null; second: number | null; reason: Reason | null;
  weighing: boolean; costs: Record<number, number> | null; against: number[]; isWarned: boolean;
}
/** Asks for your tips (adviser.js), and tells of each change; null while they are off. */
export declare class Adviser {
  /** `status` is that of the large network, and `counts` whether you keep count of the cards: then the tip says of its card what follows from that too. */
  constructor(parts: { advise: Advise; status: () => NetworkStatus; when: () => Settings['tips']; counts?: () => boolean; onChange(tip: Tip | null): void });
  /** To be called with every picture of the session, and when a setting or the network has changed. What was asked for another position is dropped, and the
   * same one is asked again only if there is no tip for it and none on its way. Of the session it reads what is yours to know, null while nothing is asked
   * of you; it stops the time for Kontra while you look at a tip; and it says when you have been shown one, or were warned. `lifted` is the card that you have lifted: whoever is to be
   * warned has it called as he lifts one or puts it down, too. */
  look(state: State, session: { peek<T>(read: (seen: Seen) => T): T | null; hold(reason: 'tip', on: boolean): void; tipped(): void }, lifted?: number | null): void;
  /** You ask for a tip. */
  want(): void;
  /** You look behind the tip that is there: from the second trick on it is counted what the other cards cost beside it. */
  weigh(): void;
  /** Nobody plays here any more. */
  drop(): void;
}

/** A deal that is over, as it is kept: its number and your place as in `Saved`, the cards as they were dealt, which tell one deal from another, and every move;
 * what it paid you; whether a tip was shown in it; and what a review has found. */
export interface Kept { deal: number; seat: number; cards: number[]; moves: number[]; paid: number; tipped: boolean; found: Found | null }
/** The same of a deal with real cards: `name` tells it from another, also once it was put right; your eight cards, and what was entered. `told` is the bill that somebody has told for it
 * where it has ended early, else null; `paid` is what you got by that, or by the engine's own. */
export interface RealKept { name: string; deal: number; seat: number; hand: number[]; entries: Entry[]; told: Told | null; paid: number; tipped: boolean; found: Found | null }
/** What a review has found, so that it is there at once when the deal is opened again. `net` is the KI that was asked, by its network and by what is made of that
 * (advise.js): what another one says is asked anew, while what was counted with open cards stands. Of each step that the engine has, in their order, also of those that are left out (`Reviewed`): the mark; what the KI would have done and by what,
 * and which game it would have been, with its shares in thousandths by move; and what each open card comes to, `tricks` being 8 for all of them, 0 for none and
 * else 4. `reached` is null as long as it was not counted, and empty where that takes too long. So are the `costs`, in points by card, which are empty wherever there are none. `often` has for each card that costs something
 * in how many of a thousand deals it brings less, and more; and `only` when your own would have been the better one, empty if there is no such case. Both are null as long as nobody has looked for them, and older versions did not know them, nor do they mind them: what they have
 * kept is told as it stands, and only the rest is counted. Only review.js reads it. */
export interface Found {
  net: string;
  steps: {
    like: Like | null; move: number | null; by: Advice['by'] | null; shares: [move: number, thousandths: number][]; game: [move: number, thousandths: number][];
    reached: [card: number, points: number, paid: number, tricks: number][] | null; costs: [card: number, points: number][] | null;
    often?: [card: number, worse: number, better: number][] | null; only?: [place: number, card: number | null, suit: number | null] | [] | null;
  }[];
}
/** The deals that are kept, the last 60 of each kind, those of the real table under a `key` of their own (deals.js). */
export declare class Deals<Of extends Kept | RealKept = Kept> {
  constructor(storage: Storage | null, key?: string);
  /** In the order in which they were played. */
  all(): Of[];
  /** Keeps a deal that is over, each only once. One of the real table that was put right takes its own place. */
  add(kept: Of): void;
  /** Takes the one of this name out, since it goes on, or was none that leaves anything to look back at. */
  drop(name: string): void;
  /** The bill that was told for the one of this name is another one now. */
  billed(name: string, told: Told, paid: number): void;
  /** Keeps what was found in it, unless it was put right since. */
  found(kept: Of, found: Found): void;
}

/** Your move beside the KI's: the same, or a card that makes no difference beside its own (alike.js); another one; or another one that is `far` off: from the second trick on as it has cost
 * something, and before that, as of a word, as the KI gave it under 5 in 100 and its own 60 or more. And where there is nothing to be compared, since the KI has never learned
 * it: with a hand on which it would have `passed` it names no game, and it hardly ever names a game as a `tout`. */
export type Like = 'same' | 'other' | 'far' | 'passed' | 'tout';
/** One of your decisions, as far as the review has come with it. There from the start: the deal as you had it (`view`); every move that was an answer to the
 * question, without the cards that could be picked instead of a Kontra or a Re; what each open card does; and `hands`, `closed`, `points` and `after` as in `Review`. `unseen` are all the closed cards, of which nobody knows who had which. `lies` is your own
 * card where you had led already as you were asked for a word, else null.
 *
 * `asking`: the KI's answer is still to come. `like` is null until then, and where it does not come; `advice`, `game` and `reason` are those of a tip,
 * and null as long as `like` is null, and where it is 'passed'. `counts`: the step stands in the strip. A "Weiter" or "Nein" does not once the KI has said
 * the same and was sure to 99 in 100, unless you had nothing else to decide, or it has been on show by then, and so the step on show always does; and `tells`: it is one of
 * those by which is told how often you did as the KI, which such a word is not, shown or not. `hand` is what you held, for a word: in the game that is named; in the
 * auction in the one that you have named in the end, else in the one that the KI would name, and where that is not known in a Rufspiel.
 *
 * `counting`: what the cards come to is still to come. `reached` is null until then, for a word, and where it takes too long.
 *
 * `weighing`: the KI has answered, and what your card has cost is still to come: until then `like` is no more than 'other'. `costs` is null until then, for a word, in the first trick and where it
 * takes too long: how many points of the bill each open card but the KI's brings less than that one on average, by card, 0 where that is hardly any difference. `often`: in how many of a thousand deals each of them that costs something brings less than the KI's, and more; null as
 * long as that is not known.
 *
 * `seeking`: something is still to come that only says where these points come from. `only`: when your own card would have been the better one, if it costs something; null until that was looked for, and where there is no such case. `room`: for what of all that the step on show keeps
 * its room, since it was still to come there: for what a card costs and all behind it, or for that last one alone. */
export interface Judged extends Step {
  view: View; open: number[]; facts: Record<number, Facts>; hands: number[][]; closed: number[]; unseen: number[]; points: number[]; after: (Trick & { points: number }) | null;
  lies: number | null; asking: boolean; like: Like | null; advice: Advice | null; game: Advice | null; reason: Reason | null; counts: boolean; tells: boolean; hand: { game: Game; strength: Strength } | null;
  counting: boolean; reached: Reached[] | null; weighing: boolean; costs: Record<number, number> | null;
  often: Record<number, [worse: number, better: number]> | null; seeking: boolean; only: Only | null; room: 'costs' | 'only' | null;
}
/** What a review has to know of a bill. Of a deal with real cards that has ended early it is made of what was told: `side` is null where nobody knows who played together, and `points`
 * where nobody has said that they were counted; of `paid` your own is told alone. */
export interface Ended { side: Place[] | null; points: number[] | null; paid: number[] }
/** What the review shows (review.js): a deal that is over, how it stood in the end, with its bill or null if it was thrown in, and all your decisions in the
 * order of play, but for a Kontra, Re or Tout where the bill of a deal that ended early says otherwise than was told at the table. `isOpen`: all four hands are known; otherwise nothing is told of what it would have come to with open cards. `on` is the one on show, and null for the first second at most, until it is known where to begin: at the last card with which you have lost the deal, else at
 * the first that is 'far', else at the first that counts, or that is a card as long as the KI has not said something of each. `earlier` and `later`: there is a step to go
 * to, in this deal or in one that was kept before or after it. */
export interface Reviewed { kept: Kept | RealKept; isOpen: boolean; over: View; bill: Ended | null; steps: Judged[]; on: number | null; earlier: boolean; later: boolean }
/** Goes through a deal that is over (review.js): asks the KI about every decision, and has it counted what your cards have cost and what every card comes to, the step on show first, and after all of that when one of yours
 * that has cost something would have been the better one; and tells of each change; null once it is closed. */
export declare class Reviewer {
  /** `deals` are those that one can go on to from there: of the page's own table, or of the real one. `status` is that of the large network, and `net` its name as in `Found`; `needs` is told as a deal is opened of which that has not said everything yet. `isBrief`: nobody
   * looks at the deal, so the KI is asked only for what the sum of what your cards have cost hangs on, and nothing is counted with open cards. `Engine` is another one than that of the page, for the tests. */
  constructor(parts: { advise: Advise; status: () => NetworkStatus; net: string; needs(): void; reckoner: Pick<Reckoner, 'reached'>; deals: Pick<Deals<Kept | RealKept>, 'all' | 'found'>;
    isBrief?: boolean; onChange(reviewed: Reviewed | null): void }, Engine?: typeof Review);
  /** Whether you had anything to decide in this deal. */
  has(kept: Kept | RealKept): boolean;
  /** What a list says of it, by what was found, without asking anybody. */
  sumUp(kept: Kept | RealKept): Summed;
  /** Looks at this deal, in place of the one that was open. */
  open(kept: Kept | RealKept): void;
  /** Another step is looked at, by its place in `steps`. */
  show(step: number): void;
  /** To the step before or after, of those that count, and from the first or the last on into the deal before or after. */
  go(by: -1 | 1): void;
  /** To be called when it stands otherwise with the network. */
  look(): void;
  /** Somebody plays on from here at the side table: the deal stays open at its step, but nothing is asked, counted or kept until he is back. */
  rest(isResting: boolean): void;
  /** Nothing more is asked or counted, and what was found is kept. */
  close(): void;
}

/** What your cards have cost in a deal (sum.js), in points of the bill: null where nobody can know it; and `isTold`: that is what the look back says. Else it says how often you did `same` as the KI, of so many
 * `judged` decisions. */
export interface Sum { cost: number | null; isTold: boolean; same: number; judged: number }
/** What a list says of a deal that is over: how it stood in the end, null where the engine cannot follow it any more; its bill, null if it was thrown in; whether you had anything to decide in it; and the sum, null as
 * long as the KI that the page has now was not asked for all of it. */
export interface Summed { kept: Kept | RealKept; over: View | null; bill: Ended | null; decided: boolean; sum: Sum | null }
/** The same in the list, with what tells it from the others there. */
export interface Listed extends Summed { key: string }
/** How far somebody has come who goes through them: he is at the deal with this `key`, the `nth` of so many; or the KI is still on its way, and `part` of it has come. */
export interface Round { nth: number; of: number; key: string | null; part: number | null }
/** The list of the deals that are over, and who has the KI judge those that it has not judged yet (auditor.js), one after the other. */
export declare class Auditor {
  /** The parts are those of a `Reviewer`. `onChange` is told how far he has come, and null at the end, with whether the KI has gone or did not come. */
  constructor(parts: { advise: Advise; status: () => NetworkStatus; net: string; deals: Pick<Deals<Kept | RealKept>, 'all' | 'found'>; onChange(round: Round | null, isLost?: boolean): void }, Engine?: typeof Review);
  /** As they are kept now, the newest first. */
  all(): Listed[];
  readonly isOn: boolean;
  /** Somebody has pressed for it. */
  start(): void;
  /** To be called when it stands otherwise with the network. */
  look(): void;
  /** One of the deals is looked at, and nothing is asked until that is over. */
  rest(isResting: boolean): void;
  halt(): void;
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
export interface Evening { format: 1; totals: number[]; bills: Written[]; early?: { known: Early; told: Told } }
/** `deal` is the name of a deal that was told at the real table, and stands there for one bill at most. */
export interface Written { told: Told; paid: number[]; deal?: string }
/** A deal at the real table that ends before its last card, with all that is certain of it, and its name. */
export interface Early extends SoFar { deal: string }
/** What is on the sheet for such an evening (real.js): the game that is being told, whether that has `begun`, and what comes of it; what can be told beside the rest, of
 * the two numbers on either side, less first; `news` for a moment, why something cannot be, what is still to be told, that the game was written down, that the last
 * one was taken back or the sheet was cleared, or that there is nothing to take back; what each place has by now, without this game; the bill that was written last,
 * null if there is none, its game null if that cannot be read any more; `asks`: whether all of it shall go, or whether a game shall be written `twice`, once told by hand and once at
 * the real table; whether the browser keeps it; whether a `newer` version of the page has written there; and `early` a deal of the real table that is being told here to its end. For
 * that one `begun` is what goes beyond what the table knows. */
export interface Ledger {
  told: Told; begun: boolean; priced: Priced; open: Record<'tout' | 'schwarz' | 'kontra' | 're', boolean> & Record<'points' | 'runs', [boolean, boolean]>;
  news: { what: 'cannot' | 'lacks'; part: keyof Told } | { what: 'written' | 'back' | 'cleared' | 'nothing' } | null;
  totals: number[]; last: { told: Told | null; paid: number[] } | null; asks: boolean | 'twice'; saved: boolean; newer: boolean; early: Early | null;
}
export declare class RealEvening {
  /** `price` asks the engine by the rules of the page; `onBill` is told of each bill for a deal of the real table that was told by hand, and what it paid each place. */
  constructor(parts: { price: (told: Told) => Priced; storage: Storage | null; onChange(real: Ledger): void; onBill(deal: string, told: Told, paid: number[]): void });
  readonly state: Ledger;
  /** Tells one part of the game. What does not go with it any more is asked anew, unless it is this that cannot be: then nothing changes, and `news` says why.
   * A Schwarz brings its Augen along, and takes them with it, unless somebody has counted them. */
  tell<Part extends keyof Told>(part: Part, value: Told[Part]): void;
  /** Tells the Augen as the field has them after a digit; it `goesOn` with those that were typed there just before. */
  type(points: number | null, goesOn: boolean): void;
  /** The next number that can be, above or below. */
  step(part: 'points' | 'runs', up: boolean): void;
  /** Adds the game to the totals, and begins anew. Gives back whether it is written: where something is missing, or it is asked first, it is not. */
  write(): boolean;
  /** Lays a deal of the real table on the sheet, or with null again what is told by hand, which has waited. */
  lay(early: Early | null): void;
  /** Clears what is told of a game that is not written. Without one it takes the last bill back, and lays its game on the sheet again. */
  back(): void;
  /** Adds a game that was entered card by card, in the place of the bill that this deal has had, and leaves the sheet as it is. */
  add(told: Told, deal: string): void;
  /** Takes the bill of such a deal back, whatever it says by now, and gives back whether there was one. One without a name is found by what it says. */
  drop(told: Told | null, deal?: string): boolean;
  /** Asks whether all shall go, or does not ask any more. Where nothing is written yet it only clears the sheet. */
  ask(on: boolean): void;
  /** All of it goes. */
  restart(): void;
  /** Another window has written, says the browser. */
  changed(event: Pick<StorageEvent, 'key'>): void;
  dispose(): void;
}

/** A word that hardly ever comes, and is told beside what is asked: that somebody has a Sie; that he plays too, and higher than who plays so far; Kontra, Re, and that it
 * shall be a Tout. */
export type Aside = 'sie' | 'higher' | 'kontra' | 're' | 'tout';
/** What is asked at a real table: who plays, which game, or which card. `place` is whose game or card it is, null for the first of these; `open` is all that can be told, and
 * `asides` what can be told beside it. */
export interface RealAsks { what: 'plays' | 'game' | 'card'; place: Place | null; open: Entry[]; asides: { word: Aside; open: Entry[] }[] }
/** Something that you have to decide yourself, with the deal as it stands then: what is asked, or one of the words beside it. */
export interface RealMine { about: 'plays' | 'game' | 'card' | Aside; state: State }
/** A card that lies or lay on the table, and the number of its entry: null where nobody has told it, since no other can have been. */
export interface RealCard { card: number; at: number | null }
/** The answer to the question who plays, or who says Kontra, or Re: the number of its entry, and who it was, null for nobody. */
export interface RealWord { at: number; place: Place | null }
/** What is being put right: the entry of this number, a card, the game, who plays, or who has said Kontra or Re; or one of your own eight cards. `was` is its move, and `open` what can
 * take its place. */
export interface RealChange { at: number | null; place: Place | null; was: number; about: 'card' | 'game' | 'plays' | 'kontra' | 're'; open: Entry[] }
/** What the line says for a moment: why an entry cannot have been, in which trick, from 1, if that is an earlier one, and whether it is the one that names the game; that two cards have changed places, or one was put
 * right; that a card is the only one that it can be; that nobody played; that the last bill was taken back; that you have eight cards already; who deals, if that has changed as it was asked who plays. */
export type RealNews = { what: 'refused'; refused: Refused; trick: number | null; isNaming?: boolean } | { what: 'deals'; place: Place } | { what: 'swapped'; cards: [number, number] } | { what: 'changed' | 'only' | 'thrown' | 'back' | 'eight' };
/** What is seen of a game with real cards (real-table.js). `at` is another number whenever something else has been told. In the stage `hand` it is asked who deals and which
 * cards you have, which stand in the order in which they were tapped; `asks` is what is asked after that; and in the end there is the `bill`.
 * `view` is the deal as it stands if what is taken to have been said has been. `tricks` are all of it, the one on the table at the end; and of the words that can
 * be put right `plays` is who has the game, `game` the number of the entry that names it, and `kontra` and `re` who has said them, or that nobody has. `isKept`: whether the browser keeps it; `newer`: whether a
 * newer version of the page has written there; `isEarly`: whether the deal has ended before its last card, and is being told on the sheet for the bill. */
export interface RealState {
  at: number; stage: 'hand' | 'asks' | 'over'; deal: number; dealer: Place | null; hand: number[];
  view: View | null; asks: RealAsks | null; mine: RealMine[]; tricks: { cards: (RealCard | null)[]; led: Place; best: Place }[]; plays: RealWord | null; game: number | null; kontra: RealWord | null; re: RealWord | null;
  change: RealChange | null; bill: Bill | null; canGoBack: boolean; isEarly: boolean; news: RealNews | null; isKept: boolean; newer: boolean;
}
/** Asks for your tips at a real table (real-tips.js): in place of the settings `isOn` says whether there are any. */
export declare class RealTips {
  constructor(parts: { advise: Advise; status: () => NetworkStatus; isOn: () => boolean; onChange(tips: (Tip | null)[]): void });
  readonly tips: (Tip | null)[];
  look(table: RealTable): void;
  want(index: number): void;
  drop(): void;
}
export declare class RealTable {
  /** `evening` has the totals, and `deals` whatever one can look back at; `Real` and `rules` are the engine's and the page's; `now` tells the time. */
  constructor(parts: { Real: typeof Real; rules: Rules; storage: Storage | null; evening: Pick<RealEvening, 'add' | 'drop' | 'lay' | 'write' | 'state'>; deals: Pick<Deals<RealKept>, 'add' | 'drop'>; now: () => number; onChange(state: RealState): void });
  readonly state: RealState;
  /** Whether somebody was at this table when the page was closed, in this same evening. */
  readonly wasOpen: boolean;
  /** Somebody has come to this table, or gone. */
  open(isOpen: boolean): void;
  /** Who deals, as long as nobody has said anything. */
  deals(place: Place): void;
  /** A tap on a card: into your hand or out of it; what is asked; or what takes the place of the one that is being put right. */
  tap(card: number): void;
  /** One of the entries that can be told now, with all that is taken to have been before it. */
  tell(entry: Entry): void;
  /** Nobody plays. */
  nobody(): void;
  /** Back to the last question that somebody has answered, and before the first of them card by card out of your hand; from an empty hand to the deal before this one. */
  back(): void;
  /** The entry of this number is to be put right; or one of your own eight cards. Where nobody has told it there is no number, and nothing to be put right, unless it
   * is `card` of your own hand. */
  change(at: number | null, card?: number | null): void;
  changeOwn(card: number): void;
  /** The deal ends before its last card, or goes on after all. As long as somebody is at this table it lies on the sheet of the evening, with all that is known of it. */
  early(isEarly: boolean): void;
  /** What was told there is the bill of this deal, and the next one comes, unless something is missing or asked first. */
  finish(): void;
  /** The next deal, for which the dealer has moved on; `writes`: the evening gets the bill of this one first. */
  next(writes: boolean): void;
  /** The deal that is over here, as it is kept for whoever looks back at it; null as long as it goes on, and after a Sie. */
  kept(): RealKept | null;
  /** You have been shown a tip in this deal. */
  tipped(): void;
  /** Reads what help may know of a decision of yours, by the number of its state. */
  peek<T>(at: State['at'], read: (seen: Seen) => T): T | null;
  /** What you can keep count of by now, by all that was told; null before the first card. */
  tally(): Tally | null;
  /** Another window has written, says the browser. */
  changed(event: Pick<StorageEvent, 'key'>): void;
  dispose(): void;
}

/** Something that has just become certain: these places have no trump any more, for which the suit is null, or nothing of a plain suit; nobody else has any of it; or this one has the
 * called Sau, as nobody else can. */
export type News = { what: 'free'; places: Place[]; suit: number | null } | { what: 'gone'; suit: number | null } | { what: 'sau'; place: Place; suit: number };
/** Why the KI does not guess: it is not your turn, or the network has no answer. */
export interface NoGuess { missing: 'turn' | Exclude<Missing, 'dropped'> | 'broken'; part: number }
/** Who the KI thinks has the cards that are out, for the position `at` (guess.js): `asked` for, or `there`, with how likely each of the 32 is with the places 1 to 3; or `none`, and why. */
export interface Guess { at: number; state: 'asked' | 'there' | 'none'; missing: NoGuess['missing'] | null; parts: number[][] | null }

/** Which sheet is open: `more` is what stands behind a tip, `out` the cards that are out, `guide` explains the marks, `review` looks back at a deal that is over, and `price` is the bill for a
 * game with real cards. */
export type Open = null | 'said' | 'bill' | 'tricks' | 'settings' | 'help' | 'more' | 'out' | 'guide' | 'review' | 'price' | 'earlier';
/** Why there is no tip, for the line to say; `part` of the network has come. */
export interface NoTip { missing: Exclude<Without, 'dropped' | 'single' | 'turn'>; part: number }
/** What only the screen knows. `why` stands in the line for a moment, `waits` is a new version. Once a deal is over: `part` is the line of the bill that is open,
 * by its place in `Bill.parts`; `decided`: you had something to decide in it, so there is a `review`; `asked` is the open card that you ask about there in place of
 * the one you played, and `explains`: its marks are explained over it. `tally` is what you can keep count of, null while that is off or there is nothing yet; `news` of it stand in the line for
 * a moment; `does` is what the lifted card does, by all of that; and `guess` is there once the KI was asked who has which card. `real` is the evening with real cards, once its sheet was opened. `earlier` is
 * the list of earlier deals, as long as it is open, also under a deal that was opened from it. */
export interface Held {
  lifted: number | null; picked: number | null; tout: boolean; last: boolean; why: Why | NoTip | null; sheet: Open; waits: boolean; tip: Tip | null;
  part: number | null; decided: boolean; review: Reviewed | null; asked: number | null; explains: boolean; tally: Tally | null; news: News | null; does: Facts | null; guess: Guess | null; real?: Ledger; earlier?: Earlier | null;
}

export interface Button { id: string; words: string; small: string; faint: boolean }
/** `free`: of what he surely has none, in place of the total; it is there only while you keep count, and never empty. */
export interface SeatView { name: string; total: string; tag: string; won: number; next: boolean; words: string; card: number | null; led: boolean; takes: boolean; free?: { suits: (number | null)[]; spoken: string } }
/** What stands over a card or on a button: the tip, or the network's share of another move; `spoken` goes with the name of the card. */
export interface Flag { kind: 'tip' | 'share'; words: string; spoken: string }
/** The button for a tip, then for what stands behind it, and before all that the offer of help: in the lower right corner of the table where the foot asks a
 * question, else on this side of the foot. */
export interface Ask extends Button { id: 'tip' | 'more' | 'help'; place: 'corner' | 'left' | 'right' }
/** The two fields at the table. `trumps` is their number over a row each for the Ober, the Unter and the suit, in which every card has its place: `by` tells whether the four signs stand there or
 * letters, after the letter or the sign of the row; `suits` are the plain ones, with Sau, Zehn and König; `augen` two lines, and `brief` one in their place where there is little room, both empty in a
 * Tout; `sau` whose the called one can be. `spoken` is what each of the two is called. */
export interface Fields {
  trumps: string; rows: { by: 'suit' | 'rank'; head: number; slots: Slot[] }[]; suits: { suit: number; out: number; slots: Slot[] }[]; augen: string[]; brief: string; sau: [string, string] | null; spoken: [string, string];
}
export interface Slot { card: number; isOut: boolean }
/** The sheet with all that is out. Each row has its name and number, and of each card who surely has it, or nothing; `who` says for all that is still out whether each of the three has any. The Augen
 * are two lines as in the field, none in a Tout, and the called Sau is a sentence, empty where there is nothing to be said. */
export interface Out {
  rows: { suit: number | null; words: string; spoken: string; cards: { card: number; with: string }[] }[]; augen: string[]; sau: string; names: string[]; who: { suit: number | null; words: string; has: Has[] }[];
}
/** What is drawn. `seats` begins with you. `help`: some of it is on; `flagged`: tips are, and the hand has room for their flags. `fields` are null while you do not keep count. `room` is where the button for a tip is not, but may still come in this position, so that its place is kept. `flags` are by move; that of a Tout is for its switch. `tip` is heard as the tip comes.
 * `warns` is heard in place of the line where that warns of the card that you have lifted, and else empty: it has the name of the card too, or the same words for two of them would be heard once. */
export interface Picture {
  bar: string; stake: string; line: string; warns: string; large: string; largeCard: number | null; largeSign: number | null; seats: SeatView[];
  outline: boolean; left: Button | null; right: Button | null; wide: boolean; dot: boolean;
  help: boolean; flagged: boolean; ask: Ask | null; room: Ask['place'] | null; flags: Record<number, Flag>; tip: string; fields: Fields | null;
}
/** What stands behind a tip: what is said of it, one paragraph after another, and how much the KI is for each move, but for those that it hardly thinks of;
 * no `rows` during the bidding. `card` is null for a word. From the second trick on there is one for every open card, where the engine has decided without a `part`; and `costs` says how it
 * stands with the points that each but the tip brings `less`: `asked` for, `there`, or `lost`; it is null where nobody can know them. */
export interface More {
  title: string; says: string[]; rows: { move: number; card: number | null; words: string; part: number | null; isTip: boolean; less: number | null }[]; costs: 'asked' | 'there' | 'lost' | null;
}

/** A column of the strip, for the decision at this place in `Reviewed.steps`. `words` stand over it, and where there are none a bubble does. `mark` is 'asked' while the KI's
 * answer is still to come, and null where there is none. `won`: with open cards your side would have won from before your card on, and from after it, null where that is
 * not known; for a word there is no such line at all. `less` stands in place of the mark 'far' where it is known what your card has cost. */
export interface Column { step: number; words: string; mark: 'same' | 'other' | 'far' | 'asked' | null; less: number | null; won: [boolean | null, boolean | null] | null }
/** One of the other three just before your move: who he is and what he was in this deal, and his hand, `gap` of it before the gap. `lies` is his card in the trick,
 * which may have led it, have taken it in the end, or have come only after yours (`later`). He held `closed` more cards that nobody has seen. */
export interface Other { place: Place; name: string; tag: string; lies: number | null; led: boolean; takes: boolean; later: boolean; hand: number[]; gap: number; closed: number }
/** A card of yours there. `open`: it might have gone, and so can be asked about; `closed`: it might not; for a word it is neither. `lies`: you had led it already as you were
 * asked for the word. `asked`: what is said is about this one. */
export interface Own { card: number; open: boolean; closed: boolean; played: boolean; lies: boolean; asked: boolean; flag: Flag | null }
/** An answer that there was to a question, in full and as short as beside the sign of its `suit`. */
export interface Reply { move: number; words: string; short: string; suit: number | null; said: boolean; flag: Flag | null }
/** What is drawn of a review: of the whole deal its title, which is only heard, what was played and for what stake, and in the line `count` how it ended and what your cards have cost
 * in all, or where that cannot be known how often you did what the KI would have done, with `ended` the first half of that by itself; and of the step on show, which is the column `at`, or -1 while there is none, how all four hands lay, and what there is to be said of it. `had`
 * is what both sides had before a card, or the question to which a word was the answer. Of what is said a card's name or the like comes first (`about`), what is not `known`
 * stands in place of something that is still to come, and `press` is on the button that `does` bring the KI, or stop it. `more` comes behind that later than all else, and then is heard by itself, as it is `spoken`. `room` is the longest that may come to stand there: it is not seen, and takes
 * its room as long as anything of that was still to come as the step came on show. */
export interface Past {
  title: string; played: string; stake: string; count: string; ended: string; columns: Column[]; at: number; spoken: string; earlier: boolean; later: boolean;
  trumps: number[]; had: string; took: string; others: Other[]; hand: Own[]; gap: number; answers: Reply[];
  says: { about: string; words: string; known: boolean; more?: { words: string; spoken: string }; room?: string; press: { does: 'bring' | 'stop'; words: string } | null }[];
}

/** The list of earlier deals while it is open: what is known of each, and whether it shows `only` those in which you have given something away. `round` is how far somebody has come who goes through them, null while
 * nobody does, and `isLost`: he has ended as the KI had gone, or did not come. `top`: so far the list was scrolled, and `at` is the
 * deal that was opened from it last. */
export interface Earlier { all: Listed[]; only: boolean; round: Round | null; isLost: boolean; top: number; at?: string }
/** What is drawn of it (earlier.js): a row for each deal, or in their place why there is `none`. `says` stands under what was `played` where there is no sum, and only what `opens` can be pressed. Over them the `line`
 * says what you give away on average, or how far he has come, and has `room` for the longest of that; `yours` is how many you have played yourself; and when he has `done` all of them, that is heard. `loads` is what the button says under its words unless he is on his way. */
export interface EarlierPicture {
  rows: { key: string; kept: Kept | RealKept; opens: boolean; number: string; played: string; says: string; tipped: boolean; paid: string; cost: string; spoken: string }[];
  none: string; only: boolean; line: string; room: string; yours: string; isOn: boolean; isLost: boolean; press: { words: string; small: string; faint: boolean }; loads: string; done: string;
}
/** What every press in it leads to. */
export interface OnEarlier { look(kept: Kept | RealKept, key: string): void; only(isOnly: boolean): void; recount(isOn: boolean): void; scrolled(top: number): void }

/** What only the screen of the real table knows: the card that is lifted; the word of which it is asked who has said it; which sheet is open, and behind which of the tips `more` is; the
 * tips themselves, by your decisions; how it stands with whoever gives them; what you can keep count of, null while that is off or there is nothing yet; and the guess of the KI, once it was
 * asked for one. `canLook`: there is a deal to look back at, as the menu was opened; and `back` is that deal while somebody does, with what `Held` has of the same, as
 * of the list of `earlier` ones. */
export interface RealHeld {
  lifted: number | null; aside: Aside | null; sheet: null | 'menu' | 'change' | 'said' | 'more' | 'out' | 'price' | 'guide' | 'review' | 'earlier'; more: number; tips: (Tip | null)[]; ki: NetworkStatus;
  tally: Tally | null; guess: Guess | null; canLook: boolean; back: { review: Reviewed; asked: number | null; explains: boolean; ki: NetworkStatus } | null; earlier?: Earlier | null;
}
/** A button there: with an `entry` it tells just that. */
export interface RealButton { id: string; words: string; entry: Entry | null; flag: Flag | null; faint?: boolean }
/** Somebody there. `isOld`: his card lies in the last trick, as nobody has led to the next one yet; `deals` is null once that cannot be told any more; `isChanged`: his card is the
 * one that is being put right. */
export interface RealSeat {
  place: Place; name: string; tag: string; won: number; next: boolean; card: RealCard | null; isTrump: boolean; led: boolean; takes: boolean; isOld: boolean; deals: boolean | null; isChanged: boolean;
}
/** What is drawn of a game with real cards. The `zone` lies between what is asked and your hand: the `keys` of all 32 cards, of which those that are `open` can be told, and in your
 * hand are `chosen`; the `games`; `who` it was; or on your own turn the `tip`, and where there are none the `fields` with what you can keep count of. `says` is what the KI would do, in full. `foot` are four places, each for one thing alone. */
export interface RealPicture {
  bar: string; stake: string; line: string; seats: RealSeat[]; zone: 'keys' | 'games' | 'who' | 'tip' | null; open: number[]; chosen: number[] | null; who: RealButton[];
  says: { title: string; lines: string[]; card: number | null } | null; fields: Fields | null; flags: Record<number, Flag>; tip: string; foot: (RealButton | null)[];
}

/** The hand under a finger, a mouse or a key: the card lifted, the card touched, where, and in which turn that touch began. */
export interface Press { lifted: number | null; down: number | null; x: number; y: number; turn: number }

/** What a deal came to when it counted: what it paid you, whether it was thrown in, and the Augen of your side, null where none are counted. */
export interface Then { paid: number; isThrown: boolean; points: number | null }
/** The side table (aside.js), a second evening beside your own. `now`, `held` and `hand` are those of a table; `round` is another number each time the deal is begun again. `then`: this is a deal
 * once more, and that is what it came to; or null where you `watch`, and the KI plays for you: by itself, as soon as the KI is there, with which it stands like that. */
export interface SideState {
  now: State; held: Held; hand: { hand: number[]; gap: number; trumps: number[] }; round: number;
  then: Then | null; watch: { isAuto: boolean; isReady: boolean; ki: NetworkStatus } | null;
}
export declare class SideTable {
  /** `opponent` plays for the other three, as at your own table; `status` is that of the large network; `bring` is told to load it once more, and `onDone` that you have seen enough. `from` is the
   * deal, before which of its moves it is played on, by you, and what it came to beside its price; without one you watch. */
  constructor(parts: { Deal: typeof Deal; opponent: Player; advise: Advise; status: () => NetworkStatus; settings: () => Settings; random: () => number; bring(): void; onDone(): void; onChange(state: SideState): void },
    from: { kept: Pick<Kept, 'deal' | 'seat' | 'cards' | 'moves' | 'paid'>; at: number } & Omit<Then, 'paid'> | null);
  readonly state: SideState;
  press(id: string): void;
  sheet(wanted: Open): void;
  lift(card: number | null): void;
  play(card: number): void;
  closed(move: number | null): void;
  pick(game: number): void;
  tout(isTout: boolean): void;
  part(line: number | null): void;
  hurry(): void;
  /** Watching: from the bill to the next deal; the move that waits; and whether they are made by themselves. */
  nextDeal(): void;
  nextMove(): void;
  auto(isAuto: boolean): void;
  /** The KI is asked once more, or loaded once more. */
  retry(): void;
  /** It stands otherwise with the KI, or with what is set. */
  look(): void;
  /** Counting was switched on or off in another window. */
  recount(): void;
  /** Reads what may be known of the position on the screen, as at your own table. */
  peek<T>(read: (seen: Seen) => T): T | null;
  /** Whether anybody sees the page. */
  seen(isSeen: boolean): void;
  dispose(): void;
}
/** What stands under the foot while the KI plays for you. */
export interface Controls { isAuto: boolean; canRun: boolean; canStep: boolean; hasMore: boolean; isLost: boolean }
