/** What the engine, the session and the components hand to each other. Cards are numbers, suit times eight and rank; places are 0 you, 1 left,
 * 2 opposite, 3 right. */
export type Place = 0 | 1 | 2 | 3;
export interface Rules { farbwenz: boolean; geier: boolean; kontra: boolean; partnerRe: boolean; klopfen: boolean; ruf: number; solo: number; extra: number }
export interface Game { kind: 'ruf' | 'farbwenz' | 'geier' | 'wenz' | 'solo' | 'sie'; suit: number | null; tout: boolean }
export type Word = 'weiter' | 'spiele' | 'auch' | 'selbst' | 'haette' | 'game' | 'tout' | 'kontra' | 're' | 'klopfe';
export interface Said { place: Place; word: Word; class: number; game: Game | null }
export interface Trick { cards: (number | null)[]; led: Place; best: Place }
export interface View {
  phase: 'knock' | 'say' | 'name' | 'kontra' | 're' | 'tout' | 'play' | 'over';
  dealer: Place; turn: Place | null;
  hand: number[]; gap: number; hidden: number;
  trumps: number[]; said: Said[];
  holder: Place | null; promised: number;
  yes: { word: Word; class: number; least: number } | null;
  game: Game | null; declarer: Place | null; partner: Place | null;
  stake: number; trick: Trick | null; last: Trick | null; won: number[]; sie: number[] | null;
}
export type Part = 'game' | 'schneider' | 'schwarz' | 'laufende' | 'tout' | 'sie' | 'klopfen' | 'kontra' | 're';
export interface Bill {
  side: Place[]; won: boolean;
  points: [number, number]; tricks: [number, number];
  parts: { what: Part; count: number; value: number; times: number }[];
  value: number; paid: number[]; all: (Trick & { points: number })[];
}
export interface Why { reason: 'trump' | 'suit' | 'sought' | 'stays' | 'only' | 'own' | 'missing' | 'less'; suit: number | null }

export interface Settings { pace: 'ruhig' | 'normal' | 'flott'; twice: boolean; rules: Rules }
export interface State {
  stage: 'dealt' | 'say' | 'named' | 'play' | 'full' | 'thrown' | 'sie' | 'bill'; view: View; choices: number[]; bill: Bill | null;
  deal: number; totals: number[]; window: number | null; anew: boolean;
}
export type Open = null | 'said' | 'bill' | 'tricks' | 'settings';
export interface Button { id: string; words: string; small: string; faint: boolean }
export interface Held { lifted: number | null; picked: number | null; tout: boolean; last: boolean; why: Why | null; sheet: Open; waits: boolean }
export interface SeatView { name: string; total: string; tag: string; won: number; next: boolean; words: string; card: number | null; led: boolean; takes: boolean }
export interface Picture {
  bar: string; stake: string; line: string; large: string; largeCard: number | null; largeSign: number | null; seats: SeatView[];
  outline: boolean; left: Button | null; right: Button | null; wide: boolean; dot: boolean;
}
export interface Press { lifted: number | null; down: number | null; x: number; y: number; turn: number }
