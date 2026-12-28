/** What the page may count on from the logic of help, held to types.ts. It is only checked, never run (types.test.js). */
import { advise } from '../../src/lib/advise.js';
import { Adviser as Asks } from '../../src/lib/adviser.js';
import { brokenBy, customsIn } from '../../src/lib/customs.js';
import { errsTooOften, worseIn } from '../../src/lib/measured.js';
import { opponents, strong } from '../../src/lib/players.js';
import { TableSession } from '../../src/lib/session.js';
import { readSettings, writeSettings } from '../../src/lib/settings.js';
import { shares } from '../../src/lib/shares.js';
import type { Store } from '../../src/lib/store.js';
import type { Advice, Advise, Adviser, Deal, NetworkClient, Player, Question, Seen, Settings, Share, State, Tip } from '../../src/lib/types.ts';

declare const storage: Storage | null, store: Store, network: NetworkClient, Engine: typeof Deal;

const parts: (ratings: Float32Array, mask: Uint8Array) => Share[] = shares;
const advice: (ratings: (asked: Question) => Promise<Float32Array>, seen: Seen) => Promise<Advice> = advise;
const forYou: Advise = (seen, how) => advise(asked => network.ratings(asked, how), seen);
const settings: Settings = readSettings(storage);
const isKept: boolean = writeSettings(storage, { tips: 'wunsch', shares: true, offered: settings.offered + 1 });
const player: Player = opponents(() => settings.opponent, strong(network));

const Tips: typeof Adviser = Asks;
const adviser: Adviser = new Tips({ advise: forYou, status: () => network.status, when: () => settings.tips, worse: () => worseIn('network'), onChange: (tip: Tip | null) => { void tip; } });
const session = new TableSession(Engine, { players: [null, player, player, player], store, settings: () => settings, onChange: (state: State) => adviser.look(state, session), random: Math.random });
/** Which position it is, and whether the line of time stands still. */
const now: { at: number; stands: boolean } = session.state;
const read: { mask: Uint8Array } | null = session.peek(seen => seen.question());
/** The customs that a move breaks are told by what one can see and is asked, and no more. */
const breaks: string[] = read ? brokenBy(customsIn(session.state.view, { planes: new Uint8Array(), ...read }), 0) : [], isWeak: boolean = errsTooOften(breaks, worseIn('large'), session.state.view);
session.hold('tip', true);
session.tipped();
void [parts, advice, isKept, now, read, isWeak];

// @ts-expect-error Help is not told how the hidden cards lie.
session.peek(seen => seen.record());
// @ts-expect-error There are three ways to have tips, and to be warned is none of them yet.
writeSettings(storage, { tips: 'warnen' });
