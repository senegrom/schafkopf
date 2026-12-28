/** How the page draws the real table and asks for its tips, by its types. It is only checked, never run (types.test.js). */
import { rowsOf, showReal, sortedHand } from '../../src/lib/real-screen.js';
import { RealTips as Asks } from '../../src/lib/real-tips.js';
import type { Advise, NetworkClient, RealHeld, RealPicture, RealState, RealTable, RealTips } from '../../src/lib/types.ts';

declare const network: NetworkClient, advise: Advise, table: RealTable, now: RealState;
declare let held: RealHeld;

const Tips: typeof RealTips = Asks;
const tips: RealTips = new Tips({ advise, status: () => network.status, isOn: () => true, onChange: tips => { held = { ...held, tips }; } });
tips.look(table);
tips.want(0);
const picture: RealPicture = showReal(now, held), { high, wide }: { high: number[][]; wide: number[][] } = rowsOf(now.view?.trumps ?? []), hand: { hand: number[]; gap: number; trumps: number[] } = sortedHand(now.hand);
void [picture, high, wide, hand];
