#!/usr/bin/env python3
"""Makes the three pictures of this set from the scans that SOURCE.md names.

    python sheets.py <folder with the 32 scans>

whole.webp has every card, figures.webp the upper part of each Unter, Ober, König and Sau, signs.webp the four signs. The paper becomes pure white, so
that the page can print a card on any ground. The files are committed; a build of the page needs no Python.
Development tool: python -m pip install numpy opencv-python Pillow
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
# In the order of the page: suits from above, ranks from the left. The numbers are those in the names of the scans.
SUITS = ['eichel', 'gruen', 'herz', 'schellen']
RANKS = {'7': 8, '8': 7, '9': 6, 'unter': 4, 'ober': 3, 'koenig': 2, '10': 5, 'daus': 1}
COURT = ['unter', 'ober', 'koenig', 'daus']
WIDE = 480                      # Every card is worked on at this width; the places below are in its points.
WHOLE, FIGURE = (288, 506), (188, 204)
GAP = 4                         # Around every picture of a sheet, so that none shines into its neighbour.
RIM = 5                         # Paper left around a sign, for where it lies on no card.

# Where the upper part of each figure is: its middle, its top and its height.
UPPER = {
    'eichel-ober': (262, 29, 330), 'gruen-ober': (266, 29, 350), 'herz-ober': (300, 29, 330), 'schellen-ober': (262, 29, 330),
    'eichel-unter': (190, 32, 330), 'gruen-unter': (226, 32, 350), 'herz-unter': (190, 32, 330), 'schellen-unter': (206, 29, 350),
    'eichel-koenig': (262, 29, 345), 'gruen-koenig': (272, 29, 345), 'herz-koenig': (268, 29, 345), 'schellen-koenig': (292, 31, 345),
    'eichel-daus': (252, 338, 420), 'gruen-daus': (240, 336, 360), 'herz-daus': (250, 470, 340), 'schellen-daus': (250, 356, 415),
}
# The sign that stands beside a figure is painted over: the page shows it larger.
OLD_SIGN = {
    'eichel-ober': [(0, 0), (180, 0), (180, 150), (150, 176), (128, 186), (118, 262), (0, 262)],
    'gruen-ober': [(0, 0), (125, 0), (130, 80), (142, 100), (158, 112), (160, 140), (166, 165), (156, 195), (135, 235), (0, 235)],
    'herz-ober': [(0, 0), (212, 0), (212, 190), (0, 190)],
    'schellen-ober': [(0, 0), (180, 0), (180, 125), (160, 145), (115, 160), (105, 196), (0, 196)],
    'eichel-koenig': [(0, 0), (152, 0), (152, 215), (112, 225), (85, 262), (50, 292), (0, 292)],
    'gruen-koenig': [(0, 0), (176, 0), (176, 180), (160, 205), (142, 224), (70, 246), (0, 246)],
    'herz-koenig': [(0, 0), (166, 0), (168, 60), (182, 100), (168, 150), (120, 174), (62, 174), (0, 170)],
    'schellen-koenig': [(0, 0), (194, 0), (194, 150), (150, 180), (120, 192), (85, 184), (62, 152), (45, 120), (0, 112)],
}
# The clearest sign of each suit, and a line around it.
SIGNS = {
    'eichel-koenig': [(76, 40), (92, 40), (112, 58), (122, 80), (123, 138), (134, 146), (143, 168), (143, 190), (126, 206), (100, 215), (87, 215), (85, 227),
                      (70, 227), (72, 215), (48, 209), (30, 192), (25, 168), (32, 148), (40, 139), (41, 100), (47, 70), (62, 50)],
    'gruen-unter': [(90, 616), (102, 616), (125, 643), (162, 680), (174, 705), (179, 728), (173, 753), (157, 771), (128, 771), (105, 763), (102, 788),
                    (80, 788), (82, 780), (87, 766), (64, 772), (40, 766), (24, 747), (13, 733), (11, 715), (15, 702), (30, 678), (60, 650)],
    'herz-ober': [(60, 36), (82, 35), (104, 43), (116, 53), (124, 40), (146, 33), (168, 38), (184, 58), (187, 80), (180, 106), (161, 128), (131, 158),
                  (113, 178), (105, 173), (80, 142), (55, 114), (40, 88), (42, 62)],
    'schellen-ober': [(88, 25), (112, 26), (134, 38), (152, 56), (160, 76), (168, 90), (165, 110), (157, 132), (142, 151), (120, 157), (104, 164), (102, 180),
                      (90, 186), (78, 185), (68, 172), (70, 160), (48, 151), (30, 133), (20, 114), (16, 98), (20, 78), (28, 60), (46, 41), (66, 28)],
}


def scan(card, folder):
    suit, rank = card.split('-')
    return np.asarray(Image.open(folder / f'SPKW-Q9072-K278-{SUITS.index(suit) + 1}-{RANKS[rank]:02}-dt-{card}.jpg').convert('RGB'))


def corners(image):
    """The four corners of a card that lies on white: a straight line fitted to the first points of paper seen from each side."""
    paper = cv2.morphologyEx((image.min(2) < 244).astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    _, parts, stats, _ = cv2.connectedComponentsWithStats(paper)
    paper = parts == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
    lines = []
    for turned, far in ((False, False), (False, True), (True, False), (True, True)):
        seen = paper.T if turned else paper
        rows = np.arange(int(len(seen) * .08), int(len(seen) * .92))
        rows = rows[seen[rows].any(1)]
        first = np.argmax(seen[rows][:, ::-1] if far else seen[rows], 1).astype(float)
        at, edge = rows.astype(float), seen.shape[1] - 1 - first if far else first
        for _ in range(6):      # Without what lies beside the line.
            slope, start = np.polyfit(at, edge, 1)
            off = np.abs(edge - slope * at - start)
            near = off <= max(1., np.percentile(off, 85))
            at, edge = at[near], edge[near]
        lines.append((slope, start))
    left, right, top, bottom = lines

    def meet(upright, level):
        x = (upright[0] * level[1] + upright[1]) / (1 - upright[0] * level[0])
        return x, level[0] * x + level[1]
    return np.array([meet(left, top), meet(right, top), meet(right, bottom), meet(left, bottom)], np.float32)


def sides(corner):
    wide = np.linalg.norm(corner[1] - corner[0]) + np.linalg.norm(corner[2] - corner[3])
    return wide, np.linalg.norm(corner[3] - corner[0]) + np.linalg.norm(corner[2] - corner[1])


def straight(image, corner, high):
    """The card upright and WIDE wide, a hair inside its edge, with its paper evened and made pure white under lines and colours that stay."""
    middle = corner.mean(0)
    inside = (middle + (corner - middle) * .976).astype(np.float32)
    way = cv2.getPerspectiveTransform(inside, np.float32([[0, 0], [WIDE, 0], [WIDE, high], [0, high]]))
    card = cv2.warpPerspective(image, way, (WIDE, high), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    # The tone of the paper is a smooth surface through all places that are light and have little colour.
    _, colour, light = cv2.split(cv2.cvtColor(card.astype(np.uint8), cv2.COLOR_RGB2HSV))
    bright = light > np.percentile(light, 80) * .9
    paper = (bright & (colour < np.percentile(colour[bright], 60) + 18)).astype(np.float32)

    def smooth(a):
        return cv2.GaussianBlur(cv2.resize(a, (60, round(60 * high / WIDE)), interpolation=cv2.INTER_AREA), (0, 0), 14)
    share = smooth(paper) + 1e-4
    tone = np.dstack([smooth(card[..., c] * paper) / share for c in range(3)])
    print_ = np.clip(card / cv2.resize(tone, (WIDE, high), interpolation=cv2.INTER_CUBIC), 0, 1)
    ink = np.clip(((1 - print_).max(2, keepdims=True) * 255 - 14) / 30, 0, 1)
    card = Image.fromarray((255 - (1 - print_) * ink * ink * (3 - 2 * ink) * 255).round().astype(np.uint8))
    round_ = Image.new('L', (WIDE * 4, high * 4))
    ImageDraw.Draw(round_).rounded_rectangle((0, 0, WIDE * 4 - 1, high * 4 - 1), WIDE * .22, fill=255)
    return Image.composite(card, Image.new('RGB', card.size, 'white'), round_.resize(card.size, Image.Resampling.LANCZOS))


def scaled(card, box, size):
    """This part of a card at this size, with GAP more of the card around it."""
    left, top, right, bottom = box
    x, y = GAP * (right - left) / size[0], GAP * (bottom - top) / size[1]
    edge = round(max(x, y)) + 1
    wide = Image.new('RGB', (card.width + 2 * edge, card.height + 2 * edge), 'white')
    wide.paste(card, (edge, edge))
    return wide.resize((size[0] + 2 * GAP, size[1] + 2 * GAP), Image.Resampling.LANCZOS, box=(left - x + edge, top - y + edge, right + x + edge, bottom + y + edge))


def upper(name, card):
    if name in OLD_SIGN:
        card = card.copy()
        ImageDraw.Draw(card).polygon(OLD_SIGN[name], fill='white')
    middle, top, high = UPPER[name]
    half = high * FIGURE[0] / FIGURE[1] / 2
    return scaled(card, (middle - half, top, middle + half, top + high), FIGURE)


def first_sign(card):
    """How far below its top the highest sign on the right of a number card begins, as a share of its height. A frame is thinner than any sign."""
    ink = (np.asarray(card).min(2) < 170)[:, int(card.width * .68):int(card.width * .93)].mean(1) > .06
    return next(y for y in range(len(ink)) if ink[y:y + len(ink) // 40].all()) / len(ink)


def sign(card, line):
    """A sign cut out along its own outline, with a rim of paper."""
    inside = Image.new('L', card.size)
    ImageDraw.Draw(inside).polygon(line, fill=255)
    alone = np.asarray(Image.composite(card, Image.new('RGB', card.size, 'white'), inside))
    around, _ = cv2.findContours((alone.min(2) < 200).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    shape = np.zeros(alone.shape[:2], np.uint8)
    cv2.drawContours(shape, [max(around, key=cv2.contourArea)], -1, 255, cv2.FILLED)
    x, y, wide, high = cv2.boundingRect(shape)
    rim = cv2.dilate(shape, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * RIM + 1, 2 * RIM + 1)))
    rim = np.clip((cv2.GaussianBlur(rim, (0, 0), 2).astype(np.float32) - 96) * 4, 0, 255).astype(np.uint8)
    cut = np.dstack([alone, rim])[y - RIM - 1:y + high + RIM + 1, x - RIM - 1:x + wide + RIM + 1]
    return Image.fromarray(cut)


def main(folder):
    cards = [f'{suit}-{rank}' for suit in SUITS for rank in RANKS]
    corner = {card: corners(scan(card, folder)) for card in cards}
    high = round(WIDE * float(np.median([tall / wide for wide, tall in map(sides, corner.values())])))
    whole = Image.new('RGB', (len(RANKS) * (WHOLE[0] + 2 * GAP), len(SUITS) * (WHOLE[1] + 2 * GAP)), 'white')
    figures = Image.new('RGB', (len(COURT) * (FIGURE[0] + 2 * GAP), len(SUITS) * (FIGURE[1] + 2 * GAP)), 'white')
    signs, pips = {}, []
    for card in cards:
        suit, rank = card.split('-')
        picture, row = straight(scan(card, folder), corner[card], high), SUITS.index(suit)
        whole.paste(scaled(picture, (0, 0, WIDE, high), WHOLE), (list(RANKS).index(rank) * (WHOLE[0] + 2 * GAP), row * (WHOLE[1] + 2 * GAP)))
        if rank not in COURT:
            pips.append(first_sign(picture))
        else:
            figures.paste(upper(card, picture), (COURT.index(rank) * (FIGURE[0] + 2 * GAP), row * (FIGURE[1] + 2 * GAP)))
        if card in SIGNS:
            signs[suit] = sign(picture, SIGNS[card])
    row, x = Image.new('RGBA', (sum(s.width for s in signs.values()), max(s.height for s in signs.values())), (255, 255, 255, 0)), 0
    for suit in SUITS:
        row.paste(signs[suit], (x, 0))
        print(suit, 'sign at', [x + RIM + 1, RIM + 1, signs[suit].width - 2 * RIM - 2, signs[suit].height - 2 * RIM - 2])
        x += signs[suit].width
    print(f'pips {min(pips):.3f}')
    whole.save(HERE / 'whole.webp', quality=40, method=6)
    figures.save(HERE / 'figures.webp', quality=50, method=6)
    row.save(HERE / 'signs.webp', quality=80, method=6)
    for name in ('whole', 'figures', 'signs'):
        file = HERE / f'{name}.webp'
        print(file.name, Image.open(file).size, f'{file.stat().st_size / 1024:.0f} KB')


if __name__ == '__main__':
    main(Path(sys.argv[1]))
