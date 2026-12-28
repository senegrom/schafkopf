"""mahjong's network for Schafkopf. Its layers, norms, activations and widths are those of `neural/mortal_model.py` (`Brain`, `DQN`),
`neural/model.py` (`PolicyValueNet`) and `neural/combined.py` (`Fuse`) there, and so are the names. Schafkopf's are only the planes that come
in, the line they stand on (32 cards for 34 tiles) and the list of moves.

There, `Fuse` joined two networks that could play already, and began by playing what Mortal played. Here all three learn from nothing
together, so its weights begin equal. Mortal's classes are Mortal's (Equim-chan/Mortal, AGPL-3.0-or-later)."""
from __future__ import annotations

from dataclasses import asdict, dataclass
from functools import partial

import torch
from torch import nn

from .arena import ACTIONS, CARDS, ORACLE, PLANES

GROUPS = 8
RATIO = 16
SIDE_CHANNELS, SIDE_BLOCKS = 128, 4
PHI = 1024
OPPONENTS = 3


@dataclass(frozen=True)
class Shape:
    """Mortal's tower and ours, channels by blocks. The defaults are mahjong's."""

    mortal: tuple[int, int] = (192, 40)
    ours: tuple[int, int] = (320, 24)


SHAPES = {"full": Shape(), "small": Shape((96, 8), (128, 6))}


class Attention(nn.Module):
    def __init__(self, channels: int, act: type[nn.Module]) -> None:
        super().__init__()
        narrow = max(channels // RATIO, 4)
        self.mlp = nn.Sequential(nn.Linear(channels, narrow), act(), nn.Linear(narrow, channels))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        read = self.mlp(torch.stack([x.mean(-1), x.amax(-1)]))
        return x * (read[0] + read[1]).sigmoid().unsqueeze(-1)


class Residual(nn.Module):
    def __init__(self, channels: int, norm, act: type[nn.Module]) -> None:
        super().__init__()
        conv = partial(nn.Conv1d, channels, channels, 3, padding=1, bias=False)
        self.unit = nn.Sequential(norm(channels), act(), conv(), norm(channels), act(), conv(), Attention(channels, act))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return x + self.unit(x)


def group_norm(channels: int) -> nn.Module:
    return nn.GroupNorm(GROUPS, channels)


def batch_norm(channels: int) -> nn.Module:
    return nn.BatchNorm1d(channels, momentum=0.01, eps=1e-3)


def our_tower(planes: int, channels: int, blocks: int) -> nn.Sequential:
    stem = nn.Conv1d(planes, channels, 3, padding=1, bias=False), group_norm(channels), nn.ReLU()
    return nn.Sequential(*stem, *[Residual(channels, group_norm, nn.ReLU) for _ in range(blocks)], group_norm(channels), nn.ReLU())


def reader(inputs: int, outputs: int, width: int = 256) -> nn.Sequential:
    return nn.Sequential(nn.Linear(inputs, width), nn.ReLU(), nn.Linear(width, outputs))


class Mortal(nn.Module):
    """Mortal's: a residual tower with BatchNorm and Mish, a vector of 1024, and a duelling head over the moves."""

    def __init__(self, channels: int, blocks: int) -> None:
        super().__init__()
        self.brain = nn.Sequential(
            nn.Conv1d(PLANES, channels, 3, padding=1, bias=False),
            *[Residual(channels, batch_norm, nn.Mish) for _ in range(blocks)],
            batch_norm(channels), nn.Mish(), nn.Conv1d(channels, 32, 3, padding=1), nn.Mish(), nn.Flatten(), nn.Linear(32 * CARDS, PHI), nn.Mish(),
        )
        self.dqn = nn.Linear(PHI, 1 + ACTIONS)

    def forward(self, planes: torch.Tensor, legal: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        phi = self.brain(planes)
        state, moves = self.dqn(phi).split((1, ACTIONS), -1)
        return phi, (state + moves - (moves * legal).sum(-1, keepdim=True) / legal.sum(-1, keepdim=True)) * legal


class Ours(nn.Module):
    """Ours: GroupNorm and ReLU, one logit a card read at the card, the other moves from the pooled line, and the value. Two towers of
    their own read the other hands and, in training alone, judge with those hands open; neither trains the policy's tower. The judge is
    the one part that is not as in mahjong: it says what each move is worth to each of the four, not what the position is."""

    def __init__(self, channels: int, blocks: int) -> None:
        super().__init__()
        self.tower = our_tower(PLANES, channels, blocks)
        self.policy_cards = nn.Conv1d(channels, 1, 1)
        self.policy_pooled = reader(channels, ACTIONS - CARDS)
        self.value = reader(channels, 1)
        self.belief = our_tower(PLANES, SIDE_CHANNELS, SIDE_BLOCKS)
        self.hands = nn.Conv1d(channels + SIDE_CHANNELS, OPPONENTS, 1)
        self.oracle = our_tower(PLANES + ORACLE, SIDE_CHANNELS, SIDE_BLOCKS)
        self.oracle_cards = nn.Conv1d(channels + SIDE_CHANNELS, 4, 1)
        self.oracle_pooled = reader(channels + SIDE_CHANNELS, 4 * (ACTIONS - CARDS))

    def forward(self, planes: torch.Tensor, legal: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        features = self.tower(planes)
        return features, torch.cat([self.policy_cards(features).squeeze(1), self.policy_pooled(features.mean(-1))], -1) * legal


class Fuse(nn.Module):
    """The three layers over both: Mortal's vector meets our features at every card, gives an answer of its own, and what is played is
    the three answers weighed move by move, with a correction."""

    def __init__(self, channels: int, width: int = 256) -> None:
        super().__init__()
        self.phi_proj = nn.Sequential(nn.Linear(PHI, width), nn.ReLU())
        self.cards = nn.Sequential(
            nn.Conv1d(channels + width, width, 1, bias=False), group_norm(width), nn.ReLU(), nn.Conv1d(width, width, 1, bias=False), group_norm(width), nn.ReLU()
        )
        self.own_cards = nn.Conv1d(width, 1, 1)
        self.own_pooled = reader(width, ACTIONS - CARDS)
        self.weights = nn.Parameter(torch.full((3, ACTIONS), 1 / 3))
        self.bias = nn.Parameter(torch.zeros(ACTIONS))
        self.correction = reader(4 * ACTIONS, ACTIONS)
        self.value_fix = reader(PHI, 1)
        self.hands_fix = reader(PHI, OPPONENTS * CARDS, width)
        for last in (self.own_cards, self.own_pooled[-1], self.correction[-1], self.value_fix[-1], self.hands_fix[-1]):
            nn.init.zeros_(last.weight)
            nn.init.zeros_(last.bias)

    def forward(self, phi: torch.Tensor, mortal: torch.Tensor, features: torch.Tensor, ours: torch.Tensor, legal: torch.Tensor) -> torch.Tensor:
        spread = self.phi_proj(phi).unsqueeze(-1).expand(-1, -1, CARDS)
        joined = self.cards(torch.cat([features, spread], 1))
        own = torch.cat([self.own_cards(joined).squeeze(1), self.own_pooled(joined.mean(-1))], -1)
        weighed = (torch.stack([own, mortal, ours], 1) * self.weights).sum(1) + self.bias
        return weighed + self.correction(torch.cat([own, mortal, ours, legal], -1))


class Combined(nn.Module):
    """The whole player. It stays in evaluation mode while it learns: Mortal's BatchNorm holds its running figures, so that a move is as
    likely as when it was made, and `settle_norms` in the training takes them anew after every generation."""

    def __init__(self, shape: Shape) -> None:
        super().__init__()
        self.shape = shape
        self.mortal, self.ours, self.fuse = Mortal(*shape.mortal), Ours(*shape.ours), Fuse(shape.ours[0])
        # Every open move is equally likely at the start, and worth nothing to anybody.
        for last in (self.mortal.dqn, self.ours.policy_cards, self.ours.policy_pooled[-1], self.ours.oracle_cards, self.ours.oracle_pooled[-1]):
            nn.init.zeros_(last.weight)
            nn.init.zeros_(last.bias)

    def _play(self, planes: torch.Tensor, legal: torch.Tensor):
        # In mixed precision everything that reads the planes would cut them to half the width anyway.
        half = torch.is_autocast_enabled(planes.device.type)
        x = planes.to(torch.get_autocast_dtype(planes.device.type) if half else self.fuse.bias.dtype) / 255
        legal = legal.to(x.dtype)
        phi, mortal = self.mortal(x, legal)
        features, ours = self.ours(x, legal)
        logits = self.fuse(phi, mortal, features, ours, legal).float().masked_fill(legal == 0, float("-inf"))
        return x, phi, features, logits

    def forward(self, planes: torch.Tensor, legal: torch.Tensor) -> torch.Tensor:
        """The logits played; all that a move needs."""
        return self._play(planes, legal)[-1]

    def moves(self, planes: torch.Tensor, legal: torch.Tensor, hidden: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        """What `decide` says but for the judge, asked for in the same way, so that a network which only plays can stand in for one that learns."""
        x, phi, features, logits = self._play(planes, legal)
        return logits, self._read(x, phi, features)

    def _read(self, x: torch.Tensor, phi: torch.Tensor, features: torch.Tensor) -> torch.Tensor:
        """Who of the other three is thought to hold each card, as `(positions, 3, cards)` logits, from the next to play on."""
        return (self.ours.hands(torch.cat([features, self.ours.belief(x)], 1)) + self.fuse.hands_fix(phi).unflatten(-1, (OPPONENTS, CARDS))).float()

    def _judge(self, x: torch.Tensor, hidden: torch.Tensor, features: torch.Tensor) -> torch.Tensor:
        """What each move is worth to each of the four, the one to move first, as `(positions, 4, moves)`, to a judge who sees every hand.
        What a deal pays adds up to nothing over the four, and so does this."""
        seen = torch.cat([features.detach(), self.ours.oracle(torch.cat([x, hidden.to(x.dtype) / 255], 1))], 1)
        rest = self.ours.oracle_pooled(seen.mean(-1)).unflatten(-1, (4, ACTIONS - CARDS))
        worth = torch.cat([self.ours.oracle_cards(seen), rest], -1).float()
        return worth - worth.mean(1, keepdim=True)

    def decide(self, planes: torch.Tensor, legal: torch.Tensor, hidden: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
        """The logits, who is thought to hold what, and what each move is worth to one who sees every hand."""
        x, phi, features, logits = self._play(planes, legal)
        return logits, self._read(x, phi, features), self._judge(x, hidden, features)

    def everything(self, planes: torch.Tensor, legal: torch.Tensor, hidden: torch.Tensor):
        """For training: the logits, what each move is worth with every hand open, the value of the position as the player sees it, and
        who of the other three is thought to hold each card. The policy's loss alone trains the two towers it plays from, as in mahjong."""
        x, phi, features, logits = self._play(planes, legal)
        phi, features = phi.detach(), features.detach()
        value = (self.ours.value(features.mean(-1)) + self.fuse.value_fix(phi)).squeeze(-1).float()
        return logits, self._judge(x, hidden, features), value, self._read(x, phi, features)

    def take(self, saved: dict) -> None:
        """Takes on the numbers of a saved network, where its own lie."""
        if shape_of(saved) != self.shape:
            raise ValueError(f"a network of {saved['shape']} does not fit into one of {self.shape}")
        missing, unexpected = self.load_state_dict(saved["net"], strict=False)
        # The judge only serves the training, and is of another kind in the run `first`: a network plays as well without it.
        if strange := [key for key in (*missing, *unexpected) if not key.startswith("ours.oracle")]:
            raise ValueError(f"the saved network does not fit this one: {strange[:4]}")


def save(net: Combined, path, **notes) -> None:
    torch.save({"shape": asdict(net.shape), "planes": PLANES, "actions": ACTIONS, "net": {k: v.cpu() for k, v in net.state_dict().items()}, **notes}, path)


#: The layers that the planes go into. The judge's gets the hidden hands after them.
READERS = ["mortal.brain.0.weight", "ours.tower.0.weight", "ours.belief.0.weight", "ours.oracle.0.weight"]


def widen(numbers: dict[str, torch.Tensor], planes: int) -> None:
    """Has a network that learned from the first `planes` planes read all that the engine has now. Those that came later weigh nothing at
    first, so that it plays as it did."""
    for name in READERS:
        old = numbers[name]
        numbers[name] = torch.cat([old[:, :planes], old.new_zeros(len(old), PLANES - planes, old.shape[2]), old[:, planes:]], 1)


def read(path) -> dict:
    """What `save` has written, if this engine can play it."""
    saved = torch.load(path, map_location="cpu", weights_only=True)
    if saved["planes"] > PLANES or saved["actions"] != ACTIONS:
        raise ValueError(f"{path} reads {saved['planes']} planes and plays {saved['actions']} moves; the engine has {PLANES} and {ACTIONS}")
    widen(saved["net"], saved["planes"])
    return saved


def shape_of(saved: dict) -> Shape:
    return Shape(**{key: tuple(value) for key, value in saved["shape"].items()})


def load(path, device: str = "cuda") -> Combined:
    saved = read(path)
    net = Combined(shape_of(saved))
    net.take(saved)
    return net.to(device).eval()
