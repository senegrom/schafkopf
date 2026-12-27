"""This PC's graphics card and memory, which others need too: who else computes there, whether somebody wants the card, how much room is
left. Only the standard library, so that a program which merely watches stays small."""
from __future__ import annotations

import ctypes
import msvcrt
import os
import time
from ctypes import wintypes
from pathlib import Path

HOME = Path(__file__).resolve().parent.parent
#: Where every run writes. A run that lasts for days is started from a copy of the code that nobody works in, and still writes here.
RUNS = Path(os.environ.get("SCHAFKOPF_RUNS", HOME / "runs"))
#: Whoever wants the card for themselves makes this file, best with a word about who and why in it, and removes it afterwards.
GIVE_WAY = RUNS / "GIVE-WAY"
#: Seconds between two looks at the card.
PAUSE = 30


class _Program(ctypes.Structure):
    _fields_ = [("pid", ctypes.c_uint), ("memory", ctypes.c_ulonglong), ("instance", ctypes.c_uint), ("part", ctypes.c_uint)]


class _Memory(ctypes.Structure):
    _fields_ = [("length", ctypes.c_uint32), ("load", ctypes.c_uint32)]
    _fields_ += [(name, ctypes.c_uint64) for name in ("all", "free", "reserve", "reserve_free", "own", "own_free", "extended")]


class _Used(ctypes.Structure):
    _fields_ = [("length", wintypes.DWORD), ("faults", wintypes.DWORD)]
    _fields_ += [(name, ctypes.c_size_t) for name in ("most_in_memory", "in_memory", "most_paged", "paged", "most_other", "other", "reserved", "most_reserved")]


_kernel = ctypes.WinDLL("kernel32")
_kernel.K32GetProcessMemoryInfo.argtypes = [wintypes.HANDLE, ctypes.POINTER(_Used), wintypes.DWORD]
_kernel.OpenProcess.restype, _kernel.OpenProcess.argtypes = wintypes.HANDLE, [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
_kernel.QueryFullProcessImageNameW.argtypes = [wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD)]
_kernel.CloseHandle.argtypes = [wintypes.HANDLE]
_driver = None


def _path(pid: int) -> str:
    handle = _kernel.OpenProcess(0x1000, False, pid)
    if not handle:
        return ""
    text, length = ctypes.create_unicode_buffer(1024), wintypes.DWORD(1024)
    _kernel.QueryFullProcessImageNameW(handle, 0, text, ctypes.byref(length))
    _kernel.CloseHandle(handle)
    return text.value


def others_on_the_card() -> list[str]:
    """Other Python programs that compute on the card. The driver is asked itself, so that no program is started for every look; if it
    does not answer, nobody is reported."""
    global _driver
    try:
        if _driver is None:
            nvml, card = ctypes.CDLL("nvml.dll"), ctypes.c_void_p()
            if nvml.nvmlInit_v2() or nvml.nvmlDeviceGetHandleByIndex_v2(0, ctypes.byref(card)):
                return []
            _driver = nvml, card
        nvml, card = _driver
        count, programs = ctypes.c_uint(512), (_Program * 512)()
        if nvml.nvmlDeviceGetComputeRunningProcesses_v3(card, ctypes.byref(count), programs):
            return []
    except OSError:
        return []
    paths = ((program.pid, _path(program.pid)) for program in programs[: count.value] if program.pid != os.getpid())
    return [f"{pid} {path}" for pid, path in paths if "python" in Path(path).name.lower()]


def who_wants_the_card() -> str | None:
    try:
        return f"{GIVE_WAY.name}: {GIVE_WAY.read_text(encoding='utf-8', errors='replace').strip()[:200]}"
    except FileNotFoundError:
        return ", ".join(others_on_the_card()) or None


class GiveWay(Exception):
    """Somebody else wants the card."""


class Guard:
    """Asked as often as one likes, looks twice a minute whether somebody else wants the card, and remembers who."""

    def __init__(self) -> None:
        self.looked, self.reason = time.monotonic(), None

    def wanted(self) -> str | None:
        if self.reason is None and time.monotonic() - self.looked >= PAUSE:
            self.looked, self.reason = time.monotonic(), who_wants_the_card()
        return self.reason

    def check(self) -> None:
        if self.wanted():
            raise GiveWay


#: How much all programs of this PC may have reserved together before a run is not added to them, in GB. Windows widens its page file as
#: needed: on 26 December the limit went from 45 to 55 by itself, and on the 27th it stood at 60.
RESERVED_AT_MOST = 53.0


def memory() -> tuple[float, float]:
    """How much memory this PC has free, and how much its programs have reserved, in GB. Windows counts what a program holds on the card as
    reserved on the PC as well."""
    memory = _Memory(length=ctypes.sizeof(_Memory))
    _kernel.GlobalMemoryStatusEx(ctypes.byref(memory))
    return memory.free / 2**30, (memory.reserve - memory.reserve_free) / 2**30


def own_memory() -> tuple[float, float, float]:
    """What this program has in memory, what it has reserved, with what it holds on the card, and the most it ever had reserved, in GB. The limit it
    runs under counts what is reserved."""
    used = _Used(length=ctypes.sizeof(_Used))
    _kernel.K32GetProcessMemoryInfo(-1, ctypes.byref(used), used.length)
    return used.in_memory / 2**30, used.reserved / 2**30, used.most_reserved / 2**30


def too_little_memory(card_gb: float, least: float = 4.0) -> str | None:
    """Why a run that takes this much of the card should not start now, if so: it holds about 2.5 GB in memory, and reserves 3.5 more than it
    takes of the card. Asked by the run itself, what it has taken so far is a part of that."""
    free, reserved = memory()
    mine, mine_reserved, _ = own_memory()
    if free + mine < least or reserved - mine_reserved + card_gb + 3.5 > RESERVED_AT_MOST:
        return f"this PC has {free:.1f} GB of memory free and {reserved:.0f} GB reserved"
    return None


def only_one(path: Path):
    """A lock that lasts as long as the file it returns stays open, and ends with the program however that ends; None if it is taken."""
    path.parent.mkdir(parents=True, exist_ok=True)
    file = path.open("a+")
    try:
        file.seek(0)
        msvcrt.locking(file.fileno(), msvcrt.LK_NBLCK, 1)
    except OSError:
        file.close()
        return None
    return file
