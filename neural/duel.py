"""How good a network is: against the plain or the careful player, or against another network.

    python -m neural.duel runs/full/mean.pt
    python -m neural.duel runs/full/mean.pt --against careful
    python -m neural.duel runs/full/mean.pt --against runs/third/mean.pt --deals 32768

The engine counts a network's cards out as the page does, if it is told from which trick on and over how many deals. So one sees what more of that
brings, with the same network on both sides:

    python -m neural.duel runs/full/mean.pt --counting 3 64 --against runs/full/mean.pt --its-counting 4 16"""
import argparse
import json

import torch

from .arena import CAREFUL, PLAIN
from .card import others_on_the_card
from .matches import DUEL_SEED, MEETING_SEED, Counting, duel, meeting
from .model import load
from .recorded import Asked


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("network")
    parser.add_argument("--against", default="plain", help="'plain', 'careful', or the file of another network")
    parser.add_argument("--deals", type=int, default=16384)
    parser.add_argument("--seed", type=int, help="the first deal; without it the same deals as ever")
    parser.add_argument("--card-gb", type=float, default=3.0)
    for name, whose in (("--counting", "the network's"), ("--its-counting", "the other network's")):
        parser.add_argument(name, nargs=2, type=int, metavar=("TRICK", "DEALS"), help=f"count {whose} cards out from this trick on, over deals that it thinks likely")
    args = parser.parse_args()
    counting = tuple(Counting(how[0] - 1, how[1], by_odds=True) if how else None for how in (args.counting, args.its_counting))
    if others := others_on_the_card():
        print(f"beside this on the graphics card: {others}")
    torch.cuda.set_per_process_memory_fraction(args.card_gb * 2**30 / torch.cuda.get_device_properties(0).total_memory)
    pool = torch.cuda.graph_pool_handle()
    player, rules = Asked(load(args.network).moves, pool), {"plain": PLAIN, "careful": CAREFUL}
    if args.against in rules:
        result = duel(player, args.deals, DUEL_SEED if args.seed is None else args.seed, rules[args.against], counting=counting[0])
    else:
        result = meeting(player, Asked(load(args.against).moves, pool), args.deals, MEETING_SEED if args.seed is None else args.seed, counting=counting)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
