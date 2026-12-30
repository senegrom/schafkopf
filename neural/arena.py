"""Many deals of the Rust engine at once, through ctypes: `cargo build --release -p schafkopf-ffi` writes the library that is read here.

Every build is copied before it is loaded, under a name made from its contents, and building goes on beside a run. A run that goes on takes
the engine it began with, if SCHAFKOPF_ENGINE names it."""
from __future__ import annotations

import ctypes
import hashlib
import os
from pathlib import Path

import numpy as np

from .card import HOME, RUNS

_engines = RUNS / "engines"
#: Which engine this is, for the log of a run.
ENGINE = os.environ.get("SCHAFKOPF_ENGINE", "")
if not ENGINE:
    _built = (HOME / "target" / "release" / "schafkopf_ffi.dll").read_bytes()
    ENGINE = hashlib.sha256(_built).hexdigest()[:12]
    if not (_engines / f"{ENGINE}.dll").exists():
        _engines.mkdir(parents=True, exist_ok=True)
        _part = _engines / f"{ENGINE}.{os.getpid()}"
        _part.write_bytes(_built)
        _part.replace(_engines / f"{ENGINE}.dll")
LIB = ctypes.CDLL(str(_engines / f"{ENGINE}.dll"))
_P, _N = ctypes.c_void_p, ctypes.c_size_t
for _name, _result, _arguments in (
    ("sk_rules", ctypes.c_char_p, []),
    ("sk_new", _P, [_N, ctypes.c_uint64, _P, _N, _P]),
    ("sk_free", None, [_P]),
    ("sk_sizes", None, [_P]),
    ("sk_pending", _N, [_P, _P, _P, _P]),
    ("sk_observe", None, [_P, _P, _N, _P, _P, _P]),
    ("sk_step", _N, [_P, _P, _P, _N]),
    ("sk_count", None, [_P, _P, _N, _P, _P, _N, _N, ctypes.c_uint32, ctypes.c_bool, _P, _P]),
    ("sk_worths", None, [_P, _P, _N, _P, _P, _N, _N, ctypes.c_uint32, ctypes.c_bool, _P, _P, _P]),
    ("sk_results", None, [_P] * 6),
):
    getattr(LIB, _name).restype, getattr(LIB, _name).argtypes = _result, _arguments
_sizes = np.zeros(5, np.uint32)
LIB.sk_sizes(_sizes.ctypes.data)
PLANES, ORACLE, CARDS, ACTIONS, NAME = map(int, _sizes)
PASS, PLAY = 32, 33
#: As many positions as it takes to count a card out.
NO_END = 2**32 - 1
#: The four Ober, and all the trumps of a game with a called Sau: these, the four Unter, and Herz.
OBERS = [suit * 8 + 4 for suit in range(4)]
TRUMPS = sorted({*OBERS, *(suit * 8 + 3 for suit in range(4)), *range(16, 24)})

#: Who sits at a seat: the network that learns, the plain player, chance, a second network, and the first one after the plain
#: player has spoken and named for it; and the careful player, who bids like the plain one and plays better.
NETWORK, PLAIN, CHANCE, SECOND, LED, CAREFUL = range(6)
#: What a table can agree on, with the engine's defaults.
RULES = {name: int(number) for name, number in (rule.split("=") for rule in LIB.sk_rules().decode().split())}
_SUITS = ("Eichel", "Gras", "Herz", "Schellen")
_ALONE = ["Wenz", "Geier", *[f"{s}-Wenz" for s in _SUITS], *[f"{s}-Solo" for s in _SUITS]]
#: The games in the order of their moves, and last the Sie, which nobody names.
NAMES = ["Ruf Eichel", "Ruf Gras", "Ruf Schellen", *_ALONE, *[f"{name}-Tout" for name in _ALONE], "Sie"]
assert ACTIONS == NAME + len(NAMES) - 1 + 2
#: The move that says Kontra, and Re after one.
KONTRA = NAME + len(NAMES) - 1
#: The planes with all cards that have been played, by who played them.
PLAYED = slice(2, 6)


class Arena:
    """`deals` deals from `seed` on. The same seed is the same cards, whoever sits there; `kinds` says who, four a deal."""

    def __init__(self, deals: int, seed: int, kinds: np.ndarray, **rules: int) -> None:
        self.deals, self.at = deals, None
        kinds = np.ascontiguousarray(kinds, np.uint8)
        if kinds.shape != (deals, 4) or kinds.max(initial=0) > CAREFUL or not rules.keys() <= RULES.keys():
            raise ValueError(f"{kinds.shape} seats for {deals} deals, or a rule or a player that is not known: {rules}")
        numbers = np.array(list((RULES | rules).values()), np.int32)
        self.at = LIB.sk_new(deals, seed, numbers.ctypes.data, len(numbers), kinds.ctypes.data)
        if not self.at:
            raise ValueError("the engine knows another number of rules")
        self._room = np.empty(deals, np.uint32), np.empty(deals, np.uint8), np.empty(deals, np.uint8)

    def pending(self) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """The deals that wait for a network, whose turn it is there, and who sits there."""
        self._open()
        n = LIB.sk_pending(self.at, *(room.ctypes.data for room in self._room))
        return tuple(room[:n].copy() for room in self._room)

    def observe(self, tables: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """What the seats to move see, what is hidden from them, and their open moves."""
        self._open(tables)
        n = len(tables)
        tables = np.ascontiguousarray(tables, np.uint32)
        out = np.empty((n, PLANES, CARDS), np.uint8), np.empty((n, ORACLE, CARDS), np.uint8), np.empty((n, ACTIONS), np.uint8)
        LIB.sk_observe(self.at, tables.ctypes.data, n, *(a.ctypes.data for a in out))
        return out

    def count(self, tables: np.ndarray, actions: np.ndarray, likes: np.ndarray, start: int = 4, deals: int = 16, odds: np.ndarray | None = None, sure: bool = False, positions: int = NO_END) -> tuple[np.ndarray, np.ndarray]:
        """The moves with the cards from the trick `start` on (from 0) counted out over so many deals, and which those are. `likes` is how much a
        network likes each card, and `odds` how likely it thinks each card is with each of the other three, as logarithms. `sure`: another card takes
        the place of the network's own only where its lead is more than chance, as in the page. Whatever takes more than so many `positions` is counted
        over fewer deals."""
        return self._count(tables, actions, likes, start, deals, odds, sure, positions, None)

    def worths(self, tables: np.ndarray, actions: np.ndarray, likes: np.ndarray, start: int = 4, deals: int = 16, odds: np.ndarray | None = None, sure: bool = False) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """The same, and third what each open card brings on average over these deals: nought for a closed one, and no numbers in the rows where
        nothing could be counted. `sure` changes only which card is chosen, and nothing of what they bring."""
        worths = np.empty((len(tables), CARDS), np.float32)
        return *self._count(tables, actions, likes, start, deals, odds, sure, NO_END, worths), worths

    def _count(self, tables, actions, likes, start, deals, odds, sure, positions, worths) -> tuple[np.ndarray, np.ndarray]:
        self._open(tables)
        n = len(tables)
        tables, actions = np.ascontiguousarray(tables, np.uint32), np.array(actions, np.uint8)
        likes, late = np.ascontiguousarray(likes, np.float32), np.empty(n, np.uint8)
        if actions.shape != (n,) or likes.shape != (n, CARDS) or odds is not None and odds.shape != (n, ORACLE, CARDS):
            raise ValueError(f"{actions.shape} moves and {likes.shape} likes for {n} tables")
        odds = None if odds is None else np.ascontiguousarray(odds, np.float32)
        given = self.at, tables.ctypes.data, n, likes.ctypes.data, None if odds is None else odds.ctypes.data, start, deals, positions, sure, actions.ctypes.data, late.ctypes.data
        LIB.sk_count(*given) if worths is None else LIB.sk_worths(*given, worths.ctypes.data)
        return actions, late > 0

    def step(self, tables: np.ndarray, actions: np.ndarray) -> None:
        self._open(tables)
        if len(tables) != len(actions):
            raise ValueError(f"{len(actions)} moves for {len(tables)} tables")
        tables, actions = np.ascontiguousarray(tables, np.uint32), np.ascontiguousarray(actions, np.uint8)
        wrong = LIB.sk_step(self.at, tables.ctypes.data, actions.ctypes.data, len(tables))
        if wrong:
            raise ValueError(f"move {actions[wrong - 1]} is not open at table {tables[wrong - 1]}")

    def _open(self, tables: np.ndarray = ()) -> None:
        """A wrong number would end this whole program in the engine, without a word."""
        if not self.at:
            raise ValueError("this arena is closed")
        if len(tables) and not 0 <= int(np.min(tables)) <= int(np.max(tables)) < self.deals:
            raise IndexError(f"tables {np.min(tables)} to {np.max(tables)} of {self.deals}")

    def results(self) -> dict[str, np.ndarray]:
        self._open()
        out = {"payment": np.empty((self.deals, 4), np.int32)}
        out |= {key: np.empty(self.deals, np.int32) for key in ("name", "declarer", "points", "tricks")}
        LIB.sk_results(self.at, *(a.ctypes.data for a in out.values()))
        return out

    def close(self) -> None:
        if self.at:
            LIB.sk_free(self.at)
            self.at = None

    __del__ = close
