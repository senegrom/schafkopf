"""Self-play: the network sits at all four seats, plays a few thousand deals, and learns from what each deal paid (PPO, as in mahjong).

How good a move was is measured by a judge who sees every hand and says what each move is worth to each of the four. What was drawn by
chance later in the deal, by anybody, is taken out of the measure move by move: "Q-boosting", arXiv 2605.19235, formulas 3.2 and 3.3.

    python -m neural.train --name first --shape small --generations 200

`runs/<name>/log.jsonl` gets a line a generation, and `latest.pt` can be gone on from with `--resume`. `mean.pt` is the mean of the last
networks, which plays steadier than any of them. Every few generations both are measured against the plain player (`duel`), which the
network never plays against while it learns; and the mean meets earlier means and other networks (`meeting`), for whoever beats a weak player
does not show there whether he still gets better. Every `--keep-every` generations a mean is kept for good, in `versions`.

This PC is shared. Twice a minute the run looks whether somebody else wants the card (`neural/card.py`), and if so it saves itself and
ends, with an exit code that tells whoever starts it again. All its data lies on the card; Windows counts that as reserved on the PC as well, so `--card-gb`
limits it, and the run does not start without room for it."""
from __future__ import annotations

import argparse
import contextlib
import json
import os
import sys
import time
from collections.abc import Callable
from dataclasses import asdict, dataclass
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from .arena import ACTIONS, CARDS, CAREFUL, ENGINE, KONTRA, LED, NAMES, NETWORK, OBERS, ORACLE, PASS, PLANES, PLAY, PLAYED, TRUMPS, Arena
from .card import RUNS, GiveWay, Guard, memory, only_one, own_memory, too_little_memory, who_wants_the_card
from .matches import Counting, Place, duel, earlier, meeting
from .model import SHAPES, Combined, read, save, shape_of
from .recorded import Asked, Recorded

#: A payment of a hundred is a value of one.
SCALE = 100.0
#: How a run ends that has given way.
GAVE_WAY = 3
#: Stands where else the logarithm of a move's chance is, which is never above nought: the engine has counted this card out, and `worth` says what
#: each one brings.
TOLD = 1.0
#: Below this logarithm of its chance a move is hardly ever drawn. A Kontra that was forced stands there, and as soon as it becomes a little likelier it would
#: weigh more in the mean that ends the epochs than all other moves together.
HARDLY = -7.0
#: So many times as likely as when it was played a move may become before a lesson stops to pull it back.
FAR = 3.0
#: The games with a called Sau are the first of `NAMES`.
RUFE = 3


def autocast():
    return torch.autocast("cuda", torch.bfloat16)


@dataclass
class Rollout:
    planes: torch.Tensor
    hidden: torch.Tensor
    legal: torch.Tensor
    action: torch.Tensor
    #: The logarithm of its chance, or `TOLD`.
    logp: torch.Tensor
    #: What every move was worth to the one to move, as the judge saw it, or as it was counted out.
    worth: torch.Tensor
    #: What the move played turned out to be worth to each of the four, the one to move first: that, and what the rest of the deal added.
    target: torch.Tensor
    #: How far the moves played were from the mean of the open ones: the scale of the lesson.
    spread: float
    #: How often somebody with a thin hand was asked first whether he plays, and how often he said so of himself.
    thin: tuple[int, int]
    #: How many were held back from their Kontra or Re before the lead, and how likely the network itself was on average to say it when they were
    #: asked once more.
    held: tuple[int, float]
    results: dict[str, np.ndarray]


class Store:
    """Room on the card for the positions of a generation, the same for every generation: planes, what is hidden, the open moves, the move
    played, how likely it was, and what every move was worth. Joining the pieces of a generation, or widening the room, would need it twice."""

    #: More than a deal has on average, whatever is played: 28 cards that are not the last one of a hand, less those that were forced, and
    #: what is said, with Kontra and Re asked for twice. Runs without Kontra came to 25.5, the first one with it to 29.7.
    A_DEAL = 34

    def __init__(self, positions: int) -> None:
        self.full, self.columns = 0, []
        self._widen(positions)

    def _widen(self, positions: int) -> None:
        kinds = ((PLANES, CARDS), torch.uint8), ((ORACLE, CARDS), torch.uint8), ((ACTIONS,), torch.uint8), ((), torch.long), ((), torch.float), ((ACTIONS,), torch.half)
        old = self.columns or [None] * len(kinds)
        for i, ((shape, kind), column) in enumerate(zip(kinds, old)):
            wide = torch.empty((positions, *shape), dtype=kind, device="cuda")
            if column is not None:
                wide[: self.full] = column[: self.full]
            old[i] = wide
        self.columns = old

    def add(self, *pieces: torch.Tensor) -> None:
        end = self.full + len(pieces[0])
        if end > len(self.columns[0]):
            self._widen(end + end // 8)
        for column, piece in zip(self.columns, pieces, strict=True):
            column[self.full : end] = piece
        self.full = end

    def take(self) -> list[torch.Tensor]:
        """What has been added since the last time; it stands until something is added again."""
        full, self.full = self.full, 0
        return [column[:full] for column in self.columns]


@torch.no_grad()
def self_play(
    decide: Asked, store: Store, deals: int, seed: int, led: float, pushed: float, counted: float, how: Counting, trace: float, guard: Guard, told: float = 0.0, thin: float = 0.0,
    held: float = 0.0,
) -> Rollout:
    """Plays `deals` deals with the network at every seat. In a share of them, `led`, the plain player speaks and names in its place, so
    that there are always games to learn the play of the cards from, even when it has just learned that passing costs nothing.

    In a share of the others, `pushed`, somebody says that he plays as soon as he may, whatever his cards are. Else nobody would ever have to
    name a game with a hand on which the network passes, and it would not know how. That word was not its own, so nothing is learned from it.

    And in a share of all of them, `counted`, the engine counts the last tricks out for all four, as it does in the page (`how`). What comes before
    them is learned for endings that are played well, and is paid without the chance of one that is not. In a share of these cards, `told`, the
    network is told what each open one brings on average over the deals that were counted, and learns from that instead of from what one deal paid.

    A call costs whoever has the called Sau as much as the caller, and he was not asked. With a thin hand it brings the caller nothing, but the other
    one loses 14 by it, and a network that learns from its own payment alone cannot know. So for the lesson, and nowhere else, a yes of its own with
    such a hand that ends in a game with a called Sau is paid `thin` less.

    Kontra and Re are asked for before the lead and once more at the first card. Whoever is for it says so the first time, so the second question
    would only ever come to hands that are against it, and the network would say no there with any hand. So a share of these words before the lead,
    `held`, is turned into a no, from which nothing is learned, as it was not its own. Asked once more, half of those who were held say it whatever
    they draw, as the network is sure of its no by now and would hardly ever try it. From that answer it learns as from any other."""
    chance = np.random.default_rng(seed)
    dice, coins = (torch.Generator("cuda").manual_seed(seed + i) for i in range(2))
    is_led = chance.random(deals) < led
    kinds = np.where(is_led[:, None], LED, NETWORK).repeat(4, 1)
    push = torch.from_numpy(np.where(~is_led & (chance.random(deals) < pushed), chance.integers(4, size=deals), -1)).cuda()
    is_counted = chance.random(deals) < counted
    arena = Arena(deals, seed, kinds)
    course, thin_hands = [], torch.zeros(2, dtype=torch.long, device="cuda")
    has_spoken = torch.zeros(deals, dtype=torch.bool, device="cuda")
    # Who was held back at each table and has not been asked again; and how many were, how many were asked again, and how likely all these were to say it.
    was_held, held_back = torch.zeros((deals, 4), dtype=torch.bool, device="cuda"), torch.zeros(3, device="cuda")
    store.take()
    while True:
        tables, seats, _ = arena.pending()
        if not len(tables):
            break
        guard.check()
        planes, hidden, legal = (torch.from_numpy(a).cuda(non_blocking=True) for a in arena.observe(tables))
        logits, hands, worth = decide(planes, legal, hidden)
        gumbel = -torch.rand_like(logits).clamp_(1e-20, 1 - 1e-7).log_().neg_().log_()
        table, seat = (torch.from_numpy(a.astype(np.int64)).cuda() for a in (tables, seats))
        is_pushed = (push[table] == seat) & (legal[:, PLAY] > 0)
        push[table] = torch.where(is_pushed, -1, push[table])
        action = torch.where(is_pushed, PLAY, (logits + gumbel).argmax(-1))
        may_double, is_begun = legal[:, KONTRA] > 0, planes[:, PLAYED].flatten(1).count_nonzero(1) > 0
        coin = torch.rand((2, len(tables)), generator=coins, device="cuda")
        is_held = may_double & ~is_begun & (action == KONTRA) & (coin[0] < held)
        is_again = may_double & is_begun & was_held[table, seat]
        was_held[table, seat] = (was_held[table, seat] | is_held) & ~is_again
        action = torch.where(is_held, PASS, torch.where(is_again & (coin[1] < 0.5), KONTRA, action))
        is_chosen = ~is_pushed & ~is_held
        moves, is_late = action.cpu().numpy().astype(np.uint8), np.zeros(len(tables), bool)
        brings = np.full((len(tables), ACTIONS), np.nan, np.float32)
        if len(rows := np.flatnonzero(is_counted[tables])):
            on = torch.from_numpy(rows).cuda()
            likes, odds = logits[on, :CARDS].float().cpu().numpy(), hands[on].log_softmax(1).cpu().numpy() if how.by_odds else None
            given = tables[rows], np.where(np.isfinite(likes).any(1), likes.argmax(1), moves[rows]), likes, how.start, how.deals, odds
            best, late, *paid = arena.worths(*given) if told else arena.count(*given)
            moves[rows[late]], is_late[rows[late]] = best[late], True
            if told:
                brings[rows[late]] = np.pad(paid[0][late], ((0, 0), (0, ACTIONS - CARDS)))
        arena.step(tables, moves)
        is_late = torch.from_numpy(is_late).cuda()
        logps = logits.log_softmax(-1)
        held_back += torch.stack([is_held.sum(), is_again.sum(), (logps[:, KONTRA].exp() * is_again).sum()])
        own = (is_chosen & ~is_late).nonzero().squeeze(1)
        store.add(*(column[own] for column in (planes, hidden, legal, action, logps.gather(1, action[:, None]).squeeze(1), worth[:, 0])))
        others = 0
        if told:
            brings = torch.from_numpy(brings).cuda() / SCALE
            some = (is_late & brings.isfinite().all(1) & (torch.rand(len(tables), generator=dice, device="cuda") < told)).nonzero().squeeze(1)
            others = len(some)
            store.add(planes[some], hidden[some], legal[some], torch.from_numpy(moves).cuda()[some].long(), torch.full((others,), TOLD, device="cuda"), brings[some])
        # Whether somebody says of himself that he plays, with a hand on which nobody at a table would call a Sau: three trumps or fewer, or four and no Ober.
        trumps, obers = (planes[:, 0, cards].count_nonzero(1) for cards in (TRUMPS, OBERS))
        is_thin = ((trumps <= 3) | (trumps == 4) & (obers == 0)) & (legal[:, PLAY] > 0) & ~has_spoken[table] & ~is_pushed
        thinly = is_thin & (action == PLAY)
        thin_hands += torch.stack([is_thin.sum(), thinly.sum()])
        has_spoken[table] |= action == PLAY
        # Where each of the four sits, seen from the one to move; what the position is worth to them, and what the move played is.
        round_table = (seat[:, None] + torch.arange(4, device="cuda")) % 4
        value = (logps.exp()[:, None] * worth).sum(-1)
        played = worth.gather(2, action[:, None, None].expand(-1, 4, 1)).squeeze(2)
        # The endings that were counted out are no decisions of the network: the one before them is paid what the deal pays.
        early = (~is_late).nonzero().squeeze(1)
        course.append((table[early, None], round_table[early], value[early], played[early], is_chosen[early].nonzero().squeeze(1), thinly[early], others))
    results = arena.results()
    declarer, is_ruf = (torch.from_numpy(a).cuda() for a in (results["declarer"], (results["name"] >= 0) & (results["name"] < RUFE)))

    # From the payment back through every decision at the table, whoever made it. If the judge were right, nothing would be left over.
    after = torch.from_numpy(results["payment"]).cuda() / SCALE
    carried = torch.zeros_like(after)
    target, gains = [], []
    for table, round_table, value, played, own, thinly, others in reversed(course):
        gain = after[table, round_table] - played + trace * carried[table, round_table]
        gain[:, 0] -= (thinly & is_ruf[table[:, 0]] & (declarer[table[:, 0]] == round_table[:, 0])) * (thin / SCALE)
        after[table, round_table], carried[table, round_table] = value, gain
        # The cards that were counted out stand behind those of the same moment, and have no use for it.
        target.append(F.pad((played + gain)[own], (0, 0, 0, others)))
        gains.append((played + gain - value)[own, 0])
    were_held, asked_again, likely = held_back.tolist()
    second = int(were_held), likely / max(asked_again, 1)
    return Rollout(*store.take(), torch.cat(target[::-1]), float(torch.cat(gains).std()), tuple(thin_hands.tolist()), second, results)


@torch.no_grad()
def settle_norms(net: Combined, rollout: Rollout, batch: int, rounds: int = 8) -> None:
    """Takes the running figures of Mortal's BatchNorm anew from positions just played. They stand still while the policy learns.

    The cards that were counted out are left aside: with them the mixture would be another one from one generation to the next, and the network
    would play differently without having learned it."""
    mine = (rollout.logp < TOLD / 2).nonzero().squeeze(1)
    norms = [module for module in net.mortal.modules() if isinstance(module, nn.BatchNorm1d)]
    for norm in norms:
        norm.reset_running_stats()
        norm.momentum = None
        norm.train()
    for _ in range(rounds):
        with autocast():
            net.mortal.brain(rollout.planes[mine[torch.randint(len(mine), (batch,), device="cuda")]].float() / 255)
    for norm in norms:
        norm.momentum = 0.01
        norm.eval()


class Mean:
    """The mean of the last networks: its numbers alone. To play as the mean, the one network on the card takes them on for a while, so that
    its recordings serve both."""

    def __init__(self, net: Combined) -> None:
        self.net, self.state = net, {name: tensor.clone() for name, tensor in net.state_dict().items()}

    @torch.no_grad()
    def add(self, keep: float) -> None:
        """Every generation counts a little less than the next: `keep` of the mean stays when a new network is added."""
        mine = [self.state[name] for name, _ in self.net.named_parameters()]
        torch._foreach_lerp_(mine, list(self.net.parameters()), 1 - keep)

    @contextlib.contextmanager
    def worn(self):
        self._change_places()
        try:
            yield self.net
        finally:
            self._change_places()

    @torch.no_grad()
    def _change_places(self) -> None:
        for name, tensor in self.net.state_dict().items():
            other = self.state[name].clone()
            self.state[name].copy_(tensor)
            tensor.copy_(other)


def rates(args: argparse.Namespace, generation: int) -> tuple[float, float, float, float]:
    """The rate of learning, what is paid for chance in the play of the cards and in all that is said, and the share of the deals the plain
    player bids in. All stand until the run has settled; from then on they fall: by the root of the time, with the time, by the root of the
    time, and with the time. What is said is asked for seldom and decides a whole deal, and was settled long before the play."""
    past = max(generation / args.settled, 1.0)
    return args.lr / past**0.5, max(args.entropy / past, args.entropy_least), args.said_entropy / past**0.5, max(args.led / past, args.led_least)


def two_parts(net: Combined) -> tuple[list[nn.Parameter], list[nn.Parameter]]:
    """What plays, and what judges and guesses beside it: each is clipped by itself, so that a surprised critic does not hold the policy up."""
    beside = [net.ours.value, net.ours.belief, net.ours.hands, net.ours.oracle, net.ours.oracle_cards, net.ours.oracle_pooled, net.fuse.value_fix, net.fuse.hands_fix]
    beside = [parameter for module in beside for parameter in module.parameters()]
    known = set(map(id, beside))
    return [parameter for parameter in net.parameters() if id(parameter) not in known], beside


#: What a lesson tells of itself, in this order: all but `guessed` and the last two of the network's own moves, and `missed` of the cards that were counted
#: out, which a lesson has `counted` among its positions: how much less its play brings there than the best card.
FIGURES = ("entropy", "said", "judged", "public", "guessed", "clipped", "kl", "missed", "counted")


def lesson(net: Combined, args: argparse.Namespace):
    """The lesson from one part of a batch, to be recorded: it adds to the gradients and returns the `FIGURES`, both weighed by `share`."""

    def run(planes, hidden, legal, action, logp, worth, target, spread, entropy_weights, share) -> torch.Tensor:
        with torch.autocast("cuda", torch.bfloat16, cache_enabled=False):
            logits, judge, value, hands = net.everything(planes, legal, hidden)
        logps = logits.log_softmax(-1)
        chances = logps.exp()
        own = (logp < TOLD / 2).float()
        of_own = lambda numbers: (numbers * own).sum() / own.sum().clamp(min=1)  # noqa: E731
        moved = (logps.gather(1, action[:, None]).squeeze(1) - logp) * own
        ratio = moved.exp()
        # Against what the policy would get here as it is now, by the judge's word when the deal was played.
        gain = (target[:, 0] - (chances.detach() * worth).sum(-1)) / spread
        surrogate = torch.min(ratio * gain, ratio.clamp(1 - args.clip, 1 + args.clip) * gain)
        # A move that has lost and has become a thousand times as likely meanwhile would be the whole of its batch. Beyond this it is left alone until the
        # next generation ("dual-clip PPO", arXiv 1912.09729).
        surrogate = torch.where(gain < 0, torch.max(surrogate, FAR * gain), surrogate)
        # Where it is known what each card brings, no chance is left in it: what the policy brings on average is what is to rise.
        brought = (chances * worth).sum(-1)
        surrogate = torch.where(own > 0, surrogate, brought / spread).mean()
        missed = (worth.float().masked_fill(legal == 0, -torch.inf).amax(-1) - brought) * (1 - own)
        entropy = -(chances * logps.masked_fill(legal == 0, 0.0)).sum(-1)
        # Where no card is open, something is to be said: in the bidding, for the name of the game, Kontra and Re.
        said = (legal[:, :CARDS].amax(-1) == 0).float()
        by_chance = (entropy * torch.lerp(entropy_weights[0], entropy_weights[1], said)).mean()
        # What a deal paid is asked of the moves alone that somebody has chosen himself.
        judged = F.mse_loss(judge.gather(2, action[:, None, None].expand(-1, 4, 1)).squeeze(2), target, reduction="none").mean(-1)
        public = F.mse_loss(value, target[:, 0], reduction="none")
        # Which of the other three holds a card, asked of the cards that one of them holds.
        holder = hidden > 0
        guessed = -(hands.log_softmax(1) * holder).sum() / holder.sum().clamp(min=1)
        loss = -surrogate - by_chance + args.value_weight * ((judged + public) * own).mean() + args.belief_weight * guessed
        (loss * share).backward()
        clipped = ((ratio - 1).abs() > args.clip).float()
        figures = of_own(entropy), (entropy * said).sum() / said.sum().clamp(min=1), of_own(judged), of_own(public), guessed, of_own(clipped), of_own((ratio - 1 - moved) * (logp > HARDLY)), missed.mean(), 1 - own.mean()
        return torch.stack(figures).detach() * share

    return run


def blank_question(size: int) -> list[torch.Tensor]:
    """What `decide` is asked, in shape and kind."""
    shapes = (PLANES, CARDS), (ACTIONS,), (ORACLE, CARDS)
    return [torch.ones((size, *shape), dtype=torch.uint8, device="cuda") for shape in shapes]


def blank_lesson(size: int) -> list[torch.Tensor]:
    """What a lesson is given, in shape and kind."""
    planes, legal, hidden = blank_question(size)
    action, one = torch.zeros(size, dtype=torch.long, device="cuda"), torch.ones(size, device="cuda")
    return [planes, hidden, legal, action, one, one[:, None].expand(-1, ACTIONS).half(), one[:, None].expand(-1, 4), one[0], one[:2], one[0]]


def learn(teach: Recorded, optimiser: torch.optim.Optimizer, rollout: Rollout, args: argparse.Namespace, entropy_weights: list[float], guard: Guard) -> dict[str, float]:
    """Learns from what was played; asked to give way, from as much of it as was possible until then."""
    plays, beside = (group["params"] for group in optimiser.param_groups)
    spread, weight, share = (torch.tensor(number, device="cuda") for number in (rollout.spread, entropy_weights, args.part / args.batch))
    columns = rollout.planes, rollout.hidden, rollout.legal, rollout.action, rollout.logp, rollout.worth, rollout.target
    figures, norms = [], []
    for epoch in range(args.epochs):
        begun = len(figures)
        for batch in torch.randperm(len(rollout.action), device="cuda").split(args.batch):
            # What is left over at the end waits for the next epoch, in which the order is another.
            if len(batch) < args.batch or guard.wanted():
                break
            # In parts, whose gradients add up to the batch's: the memory that one part needs is all that learning needs.
            optimiser.zero_grad(set_to_none=False)
            figures.append(sum(teach(*(column[at] for column in columns), spread, weight, share).clone() for at in batch.split(args.part)))
            norms.append(nn.utils.clip_grad_norm_(plays, 1.0, error_if_nonfinite=True))
            nn.utils.clip_grad_norm_(beside, 1.0, error_if_nonfinite=True)
            optimiser.step()
        if len(figures) == begun:
            break
        kl = float(torch.stack(figures[begun:]).mean(0)[FIGURES.index("kl")])
        if kl > args.target_kl or guard.wanted():
            break
    if not figures:
        raise GiveWay
    out = dict(zip(FIGURES, torch.stack(figures).mean(0).tolist()))
    target = rollout.target[rollout.logp < TOLD / 2]
    return {
        "entropy": out["entropy"], "entropy_said": out["said"], "kl": kl, "clipped": out["clipped"], "grad": float(torch.stack(norms).mean()), "epochs": epoch + 1, "updates": len(figures),
        # How much of what a deal pays the judge foresees, with every hand open, and how much the player.
        "foreseen_open": 1 - out["judged"] / float(target.var()), "foreseen": 1 - out["public"] / float(target[:, 0].var()),
        "belief": out["guessed"], "spread": rollout.spread,
        # What its own play of the cards that were counted out brings less than the best of them, in the units of the tariff.
        "missed": SCALE * out["missed"] / max(out["counted"], 1e-6),
    }


def states(folder: Path) -> list[Path]:
    """What the run has saved of itself, oldest first."""
    return sorted(folder.glob("state-*.pt"), key=lambda file: int(file.stem.removeprefix("state-")))


def save_state(folder: Path, generation: int, net: Combined, mean: Mean, optimiser: torch.optim.Optimizer) -> None:
    """Everything a run needs to go on, in one file. The last two are kept: if the PC stops in the middle of writing, one is whole."""
    file = folder / f"state-{generation}.pt"
    with file.with_suffix(".part").open("wb") as part:
        parts = {"net": net.state_dict(), "mean": mean.state, "optimiser": optimiser.state_dict()}
        torch.save({"generation": generation, "shape": asdict(net.shape), "engine": ENGINE, **parts}, part)
        part.flush()
        os.fsync(part.fileno())
    file.with_suffix(".part").replace(file)
    for old in states(folder)[:-2]:
        old.unlink()


def newest_state(folder: Path) -> dict | None:
    for file in reversed(states(folder)):
        try:
            return torch.load(file, map_location="cpu", weights_only=True)
        except Exception as fault:  # noqa: BLE001 - whatever is wrong with a file that was cut off, the one before it is read
            print(f"{file.name} cannot be read ({fault}); the one before it is taken", flush=True)
    return None


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--name", required=True)
    parser.add_argument("--shape", choices=SHAPES, default="small")
    parser.add_argument("--generations", type=int, default=200, help="where the run ends; the rates do not depend on it, so it can go on later")
    parser.add_argument("--deals", type=int, default=4096, help="deals a generation")
    parser.add_argument("--batch", type=int, default=2048)
    parser.add_argument("--part", type=int, default=2048, help="how much of a batch is learned from at once")
    parser.add_argument("--card-gb", type=float, default=4.0, help="the most the run may take of the card's memory")
    parser.add_argument("--mean", type=float, default=0.9, help="how much of the mean network stays when a new one is added")
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--entropy", type=float, default=0.02, help="how much is paid for playing by chance, at the start")
    parser.add_argument("--entropy-least", type=float, default=0.001)
    parser.add_argument("--said-entropy", type=float, default=0.02, help="the same for all that is said: the bidding, the game's name, Kontra and Re")
    parser.add_argument("--led", type=float, default=0.5, help="share of the deals the plain player bids in, at the start")
    parser.add_argument("--led-least", type=float, default=0.05)
    parser.add_argument("--pushed", type=float, default=0.03, help="share of the deals in which somebody says that he plays, whatever his cards are")
    parser.add_argument("--counted", type=float, default=0.8, help="share of the deals whose last tricks are counted out by the engine")
    parser.add_argument("--told", type=float, default=0.5, help="share of the cards counted out of which the network is told what each one brings")
    parser.add_argument("--thin", type=float, default=0.0, help="so much less is a yes paid in the lesson that calls a Sau with a thin hand, in the units of the tariff")
    parser.add_argument("--held", type=float, default=0.0, help="share of the Kontra and Re before the lead that is held back, so that the question at the first card is learned too")
    parser.add_argument("--count-from", type=int, default=Counting().start, help="from which trick on is counted, from 0; also in every measurement")
    parser.add_argument("--count-deals", type=int, default=Counting().deals)
    parser.add_argument("--count-by-odds", type=int, choices=(0, 1), default=0, help="1: over the deals that the network's own reading of the hands holds for likely")
    parser.add_argument("--settled", type=float, default=100, help="the generation from which the rates fall")
    parser.add_argument("--clip", type=float, default=0.2)
    parser.add_argument("--target-kl", type=float, default=0.03)
    parser.add_argument("--trace", type=float, default=0.95)
    parser.add_argument("--value-weight", type=float, default=0.5)
    parser.add_argument("--belief-weight", type=float, default=0.1)
    parser.add_argument("--duel-every", type=int, default=10)
    parser.add_argument("--duel-deals", type=int, default=4096)
    parser.add_argument("--save-every", type=int, default=10)
    parser.add_argument("--keep-every", type=int, default=50, help="how often a mean is kept, to be met by later ones")
    parser.add_argument("--rivals", type=Path, nargs="*", default=(), help="other saved networks that every mean meets")
    parser.add_argument("--meeting-deals", type=int, default=8192)
    parser.add_argument("--seed", type=int, default=1)
    parser.add_argument("--resume", action="store_true")
    args = parser.parse_args()
    folder = RUNS / args.name
    lock = only_one(folder / "running.lock")
    if lock is None:
        sys.exit(f"{args.name} is running already")
    if wanted := who_wants_the_card():
        print(f"the graphics card is wanted: {wanted}", flush=True)
        sys.exit(GAVE_WAY)
    if reason := too_little_memory(args.card_gb):
        print(f"not now: {reason}", flush=True)
        sys.exit(GAVE_WAY)
    if bool(states(folder)) != args.resume:
        sys.exit(f"{folder} has nothing to go on from" if args.resume else f"{folder} has a run already; --resume goes on with it")
    torch.cuda.set_per_process_memory_fraction(args.card_gb * 2**30 / torch.cuda.get_device_properties(0).total_memory)
    torch.set_float32_matmul_precision("high")
    torch.backends.cudnn.benchmark = True

    state = newest_state(folder) if args.resume else None
    if args.resume and state is None:
        sys.exit(f"nothing in {folder} can be read")
    if state and state["engine"] != ENGINE:
        sys.exit(f"{args.name} was begun with the engine {state['engine']}, and this is {ENGINE}: set SCHAFKOPF_ENGINE to go on with its own")
    begin = state["generation"] if state else 0
    torch.manual_seed(args.seed * 1_000_003 + begin)
    net = Combined(shape_of(state) if state else SHAPES[args.shape]).cuda().eval()
    plays, beside = two_parts(net)
    optimiser = torch.optim.AdamW([{"params": plays}, {"params": beside}], lr=args.lr, weight_decay=1e-4, fused=True)
    if state:
        net.load_state_dict(state["net"])
    mean = Mean(net)
    if state:
        for name, tensor in mean.state.items():
            tensor.copy_(state["mean"][name])
        optimiser.load_state_dict(state["optimiser"])
        del state
    journal = folder / "log.jsonl"
    # The PC may have stopped in the middle of a line. What comes now begins on one of its own.
    is_cut_off = journal.exists() and journal.read_bytes()[-1:] not in (b"", b"\n")
    log = journal.open("a", encoding="utf-8")
    if is_cut_off:
        log.write("\n")
    guard = Guard()

    # Everything the card does over and over is recorded first. The recordings share their memory, as none of them needs what another has
    # left there; the questions come before the lesson, whose many small pieces fit into their few big ones, but not the other way round.
    # The lesson adds to gradients that are there.
    if args.batch % args.part:
        sys.exit("a batch has to be made of whole parts")
    pool = torch.cuda.graph_pool_handle()
    decide = Asked(net.decide, pool)
    decide(*blank_question(1))
    # Whom a mean meets: earlier ones, and the other networks. One place for each shape is enough.
    places = {}
    for rival in (None, *args.rivals):
        try:
            shape = shape_of(read(rival)) if rival else net.shape
        except Exception as fault:  # noqa: BLE001 - a rival that is missing or broken is none, and the run goes on without it
            print(f"{rival} cannot be met: {fault}", flush=True)
            continue
        if shape not in places:
            places[shape] = Place(shape, pool)
            places[shape].asked(*blank_question(1))
    asked = torch.cuda.memory_reserved()
    for parameter in net.parameters():
        parameter.grad = torch.zeros_like(parameter)
    teach = Recorded(lesson(net, args), blank_lesson(args.part), pool)
    taught = torch.cuda.memory_reserved()
    store = Store(args.deals * Store.A_DEAL)

    versions = folder / "versions"
    versions.mkdir(exist_ok=True)
    how = Counting(args.count_from, args.count_deals, bool(args.count_by_odds))

    def note(**line) -> None:
        print(json.dumps(line, default=str), file=log, flush=True)
        print(json.dumps(line, default=str), flush=True)

    def is_due(generation: int) -> bool:
        return generation % args.duel_every == 0 or generation == args.generations

    def is_measured(generation: int) -> bool:
        """A line may be cut off, so the log is searched and not read."""
        with journal.open(encoding="utf-8", errors="replace") as lines:
            return any(line.startswith(f'{{"generation": {generation}, "duel"') and line.endswith("}\n") for line in lines)

    def tried(work: Callable, *given, **more) -> dict:
        """What comes of it or, as nothing that only measures may end the learning, what went wrong."""
        try:
            return work(*given, **more)
        except GiveWay:
            raise
        except Exception as fault:  # noqa: BLE001 - whatever it is, it stands in the log
            return {"fault": f"{type(fault).__name__}: {fault}"[:300]}

    def put_down(name: str, generation: int, keep: bool) -> dict:
        """The network as a file to play with, and `keep` one for good."""
        save(net, folder / f"{name}.pt", generation=generation)
        if keep:
            part = versions / f"{generation}.part"
            save(net, part, generation=generation)
            part.replace(versions / f"{name}-{generation}.pt")
        return {}

    def meet(rival: Path) -> dict:
        saved = read(rival)
        return meeting(decide, places[shape_of(saved)].seat(saved), args.meeting_deals, guard=guard, counting=(how, how))

    def measure(generation: int) -> None:
        """Both networks against the plain player, and the mean against the careful one, earlier means and other networks. What learning has left
        unused on the card is given back first, and what measuring leaves afterwards: the two need room of different sizes."""
        torch.cuda.empty_cache()
        both = tried(put_down, "latest", generation, keep=False) | {"duel": tried(duel, decide, args.duel_deals, guard=guard, counting=how)}
        # Changing places with the mean is not tried but has to succeed: with a mixture of the two nothing could go on.
        with mean.worn():
            both |= tried(put_down, "mean", generation, keep=generation % args.keep_every == 0 or generation == args.generations)
            both["duel_mean"] = tried(duel, decide, args.duel_deals, guard=guard, counting=how)
            both["duel_mean_careful"] = tried(duel, decide, args.duel_deals, against=CAREFUL, guard=guard, counting=how)
            both["meets"] = {rival.stem: tried(meet, rival) for rival in (*args.rivals, *earlier(versions, generation))}
        torch.cuda.empty_cache()
        ever = torch.cuda.max_memory_reserved() / 2**30, torch.cuda.max_memory_allocated() / 2**30, own_memory()[2]
        note(generation=generation, **both, memory={"card": round(ever[0], 1), "used": round(ever[1], 1), "mine": round(ever[2], 1), "free_and_reserved": [round(gb, 1) for gb in memory()]})

    recorded = [round(size / 2**30, 2) for size in (asked, taught, torch.cuda.memory_reserved())]
    note(run=args.name, engine=ENGINE, begins_at=begin, recorded_gb=recorded, **{key: value for key, value in vars(args).items() if key not in ("name", "resume")})
    finished = begin
    try:
        if not begin:
            note(generation=0, duel=duel(decide, args.duel_deals, guard=guard, counting=how))
        elif is_due(begin) and not is_measured(begin):
            # The run had to give way in the middle of it.
            measure(begin)
        for generation in range(begin, args.generations):
            began = time.perf_counter()
            lr, *entropy, led = rates(args, generation)
            for group in optimiser.param_groups:
                group["lr"] = lr
            # Seeds of deals: a stretch of its own for every generation, and for every run.
            rollout = self_play(decide, store, args.deals, args.seed * 10**9 + generation * args.deals, led, args.pushed, args.counted, how, args.trace, guard, args.told, args.thin, args.held)
            played = time.perf_counter()
            if generation == 0:
                # Before the first lesson: nothing changes by it, as every move is still equally likely.
                settle_norms(net, rollout, args.batch)
            learned = learn(teach, optimiser, rollout, args, entropy, guard)
            settle_norms(net, rollout, args.batch)
            mean.add(args.mean)
            finished = generation + 1
            if is_due(finished):
                with mean.worn():
                    settle_norms(net, rollout, args.batch)
            results = rollout.results
            named = np.bincount(results["name"][results["name"] >= 0], minlength=len(NAMES)) / args.deals
            shares = {"none": 1 - named.sum(), "ruf": named[:3].sum(), "wenz": named[3], "solo": named[9:13].sum(), "tout": named[13:23].sum()}
            line = {key: round(value, 4) for key, value in learned.items()} | {"shares": {key: round(float(share), 3) for key, share in shares.items()}}
            asked, said = rollout.thin
            line |= {"thin": round(said / max(asked, 1), 4), "held": rollout.held[0], "second": round(rollout.held[1], 4)}
            line |= {"positions": len(rollout.action), "told": int((rollout.logp > TOLD / 2).sum()), "seconds": [round(played - began, 1), round(time.perf_counter() - played, 1)]}
            del rollout, results
            note(generation=finished, at=time.strftime("%H:%M:%S"), **line)
            if finished % args.save_every == 0 or is_due(finished):
                save_state(folder, finished, net, mean, optimiser)
            if is_due(finished):
                measure(finished)
            guard.check()
    except GiveWay:
        if finished and not (folder / f"state-{finished}.pt").exists():
            save_state(folder, finished, net, mean, optimiser)
        note(generation=finished, at=time.strftime("%H:%M:%S"), gives_way_to=guard.reason)
        sys.exit(GAVE_WAY)


if __name__ == "__main__":
    main()
