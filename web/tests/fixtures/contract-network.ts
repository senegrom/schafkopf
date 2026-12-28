/** The network's client is what types.ts says. It is only checked, never run (types.test.js). */
import { best, NetworkClient } from '../../src/lib/network-client.js';
import type { Answer, How, NetworkClient as Client, NetworkStatus, Question } from '../../src/lib/types.ts';

declare const how: How, asked: Question;
const Built: typeof Client = NetworkClient, network = new Built((status: NetworkStatus) => { void status.part; });
const answer: Promise<Answer> = network.answer(asked, how);
const move: Promise<number> = answer.then(({ ratings }) => best(ratings, asked.mask));
void move;

// @ts-expect-error Whose question it is has to be said, or a tip would keep the table waiting.
void network.answer(asked, { signal: how.signal });
