/** How the page puts the parts of help together, by their types. It is only checked, never run (types.test.js). */
import { advise } from '../../src/lib/advise.js';
import { Adviser as Asks } from '../../src/lib/adviser.js';
import { worseIn } from '../../src/lib/measured.js';
import { NetworkClient as Client } from '../../src/lib/network-client.js';
import { opponents, strong } from '../../src/lib/players.js';
import { moreOf, show } from '../../src/lib/screen.js';
import type { TableSession } from '../../src/lib/session.js';
import type { Deal, Held, More, Picture, Player, Seen, Settings, State } from '../../src/lib/types.ts';

declare const session: TableSession, settings: Settings, now: State;
declare let held: Held, picture: Picture, more: More | null;

const network = new Client(() => adviser.look(now, session));
const adviser = new Asks({
  advise: (seen, how) => advise(asked => network.ratings(asked, how), seen),
  status: () => network.status, when: () => settings.tips, worse: () => worseIn('large'), onChange: tip => { held = { ...held, tip }; },
});
const opponent: Player = opponents(() => settings.opponent, strong(network));
network.start('large');
adviser.look(now, session);
adviser.want();
adviser.drop();
picture = show(now, held, settings);
more = moreOf(now, held.tip);
/** A deal is all that help is given. */
const seen = (deal: Deal): Seen => deal;
void [opponent, picture, more, seen];
