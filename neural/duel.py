"""Two networks against each other, or one against the plain player, on the same deals from each of the four seats.

    python -m neural.duel runs/second/mean.pt --against runs/first/latest.pt --deals 16384"""
import argparse
import json

import torch

from .arena import CAREFUL, PLAIN, SECOND
from .card import others_on_the_card
from .model import load
from .recorded import Asked
from .train import DUEL_SEED, duel


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("network")
    parser.add_argument("--against", help="the network at the other three seats, or 'careful'; without it the plain player sits there")
    parser.add_argument("--deals", type=int, default=16384)
    parser.add_argument("--seed", type=int, default=DUEL_SEED)
    parser.add_argument("--card-gb", type=float, default=3.0)
    args = parser.parse_args()
    if others := others_on_the_card():
        print(f"beside this on the graphics card: {others}")
    torch.cuda.set_per_process_memory_fraction(args.card_gb * 2**30 / torch.cuda.get_device_properties(0).total_memory)
    pool = torch.cuda.graph_pool_handle()
    careful = args.against == "careful"
    other = Asked(load(args.against).decide, pool) if args.against and not careful else None
    against = SECOND if other else CAREFUL if careful else PLAIN
    print(json.dumps(duel(Asked(load(args.network).decide, pool), args.deals, args.seed, against, other)))


if __name__ == "__main__":
    main()
