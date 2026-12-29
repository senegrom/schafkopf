/** What the page may count on from the side table, held to types.ts. It is only checked, never run (types.test.js). */
import { SideTable as Built } from '../../src/lib/aside.js';
import { controlsOf, pictureOf } from '../../src/lib/side-screen.js';
import type { Advise, Controls, Deal, Kept, NetworkStatus, Picture, Player, Settings, SideState, SideTable } from '../../src/lib/types.ts';

declare const Engine: typeof Deal, opponent: Player, advise: Advise, status: NetworkStatus, settings: Settings, kept: Kept;

const Table: typeof SideTable = Built;
const parts = { Deal: Engine, opponent, advise, status: () => status, settings: () => settings, random: Math.random, bring() {}, onDone() {}, onChange(state: SideState) { const picture: Picture = pictureOf(state, settings); void picture; } };
const watched: SideTable = new Table(parts, null), again: SideTable = new Table(parts, { kept, at: 5, isThrown: false, points: 71 });
const controls: Controls | null = controlsOf(watched.state);
void [again, controls];

// @ts-expect-error It is given nothing in which it could keep anything.
new Table({ ...parts, storage: null as Storage | null }, null);
