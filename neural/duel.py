"""How good a network is: against the plain or the careful player, or against another network.

    python -m neural.duel runs/full/mean.pt
    python -m neural.duel runs/full/mean.pt --against careful
    python -m neural.duel runs/full/mean.pt --against runs/third/mean.pt --deals 32768"""
import argparse
import json

import torch

from .arena import CAREFUL, PLAIN
from .card import others_on_the_card
from .matches import DUEL_SEED, MEETING_SEED, duel, meeting
from .model import load
from .recorded import Asked


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("network")
    parser.add_argument("--against", default="plain", help="'plain', 'careful', or the file of another network")
    parser.add_argument("--deals", type=int, default=16384)
    parser.add_argument("--seed", type=int, help="the first deal; without it the same deals as ever")
    parser.add_argument("--card-gb", type=float, default=3.0)
    args = parser.parse_args()
    if others := others_on_the_card():
        print(f"beside this on the graphics card: {others}")
    torch.cuda.set_per_process_memory_fraction(args.card_gb * 2**30 / torch.cuda.get_device_properties(0).total_memory)
    pool = torch.cuda.graph_pool_handle()
    player, rules = Asked(load(args.network).moves, pool), {"plain": PLAIN, "careful": CAREFUL}
    if args.against in rules:
        result = duel(player, args.deals, DUEL_SEED if args.seed is None else args.seed, rules[args.against])
    else:
        result = meeting(player, Asked(load(args.against).moves, pool), args.deals, MEETING_SEED if args.seed is None else args.seed)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
