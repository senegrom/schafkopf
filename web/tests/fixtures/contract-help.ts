/** How the page puts the parts of help together, by their types. It is only checked, never run (types.test.js). */
import { adviceFrom } from '../../src/lib/advise.js';
import { Adviser as Asks } from '../../src/lib/adviser.js';
import { Networks } from '../../src/lib/networks.js';
import { helped, opponents, strong } from '../../src/lib/players.js';
import { Guesser } from '../../src/lib/guess.js';
import { reasonFor } from '../../src/lib/reasons.js';
import { Reckoner } from '../../src/lib/reckoner.js';
import { moreOf, show } from '../../src/lib/screen.js';
import type { TableSession } from '../../src/lib/session.js';
import type { Advice, Deal, Held, More, NetworkStatus, Picture, Player, Reason, Seen, Settings, State } from '../../src/lib/types.ts';
import { because } from '../../src/lib/words.de.js';

declare const session: TableSession, settings: Settings, now: State, storage: Storage | null;
declare let held: Held, picture: Picture, more: More | null, stands: { table: NetworkStatus; tips: NetworkStatus };

const networks = new Networks({ storage, base: 'https://test.invalid/', settings: () => settings, isHidden: () => false, onChange: () => { stands = { table: networks.table, tips: networks.tips }; } });
const reckoner = new Reckoner(), advise = adviceFrom({ network: networks.large, reckoner });
const adviser = new Asks({ advise, status: () => networks.tips, when: () => settings.tips, onChange: tip => { held = { ...held, tip }; } });
const opponent: Player = opponents(() => settings.opponent, { gross: strong(advise), klein: helped(networks.small) });
networks.serve(true);
networks.seen();
networks.retry();
networks.changed();
networks.stop();
reckoner.stop();
adviser.look(now, session);
adviser.want();
adviser.weigh();
adviser.look(now, session, held.lifted);
adviser.drop();
/** Who the KI thinks has which card is asked by nothing but what you know, and fitted to what you can keep count of. */
const guesser = new Guesser({ network: networks.large, status: () => networks.review, onChange: guess => { held = { ...held, guess }; } }), tally = session.tally();
if (tally) guesser.want({ at: now.at, asked: session.peek(seen => seen.question()), tally, players: settings.opponent });
guesser.look();
guesser.drop();
picture = show(now, held, settings);
more = moreOf(now, held.tip);
/** A deal is all that help is given. */
const seen = (deal: Deal): Seen => deal;
/** Whoever looks back at a deal has the reason for what the KI would have done from the deal as it stood, and its shares as they are kept. */
const reason = (deal: Deal, advice: Advice, game: Advice | null): Reason | null => reasonFor(deal.view(), deal.question(), { advice, game }), says = (reason: Reason): string => because(reason);
void [opponent, picture, more, seen, reason, says, stands];
