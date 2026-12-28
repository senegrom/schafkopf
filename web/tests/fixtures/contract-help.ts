/** How the page puts the parts of help together, by their types. It is only checked, never run (types.test.js). */
import { adviceFrom } from '../../src/lib/advise.js';
import { Adviser as Asks } from '../../src/lib/adviser.js';
import { Networks } from '../../src/lib/networks.js';
import { helped, opponents, strong } from '../../src/lib/players.js';
import { Reckoner } from '../../src/lib/reckoner.js';
import { moreOf, show } from '../../src/lib/screen.js';
import type { TableSession } from '../../src/lib/session.js';
import type { Deal, Held, More, NetworkStatus, Picture, Player, Seen, Settings, State } from '../../src/lib/types.ts';

declare const session: TableSession, settings: Settings, now: State, storage: Storage | null;
declare let held: Held, picture: Picture, more: More | null, stands: { table: NetworkStatus; tips: NetworkStatus };

const networks = new Networks({ storage, base: 'https://test.invalid/', settings: () => settings, isHidden: () => false, onChange: () => { stands = { table: networks.table, tips: networks.tips }; } });
const reckoner = new Reckoner(), advise = adviceFrom({ network: networks.large, reckoner });
const adviser = new Asks({ advise, status: () => networks.tips, when: () => settings.tips, onChange: tip => { held = { ...held, tip }; } });
const opponent: Player = opponents(() => settings.opponent, { gross: strong(advise), klein: helped(networks.small) });
networks.serve(true);
networks.seen();
networks.retry();
networks.stop();
reckoner.stop();
adviser.look(now, session);
adviser.want();
adviser.drop();
picture = show(now, held, settings);
more = moreOf(now, held.tip);
/** A deal is all that help is given. */
const seen = (deal: Deal): Seen => deal;
void [opponent, picture, more, seen, stands];
