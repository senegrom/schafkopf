"""How the page has the cards of the large network counted out, and a sample of it for the page's tests.

    python -m neural.counted web

The page's engine is another build of the same code, for another machine, and has to find the very cards that the training's library finds. So deals are
played by chance here, and wherever a card is counted out, an order of the open cards is drawn, as a network may like them, and numbers for who has which
card, as it may say them. With the card that comes of it they go into web/tests/fixtures/counted.json. No network is needed for that."""
from __future__ import annotations

import argparse
import base64
import json
from pathlib import Path

import numpy as np

from .arena import ACTIONS, CARDS, NAME, NETWORK, ORACLE, PASS, Arena

#: From which trick on, counted from 0, over how many deals in that one and in all later ones, and after how many positions there is an end: `EFFORT` and
#: `LATER` in engine/schafkopf-wasm/src/deal.rs.
START, DEALS, LATER, POSITIONS = 1, 64, 192, 2_500_000
#: The deals of the sample begin with this one, and no training has used it.
SEED = 5 * 10**12


def odds(hands: np.ndarray) -> np.ndarray:
    """The logarithms of how likely each card is with each of the three, from what a network says of it."""
    hands = hands.astype(np.float32)
    most = hands.max(1, keepdims=True)
    return hands - most - np.log(np.exp(hands - most).sum(1, keepdims=True))


def as_the_page(arena: Arena, tables: np.ndarray, moves: np.ndarray, likes: np.ndarray, known: np.ndarray | None) -> tuple[np.ndarray, np.ndarray]:
    """`Arena.count` with the effort of the page: the moves with what counting makes of the cards among them, and which those are. `known` are the `odds`."""
    moves, late = arena.count(tables, moves, likes, START + 1, LATER, known, sure=True, positions=POSITIONS)
    if len(early := np.flatnonzero(~late)):
        moves[early], late[early] = arena.count(tables[early], moves[early], likes[early], START, DEALS, None if known is None else known[early], sure=True, positions=POSITIONS)
    return moves, late


def played(deals: int) -> list[dict]:
    """Every choice of each deal: a move, or for a card that is counted out the order, a byte for each of the 96 numbers, of which 16 are one, and the
    card that is played."""
    arena, rng = Arena(deals, SEED, np.full((deals, 4), NETWORK)), np.random.default_rng(1)
    choices: list[list] = [[] for _ in range(deals)]
    while len(tables := arena.pending()[0]):
        legal = arena.observe(tables)[2]
        likes = rng.random((len(tables), ACTIONS), np.float32)
        # Whoever may pass mostly does, and names a Rufspiel, or everything would be a Tout.
        likes[:, PASS] += rng.random(len(tables)) < 0.7
        likes[:, NAME : NAME + 3] += rng.random((len(tables), 1)) < 0.7
        likes[legal == 0] = -1
        # Now and then a network is as good as sure, and now and then it knows nothing.
        sure = rng.choice([0, 1, 8, 32, 127], (len(tables), 1, 1))
        hands = np.rint(rng.uniform(-1, 1, (len(tables), ORACLE, CARDS)) * sure).astype(np.int8)
        moves, late = as_the_page(arena, tables, likes.argmax(1), likes[:, :CARDS], odds(hands / 16))
        for table, move, is_late, liked, read in zip(tables, moves, late, likes, hands):
            order = [int(card) for card in np.argsort(-liked[:CARDS], kind="stable") if liked[card] >= 0]
            counted = {"order": order, "hands": base64.b64encode(read.tobytes()).decode(), "card": int(move)}
            choices[table].append(counted if is_late else int(move))
        arena.step(tables, moves)
    return [{"seed": SEED + table, "choices": made} for table, made in enumerate(choices)]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("web", type=Path, help="the folder of the page")
    parser.add_argument("--deals", type=int, default=32)
    args = parser.parse_args()
    sample = {"start": START, "deals": DEALS, "later": LATER, "positions": POSITIONS, "played": played(args.deals)}
    (args.web / "tests" / "fixtures" / "counted.json").write_text(json.dumps(sample) + "\n", encoding="utf-8", newline="\n")
    late = [choice for deal in sample["played"] for choice in deal["choices"] if isinstance(choice, dict)]
    print(f"{len(late)} cards counted out, {sum(choice['card'] != choice['order'][0] for choice in late)} of them changed")


if __name__ == "__main__":
    main()
