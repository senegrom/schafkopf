#!/usr/bin/env python3
"""Draws branding/icon.svg as the browser's and the home screen's icons.

Optional development tool: python -m pip install Pillow PyMuPDF
The files it writes are committed; a build of the page needs no Python.
"""
from __future__ import annotations

import argparse
import io
from pathlib import Path

import fitz
from PIL import Image

WEB = Path(__file__).resolve().parents[1]
PNG_SIZES = {
    'favicon-16x16.png': 16,
    'favicon-32x32.png': 32,
    'apple-touch-icon.png': 180,
    'icons/schafkopf-192.png': 192,
    'icons/schafkopf-512.png': 512,
}


def drawn(size: int) -> Image.Image:
    """The icon at this size, drawn four times as large and then made smaller."""
    page = fitz.open(stream=(WEB / 'branding' / 'icon.svg').read_bytes(), filetype='svg')[0]
    scale = 4 * size / page.rect.width
    large = Image.open(io.BytesIO(page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False).tobytes('png'))).convert('RGB')
    return large.resize((size, size), Image.Resampling.LANCZOS)


def export_icons(output: Path) -> None:
    (output / 'icons').mkdir(parents=True, exist_ok=True)
    for name, size in PNG_SIZES.items():
        drawn(size).save(output / name, 'PNG', optimize=True)
    # A phone may cut this one to a circle: the whole acorn keeps inside it.
    maskable = Image.new('RGB', (512, 512), drawn(512).getpixel((0, 0)))
    maskable.paste(drawn(420), (46, 46))
    maskable.save(output / 'icons/schafkopf-512-maskable.png', 'PNG', optimize=True)
    sizes = [16, 32, 48]
    drawn(48).save(output / 'favicon.ico', format='ICO', sizes=[(size, size) for size in sizes], append_images=[drawn(size) for size in sizes[:-1]])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=WEB / 'public')
    export_icons(parser.parse_args().output)
