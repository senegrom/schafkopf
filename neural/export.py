"""Writes a network as ONNX for the browser: what it plays, without the judge and without the reading of hands, which only serve the training.

    python -m neural.export runs/third/mean.pt network.onnx

In go the planes (`observe.rs`, bytes) and the open moves (bytes, 0 or 1), out comes a number for every move, minus infinity for one that is
not open: the largest is played. The file is checked with the processor's own runtime against the network itself, on positions of real deals.
`neural.web` then puts it into the page."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import torch
from torch import nn

from .arena import ACTIONS, CARDS, NETWORK, PLANES, Arena
from .model import load

#: What the reduced runtime of the page can compute (built for the riichi player of the same architecture).
OPERATORS = set(
    "Add BatchNormalization Cast Concat Constant ConstantOfShape Conv Div Equal Expand Flatten Gather Gemm Greater InstanceNormalization MatMul Mul Not "
    "ReduceMax ReduceMean ReduceSum Relu Reshape Shape Sigmoid Split Squeeze Sub Tanh Unsqueeze Where".split()
)


class PlainMish(nn.Module):
    """Mish without Softplus, which the runtimes of browsers lack or are slow at: with s the sigmoid and t = 1 - s, tanh(softplus(x)) is
    s (1 + t) / (1 + t^2)."""

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        s = torch.sigmoid(x)
        t = 1 - s
        return x * (s * (1 + t)) / (1 + t * t)


def without_softplus(module: nn.Module) -> None:
    for name, child in module.named_children():
        if isinstance(child, nn.Mish):
            setattr(module, name, PlainMish())
        else:
            without_softplus(child)


def positions(deals: int = 24) -> tuple[np.ndarray, np.ndarray]:
    """What is seen and what is open at every decision of a few deals, played by chance."""
    arena, seen, rng = Arena(deals, 2 * 10**12, np.full((deals, 4), NETWORK)), [], np.random.default_rng(1)
    while len(tables := arena.pending()[0]):
        planes, _, legal = arena.observe(tables)
        seen.append((planes, legal))
        arena.step(tables, (rng.random(legal.shape) * legal).argmax(1))
    return tuple(np.concatenate(part) for part in zip(*seen))


def main() -> None:
    import onnx
    import onnxruntime

    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("network")
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    torch.set_num_threads(2)
    net = load(args.network, "cpu")
    planes, legal = positions()
    with torch.no_grad():
        wanted = net(torch.from_numpy(planes), torch.from_numpy(legal)).numpy()
    without_softplus(net)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    example = torch.zeros((2, PLANES, CARDS), dtype=torch.uint8), torch.ones((2, ACTIONS), dtype=torch.uint8)
    names = ["planes", "legal"], ["moves"]
    torch.onnx.export(
        net, example, str(args.out), input_names=names[0], output_names=names[1], dynamic_axes={name: {0: "batch"} for name in sum(names, [])},
        opset_version=17, dynamo=False,
    )
    graph = onnx.load(str(args.out)).graph
    if missing := {node.op_type for node in graph.node} - OPERATORS:
        raise SystemExit(f"the page's runtime cannot compute {sorted(missing)}")
    session = onnxruntime.InferenceSession(str(args.out), providers=["CPUExecutionProvider"])
    got = np.concatenate([session.run(None, {"planes": planes[i : i + 64], "legal": legal[i : i + 64]})[0] for i in range(0, len(planes), 64)])
    is_open = legal > 0
    apart, same = np.abs(got - wanted)[is_open].max(), (got.argmax(1) == wanted.argmax(1)).mean()
    if apart > 1e-3 or same < 1 or np.isfinite(got[~is_open]).any():
        raise SystemExit(f"the file does not play like the network: {apart} apart, {same:.4f} of the moves the same")
    data = args.out.read_bytes()
    print(json.dumps({"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(), "planes": PLANES, "moves": ACTIONS, "positions": len(planes), "apart": float(apart)}))


if __name__ == "__main__":
    main()
