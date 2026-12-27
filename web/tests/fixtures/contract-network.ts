/** The network's client is what types.ts says. It is only checked, never run (types.test.js). */
import { best, NetworkClient } from '../../src/lib/network-client.js';
import { NetworkPlayer } from '../../src/lib/network-player.js';
import type { How, NetworkClient as Client, NetworkStatus, Player, Question } from '../../src/lib/types.ts';

declare const how: How, asked: Question;
const Built: typeof Client = NetworkClient, network = new Built((status: NetworkStatus) => { void status.size; });
const ratings: Promise<Float32Array> = network.ratings(asked, how);
const move: Promise<number> = ratings.then(ratings => best(ratings, asked.mask));
const player: Player = new NetworkPlayer(() => {}).play;
void [move, player];

// @ts-expect-error Whose question it is has to be said, or a tip would keep the table waiting.
void network.ratings(asked, { signal: how.signal });
