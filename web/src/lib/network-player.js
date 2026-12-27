/** The network as a player at the table. Where it has no move, the session lets the careful player move in its place. */
import { best, NetworkClient } from './network-client.js';

export class NetworkPlayer extends NetworkClient {
  /** The network's move for the player whose turn it is, or NaN at once while it has none.
   * @param {Pick<import('./types.ts').Deal, 'question'>} deal @param {AbortSignal} signal @returns {number | Promise<number>} */
  play = (deal, signal) => {
    const asked = deal.question(), move = this.ratings(asked, { rank: 0, signal }).then(ratings => best(ratings, asked.mask));
    if (this.status.state === 'ready') return move;
    move.catch(() => {});
    return NaN;
  };
}
