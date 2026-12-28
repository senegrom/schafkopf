"""Networks measured by playing: against the players by rules of thumb (`duel`), and against each other (`meeting`), always on the same deals."""
from __future__ import annotations

import re
from collections.abc import Callable
from pathlib import Path
from typing import NamedTuple

import numpy as np
import torch

from .arena import CARDS, NAMES, NETWORK, PLAIN, SECOND, Arena
from .card import Guard
from .model import Combined, Shape
from .recorded import Asked

#: The deals of every duel and of every meeting, far from those that are learned from.
DUEL_SEED, MEETING_SEED = 10**12, 4 * 10**12
#: The three ways to seat two of either network. Who plays with whom is found out in the auction.
SEATINGS = np.array([[NETWORK, NETWORK, SECOND, SECOND], [NETWORK, SECOND, NETWORK, SECOND], [NETWORK, SECOND, SECOND, NETWORK]], np.uint8)
#: The Sauen that can be called, by the number of the card and in the order of the first three `NAMES`: Eichel, Gras, Schellen.
CALLED = [7, 15, 31]

#: Planes, open moves and what is hidden go in, for as many positions as wait; the first thing that comes out are the logits.
Player = Callable[[torch.Tensor, torch.Tensor, torch.Tensor], tuple[torch.Tensor, ...]]


class Counting(NamedTuple):
    """How the engine counts the last tricks for a network, as it does in the page: from which trick on, from 0, and over how many deals that fit;
    and whether the likelier ones of them are taken, by what the network itself thinks of the other hands, the second thing that its player gives."""

    start: int = 4
    deals: int = 16
    by_odds: bool = False


@torch.no_grad()
def match(players: dict[int, Player], kinds: np.ndarray, seed: int, guard: Guard | None = None, leave_even: bool = False, counting: dict[int, Counting] = {}) -> dict[str, np.ndarray]:
    """Plays one deal for each row of `kinds`, every network by its likeliest move, and with the last tricks counted out where `counting` says so.

    `leave_even` is for two networks with two seats each. In a Ruf with one seat of either on both sides, what one seat of a network wins its
    other one loses, whatever is played and doubled. Such a deal is left as soon as it is named, and its payments stay at nought."""
    arena, holders, every = Arena(len(kinds), seed, kinds), None, np.arange(len(kinds))
    while True:
        tables, seats, who = arena.pending()
        if leave_even and holders is not None:
            so_far = arena.results()
            is_ruf = (so_far["name"] >= 0) & (so_far["name"] < len(CALLED))
            partner = holders[every, np.where(is_ruf, so_far["name"], 0)]
            is_even = is_ruf & (kinds[every, so_far["declarer"]] != kinds[every, partner])
            tables, who = tables[~is_even[tables]], who[~is_even[tables]]
        if not len(tables):
            return arena.results()
        if guard:
            guard.check()
        planes, hidden, legal = arena.observe(tables)
        if leave_even and holders is None:
            # Seat 0 speaks first, and nobody has played a card: its own hand, then those of the three after it. A deal with a Sie is over already.
            if seats.any():
                raise ValueError("somebody has moved before the first look at the cards")
            holders = np.zeros((len(kinds), len(CALLED)), np.int64)
            holders[tables] = np.concatenate([planes[:, :1], hidden], 1)[:, :, CALLED].argmax(1)
        moves = np.empty(len(tables), np.uint8)
        for kind, player in players.items():
            rows = np.flatnonzero(who == kind)
            if len(rows):
                logits, *more = player(*(torch.from_numpy(seen[rows]) for seen in (planes, legal, hidden)))
                moves[rows] = logits.argmax(-1).cpu().numpy()
                if kind in counting:
                    start, among, by_odds = counting[kind]
                    odds = more[0].log_softmax(1).float().cpu().numpy() if by_odds else None
                    moves[rows], _ = arena.count(tables[rows], moves[rows], logits[:, :CARDS].float().cpu().numpy(), start, among, odds)
        arena.step(tables, moves)


def duel(player: Player, deals: int, seed: int = DUEL_SEED, against: int = PLAIN, guard: Guard | None = None, counting: Counting | None = None) -> dict:
    """The network alone against three players by rules of thumb, on the same deals from each of the four seats. Four of a kind would come out
    at exactly nothing, so the mean is what the network is better by, in the units of the tariff (a Ruf is 20), a deal."""
    gain, names, own = np.zeros(deals), np.zeros(len(NAMES)), []
    for seat in range(4):
        kinds = np.full((deals, 4), against)
        kinds[:, seat] = NETWORK
        results = match({NETWORK: player}, kinds, seed, guard, counting={NETWORK: counting} if counting else {})
        gain += results["payment"][:, seat] / 4
        mine = results["declarer"] == seat
        own.append(results["payment"][mine, seat])
        names += np.bincount(results["name"][mine], minlength=len(NAMES))
    own = np.concatenate(own)
    return {
        "gain": round(float(gain.mean()), 2), "error": round(float(gain.std() / deals**0.5), 2), "plays": round(len(own) / (4 * deals), 3),
        "wins": round(float((own > 0).mean()), 3) if len(own) else None,
        "named": {name: int(n) for name, n in zip(NAMES, names) if n},
    }


def meeting(one: Player, other: Player, deals: int, seed: int = MEETING_SEED, guard: Guard | None = None, counting: tuple[Counting | None, Counting | None] = (None, None)) -> dict:
    """Two networks at one table with two seats each, and the same deals once more with the seats exchanged. The mean is what a seat of the
    first network is better by, a deal; the other network gets exactly as much less."""
    kinds = SEATINGS[np.arange(deals) % len(SEATINGS)]
    gain = np.zeros(deals)
    counts = {kind: how for kind, how in zip((NETWORK, SECOND), counting) if how}
    for seats in (kinds, NETWORK + SECOND - kinds):
        payment = match({NETWORK: one, SECOND: other}, seats, seed, guard, leave_even=True, counting=counts)["payment"]
        gain += np.where(seats == NETWORK, payment, 0).sum(1) / 4
    return {"gain": round(float(gain.mean()), 3), "error": round(float(gain.std() / deals**0.5), 3)}


class Place:
    """Room on the card for a network that only plays, of one shape. It is recorded once and takes on the numbers of one saved network after
    another."""

    def __init__(self, shape: Shape, pool) -> None:
        self.net = Combined(shape).cuda().eval().requires_grad_(False)
        self.asked = Asked(self.net.moves, pool)

    def seat(self, saved: dict) -> Asked:
        self.net.take(saved)
        return self.asked


def earlier(versions: Path, generation: int) -> list[Path]:
    """Which kept versions a network meets: the last one before it, the second, fourth and eighth last, and the first of all."""
    numbered = sorted((int(named[1]), file) for file in versions.iterdir() if (named := re.fullmatch(r"mean-(\d+)\.pt", file.name)))
    kept = [file for number, file in numbered if number < generation]
    chosen = {len(kept) - 2**i for i in range(4)} | {0}
    return [kept[i] for i in sorted(chosen) if 0 <= i < len(kept)]
