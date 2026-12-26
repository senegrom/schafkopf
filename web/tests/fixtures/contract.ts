/** What the page may count on from the modules of the game. It is only checked, never run (types.test.js). */
import { plain } from '../../src/lib/players.js';
import { press, stillLifted } from '../../src/lib/press.js';
import { gameOf, moveOf, pick, show } from '../../src/lib/screen.js';
import { TableSession } from '../../src/lib/session.js';
import { readSettings, writeSettings } from '../../src/lib/settings.js';
import { Store } from '../../src/lib/store.js';
import type { Deal, Game, Held, Picture, Player, Press, Saved, Settings, State, Why } from '../../src/lib/types.ts';

declare const storage: Storage | null;
declare const Engine: typeof Deal;

const player: Player = plain;
const settings: Settings = readSettings(storage);
const written: string | null = writeSettings(storage, settings, null);
const store: { newer: boolean; read(): Saved | null; save(record: Saved): void; changed(event: StorageEvent): void; close(): void } = new Store(storage, { conflict() {}, warning() {} });
const session: {
  state: State; choose(move: number): void; hurry(): void; hold(reason: 'sheet' | 'last' | 'away', on: boolean): void; next(): void; restart(): void;
  why(move: number): Why | null; sorted(game: number): { hand: number[]; gap: number; trumps: number[] }; dispose(): void;
} = new TableSession(Engine, { players: [null, player, player, player], store: store as Store, settings: () => settings, onChange: (state: State) => { void state; }, random: Math.random });
const shown: (state: State, held: Held) => Picture = show;
const moved: (id: string, state: State, held: Held) => number | null = moveOf;
const named: (n: number) => Game = gameOf;
const picked: (game: number, state: State, held: Held) => Partial<Held> = pick;
const pressed: (now: Press, event: { type: 'down' | 'move' | 'up' | 'cancel' | 'key'; card?: number; x: number; y: number; mouse: boolean; key?: string },
  hand: { cards: number[]; open: number[]; twice: boolean; turn: number }) => { now: Press; play?: number; closed?: number } = press;
const lifted: (before: number | null, hand: { cards: number[]; open: number[] }) => number | null = stillLifted;
void [written, session, shown, moved, named, picked, pressed, lifted];

// @ts-expect-error A sheet, the last trick or another app hold the game, and nothing else does.
session.hold('bill', true);
// @ts-expect-error A move is a number.
session.choose('32');
// @ts-expect-error The pace has three names.
writeSettings(storage, { ...settings, pace: 'quick' }, null);
