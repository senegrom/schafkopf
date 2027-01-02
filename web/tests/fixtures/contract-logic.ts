/** What the page may count on from the logic of help, held to types.ts. It is only checked, never run (types.test.js). */
import { adviceFrom } from '../../src/lib/advise.js';
import { Adviser as Asking } from '../../src/lib/adviser.js';
import { helped, opponents, strong } from '../../src/lib/players.js';
import { TableSession } from '../../src/lib/session.js';
import { readSettings, writeSettings } from '../../src/lib/settings.js';
import { shares } from '../../src/lib/shares.js';
import type { Store } from '../../src/lib/store.js';
import type { Advise, Adviser, Deal, NetworkClient, Player, Position, Reckoner, Settings, Share, State, Tip } from '../../src/lib/types.ts';

declare const storage: Storage | null, store: Store, network: NetworkClient, reckoner: Reckoner, Engine: typeof Deal;

const parts: (ratings: Float32Array, mask: Uint8Array) => Share[] = shares;
/** One and the same for your tips and for the strong opponents. */
const advise: Advise = adviceFrom({ network, reckoner });
const settings: Settings = readSettings(storage);
const isKept: boolean = writeSettings(storage, { tips: 'wunsch', shares: true, offered: settings.offered + 1 });
const player: Player = opponents(() => settings.opponent, { gross: strong(advise), klein: helped(network) });

const Tips: typeof Adviser = Asking;
const adviser: Adviser = new Tips({ advise, status: () => network.status, when: () => settings.tips, onChange: (tip: Tip | null) => { void tip; } });
const session = new TableSession(Engine, { players: [null, player, player, player], store, settings: () => settings, onChange: (state: State) => adviser.look(state, session, state.view.hand[0] ?? null), random: Math.random });
/** Which position it is, and whether the line of time stands still. */
const now: { at: number; stands: boolean } = session.state;
const read: { mask: Uint8Array } | null = session.peek(seen => seen.question()), known: Position | null = session.peek(seen => seen.position());
session.hold('tip', true);
session.tipped();
void [parts, isKept, now, read, known];

// @ts-expect-error Help is not told how the hidden cards lie.
session.peek(seen => seen.record());
// @ts-expect-error Nor has it the rules of thumb that the small network needs at the table: neither what they make of a card,
session.peek(seen => seen.corrected(0));
// @ts-expect-error nor whether a hand is too thin.
session.peek(seen => seen.isThin());
// @ts-expect-error The careful player's word is none for a tip either.
session.peek(seen => seen.plain(0));
writeSettings(storage, { tips: 'warnen' });
// @ts-expect-error There are four ways to have tips, and none has another name.
writeSettings(storage, { tips: 'warn' });
