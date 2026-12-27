"""Steps of the graphics card recorded once and replayed as a whole (CUDA graphs).

One lesson of the network is well over a thousand small steps, and the processor has to hand each of them to the card. On this PC, at the
lowest priority and beside other programs, that took longer than the steps themselves: a batch of 256 positions took as long as one of
1,024. A recording is handed over in one go. It works on the same memory every time, so what goes in is copied there, what comes out is
copied away at once, and every size of batch needs a recording of its own."""
from __future__ import annotations

from collections.abc import Callable, Sequence

import torch


class Recorded:
    """`run` as a recording. It gets the inputs on the card and returns a tensor or a tuple of them; it must not ask the card for a number
    on the way. Networks and their gradients are used where they lie, so they may change but not move."""

    #: All are recorded on one stream beside the usual one: only there does one recording find the room that another has left in their pool.
    side: torch.cuda.Stream | None = None

    def __init__(self, run: Callable, examples: Sequence[torch.Tensor], pool) -> None:
        self.inputs = [example.clone() for example in examples]
        if Recorded.side is None:
            Recorded.side = torch.cuda.Stream()
        side = Recorded.side
        # A few times as usual first: the card tries which way to compute is best, and that must not be in the recording.
        with torch.cuda.stream(side):
            for _ in range(3):
                run(*self.inputs)
        side.synchronize()
        self.graph = torch.cuda.CUDAGraph()
        with torch.cuda.graph(self.graph, pool=pool, stream=side):
            self.out = run(*self.inputs)

    def __call__(self, *inputs: torch.Tensor):
        for place, new in zip(self.inputs, inputs, strict=True):
            place[: len(new)].copy_(new) if new.dim() else place.copy_(new)
        self.graph.replay()
        return self.out


class Asked:
    """A question to a network, without gradients. There is a recording for 256, 512 and 1,024 positions; a question is filled up to the next
    one with whatever stood there before, and a longer one is asked in pieces. The answer is a copy."""

    def __init__(self, question: Callable, pool) -> None:
        self.question, self.pool, self.recordings = question, pool, {}

    def _run(self, *inputs: torch.Tensor):
        with torch.no_grad(), torch.autocast("cuda", torch.bfloat16, cache_enabled=False):
            return self.question(*inputs)

    def __call__(self, *inputs: torch.Tensor) -> tuple[torch.Tensor, ...]:
        if not self.recordings:
            # The biggest first, as the smaller ones then find room in what it has left.
            for size in SIZES:
                examples = [torch.ones((size, *x.shape[1:]), dtype=x.dtype, device="cuda") for x in inputs]
                self.recordings[size] = Recorded(self._run, examples, self.pool)
        answers = []
        for pieces in zip(*(x.split(SIZES[0]) for x in inputs)):
            n = len(pieces[0])
            out = self.recordings[min(size for size in SIZES if size >= n)](*pieces)
            answers.append([part[:n].clone() for part in out])
        return tuple(torch.cat(parts) for parts in zip(*answers))


#: More at once does not make the card faster, and takes more of it; fewer are not worth a recording of their own.
SIZES = (1024, 512, 256)
