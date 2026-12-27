/** How the page puts the parts of help together, by their types alone, as long as some of them are still to come. It is only checked, never run
 * (types.test.js). A part that is there is imported here in place of its `declare`. */
import type { Advice, Adviser, Deal, Held, NetworkClient, Picture, Player, Question, Seen, Settings, Share, State } from '../../src/lib/types.ts';

/** network-client.js */
declare const Client: typeof NetworkClient;
/** adviser.js */
declare const Asks: typeof Adviser;
/** shares.js: of the open moves, from what the network says of all. */
declare function shares(ratings: Float32Array, mask: Uint8Array): Share[];
/** advise.js */
declare function advise(ratings: (asked: Question) => Promise<Float32Array>, seen: Seen): Promise<Advice>;
/** players.js: the strong opponent, by `advise` as well. Where the network has no answer he has no move, and the careful player makes it. */
declare function strong(network: Pick<NetworkClient, 'ratings'>): Player;
/** session.js: `peek` gives null while nothing is asked of you; `hold('tip')` stops the time for Kontra and no pause, until you have answered; and
 * `tipped` goes into the record. */
declare const session: { peek<T>(read: (seen: Seen) => T): T | null; hold(reason: 'sheet' | 'last' | 'away' | 'tip', on: boolean): void; tipped(): void };
/** screen.js */
declare function show(state: State, held: Held, settings: Omit<Settings, 'rules'>): Picture;

declare const settings: Settings, now: State;
declare let held: Held, picture: Picture;

const network = new Client(() => adviser.look(now, session));
const adviser = new Asks({
  advise: (seen, how) => advise(asked => network.ratings(asked, how), seen),
  status: () => network.status, when: () => settings.tips, onChange: tip => { held = { ...held, tip }; },
});
const opponent: Player = strong(network);
adviser.look(now, session);
adviser.want();
adviser.drop();
picture = show(now, held, settings);
/** A deal is all that help is given, once the engine has the three functions that it still lacks. */
const seen = (deal: Deal): Seen => deal as Seen;
void [shares, opponent, picture, seen];
