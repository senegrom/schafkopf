"""Puts an exported network into the page: packed for the wire, with the runtime it runs on, and a sample of deals that the page's tests hold it to.

    python -m neural.export runs/third/mean.pt network.onnx
    python -m neural.web network.onnx web
    python -m neural.web large.onnx web --as large --deals 3

The page has two networks, a small one and a large one, and each is put there without touching the other.

The weights go as halves (float16), at half their bytes, which costs no move worth speaking of; the page makes them floats again, since its
runtime computes with nothing else. A packed file begins with the length of the whole one, the number of its weights' ranges, and each range's
place and length in the whole file, all as 32-bit numbers; then follows the whole file with those ranges as halves. Every file has a name made
from its contents, and the page checks what it loads against the SHA-256 in web/network/files.js.

The sample is played by the training's own engine and by the processor's own runtime: every network's decision of a few deals, as the SHA-256 of
the planes it saw and the move it made, and with every tenth what it says of each open move, which the page's tips are held to. Of the large
network's cards, which the page counts out, it also has what counting makes of them. An engine may make more planes than a network learned from,
always at the end: it sees the first ones."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np

from .arena import ACTIONS, CARDS, NETWORK, Arena
from .counted import DEALS, POSITIONS, START, odds

#: Smaller tensors stay floats: a scale or a norm's epsilon keeps every bit.
LEAST = 1024
HEAD = "/** What the page loads for the network, and checks: written by neural/web.py. */\n"
#: The deals of the sample begin with this one, and no training has used it.
SEED = 3 * 10**12
#: Of so many decisions one has its numbers in the sample.
TOLD = 10


def ranges(whole: bytes) -> list[tuple[int, int]]:
    """Where the large weights lie in the file. They are written one after another, as they stand in it, so that each is found after the last."""
    import onnx

    found, at = [], 0
    for tensor in onnx.load_from_string(whole).graph.initializer:
        if tensor.data_type == onnx.TensorProto.FLOAT and len(tensor.raw_data) >= LEAST:
            at = whole.index(tensor.raw_data, at)
            found.append((at, len(tensor.raw_data)))
            at += len(tensor.raw_data)
    return found


def packed(whole: bytes) -> bytes:
    where = ranges(whole)
    parts, last = [np.array([len(whole), len(where), *sum(where, ())], "<u4").tobytes()], 0
    for at, length in where:
        weights = np.frombuffer(whole, "<f4", length // 4, at)
        halves = weights.astype("<f2")
        if not np.isfinite(halves).all():
            raise SystemExit("a weight is too large for a half")
        parts += [whole[last:at], halves.tobytes()]
        last = at + length
    return b"".join([*parts, whole[last:]])


def rounded(whole: bytes) -> bytes:
    """The whole file with its large weights rounded to halves, which is what the page has to get out of the packed one."""
    out = bytearray(whole)
    for at, length in ranges(whole):
        out[at : at + length] = np.frombuffer(whole, "<f4", length // 4, at).astype("<f2").astype("<f4").tobytes()
    return bytes(out)


def unpacked(data: bytes) -> bytes:
    """The whole file as the page makes it again, so that the sample is played with the weights that the page has."""
    length, count = np.frombuffer(data, "<u4", 2)
    where = np.frombuffer(data, "<u4", 2 * int(count), 8).reshape(-1, 2).tolist()
    whole, at, last = bytearray(int(length)), 8 + 8 * int(count), 0
    for start, size in where:
        gap = start - last
        whole[last:start] = data[at : at + gap]
        at += gap
        whole[start : start + size] = np.frombuffer(data, "<f2", size // 4, at).astype("<f4").tobytes()
        at, last = at + size // 2, start + size
    whole[last:] = data[at:]
    return bytes(whole)


def learned_from(whole: bytes) -> int:
    """How many planes the network takes."""
    import onnx

    return onnx.load_from_string(whole).graph.input[0].type.tensor_type.shape.dim[1].dim_value


def sample(network: bytes, known: int, deals: int, is_counted: bool) -> list[dict]:
    """The decisions of each deal with the network at all four seats: what it saw, by its SHA-256, what it did, and in every tenth what it says of
    the open moves, one after another; and if its cards are counted out, what counting makes of each that is. The deal goes on with what the network
    did. Moves with nothing to choose are the engine's, and are not in here."""
    import onnxruntime

    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = 2
    session = onnxruntime.InferenceSession(network, options, providers=["CPUExecutionProvider"])
    arena = Arena(deals, SEED, np.full((deals, 4), NETWORK))
    played: list[list] = [[] for _ in range(deals)]
    while len(tables := arena.pending()[0]):
        planes, _, legal = arena.observe(tables)
        planes = np.ascontiguousarray(planes[:, :known])
        ratings, *hands = session.run(None, {"planes": planes, "legal": legal})
        moves = ratings.argmax(1)
        best, late = moves, np.zeros(len(tables), bool)
        if is_counted:
            best, late = arena.count(tables, moves, ratings[:, :CARDS], START, DEALS, odds(hands[0]) if hands else None, sure=True, positions=POSITIONS)
        for table, seen, move, said, is_open, card, is_late in zip(tables, planes, moves, ratings, legal, best, late):
            told = None if len(played[table]) % TOLD else [round(float(number), 4) for number in said[is_open != 0]]
            decision = [hashlib.sha256(seen.tobytes()).hexdigest(), int(move), told, int(card) if is_late else None]
            while decision[-1] is None:
                decision.pop()
            played[table].append(decision)
        arena.step(tables, moves)
    return [{"seed": SEED + table, "decisions": decisions} for table, decisions in enumerate(played)]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("network", type=Path)
    parser.add_argument("web", type=Path, help="the folder of the page")
    parser.add_argument("--as", dest="name", choices=("network", "large"), default="network", help="which of the page's networks it becomes: the small one, network, or the large one")
    parser.add_argument("--runtime", type=Path, help="another build of the runtime, whose loader belongs in web/runtime")
    parser.add_argument("--deals", type=int, default=24, help="how many deals the sample has")
    args = parser.parse_args()
    folder, whole = args.web / "network", args.network.read_bytes()
    network = packed(whole)
    if unpacked(network) != rounded(whole):
        raise SystemExit("the packed file does not unpack")
    folder.mkdir(exist_ok=True)
    listed = folder / "files.js"
    files = json.loads(listed.read_text(encoding="utf-8").partition(" = ")[2].rstrip(";\n")) if listed.exists() else {}
    for what, ending, data in (args.name, "bin", network), *([("runtime", "wasm", args.runtime.read_bytes())] if args.runtime else []):
        if what in files:
            (args.web / files[what]["url"]).unlink(missing_ok=True)
        name = f"{what}-{hashlib.sha256(data).hexdigest()[:12]}.{ending}"
        (folder / name).write_bytes(data)
        files[what] = {"url": f"network/{name}", "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
    known = learned_from(whole)
    files[args.name] |= {"whole": len(whole), "planes": known, "moves": ACTIONS}
    listed.write_text(HEAD + "export const FILES = " + json.dumps(files, indent=2) + ";\n", encoding="utf-8", newline="\n")
    fixture = args.web / "tests" / "fixtures" / f"{args.name}-deals.json"
    decisions = sample(unpacked(network), known, args.deals, args.name == "large")
    fixture.write_text(json.dumps(decisions) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps(files))


if __name__ == "__main__":
    main()
