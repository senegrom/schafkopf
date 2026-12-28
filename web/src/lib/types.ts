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

/** Why a card or a game is closed: trump or `suit` is led; the called Sau is sought, or stays in the hand, or alone may be led of its suit; it is
 * your own; no plain card of `suit` is in your hand; you promised more. */
export interface Why { reason: 'trump' | 'suit' | 'sought' | 'stays' | 'only' | 'own' | 'missing' | 'less'; suit: number | null }

/** What a network is asked: what its player knows, and which moves are open. */
export interface Question { planes: Uint8Array; mask: Uint8Array }
/** What it says: its move; all open ones, in the order in which it likes them; and if it learned to say so who it thinks holds each card, three numbers a card,
 * for the others from the next to play on, of which only the distances count. */
export interface Answer { move: number; order: number[]; hands?: Float32Array }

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
  /** For a network that wants to play: if that place would be the first, with a hand too thin for a Rufspiel, the question which game it would name;
   * null for every other hand, and at every other turn. */
  doubt(): Question | null;
  /** The move to be made in place of the first of these, which are the open ones in the order in which a network likes them: another card if counting finds that
   * it is paid more, and of several the one that comes first. It counts from the fifth trick on, over any deals that fit; or from the fourth on, over those that
   * are likely by `hands`, which is who the network thinks holds each card. */
  counted(order: number[], hands?: Float32Array): number;
  /** The same in place of this move alone, for a network that needs rules of thumb beside the counting: as the last to play also a card that gives the other side
   * less or his own more, and of trumps that are thrown away the lowest that is worth as much. */
  corrected(move: number): number;
  free(): void;
}

export type Player = (deal: Deal, signal: AbortSignal) => number | Promise<number>;
/** `cards` is the id of a set of cards; `opponent` is who plays for the other three: the large network, the small one, or the engine's own player. */
export interface Settings { pace: 'ruhig' | 'normal' | 'flott'; twice: boolean; cards: string; opponent: 'gross' | 'klein' | 'einfach'; rules: Rules }
/** How it stands with the network that is chosen: `part` of its files has come. */
export interface NetworkStatus { state: 'off' | 'loading' | 'ready' | 'failed'; part: number }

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

/** What the session shows. `window`: the milliseconds left for Kontra; `anew`: dealt again, because the saved deal could not be read. */
export interface State {
  stage: 'dealt' | 'say' | 'named' | 'play' | 'full' | 'thrown' | 'sie' | 'bill';
  view: View; choices: number[]; bill: Bill | null;
  deal: number; totals: number[]; window: number | null; anew: boolean;
}

/** The deal as it is kept. The totals are by place, and those before this deal. */
export interface Saved { format: 1; rules: Rules; deal: number; seat: number; totals: number[]; cards: number[]; moves: number[] }

/** Which sheet is open. */
export type Open = null | 'said' | 'bill' | 'tricks' | 'settings';
/** What only the screen knows. `waits`: a new version. */
export interface Held { lifted: number | null; picked: number | null; tout: boolean; last: boolean; why: Why | null; sheet: Open; waits: boolean }

export interface Button { id: string; words: string; small: string; faint: boolean }
export interface SeatView { name: string; total: string; tag: string; won: number; next: boolean; words: string; card: number | null; led: boolean; takes: boolean }
/** What is drawn. `seats` begins with you. */
export interface Picture {
  bar: string; stake: string; line: string; large: string; largeCard: number | null; largeSign: number | null; seats: SeatView[];
  outline: boolean; left: Button | null; right: Button | null; wide: boolean; dot: boolean;
}

/** The hand under a finger, a mouse or a key: the card lifted, the card touched, where, and in which turn that touch began. */
export interface Press { lifted: number | null; down: number | null; x: number; y: number; turn: number }
