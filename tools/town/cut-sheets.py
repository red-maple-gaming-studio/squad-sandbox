"""Cuts tiling textures for Market Town 3D out of the Maple Ink v3 turnaround sheets (our own art).

Usage: python -I tools/town/cut-sheets.py "<folder with the v3 sheets>" town/assets/paint [names...]

Each texture is quilted from clear patches of a sheet: blocks are laid on a ring (so the result tiles), each picked to
agree with its neighbours and joined along the least visible seam. The average colour is then set to that of the
code-made texture it replaces (MEAN; slate and oak are nearer the v3 paintings), so the tints in palette.js keep
their meaning.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

V = '-turnaround-v3.jpg'
# name: (sheet, patches x0 y0 x1 y1, size of the tile in sheet pixels, block, output size, mean colour, share of the sheet's own hue)
CUT = {
    'slate': [('house-merchant', [(98, 128, 122, 232), (156, 116, 494, 230), (98, 690, 425, 790)])],
    'tile': [('house-cottage-claytile', [(100, 692, 412, 834)])],
    'thatch': [('house-stable', [(90, 135, 520, 275)])],
    'stone': [('house-merchant', [(227, 922, 360, 1030), (108, 922, 166, 1026)]), ('house-smithy', [(92, 366, 182, 436)])],
    'plaster': [('house-cottage-claytile', [(244, 862, 284, 1008), (303, 866, 342, 1008)])],
    'planks': [('prop-dock', [(262, 182, 425, 232), (110, 240, 176, 284), (270, 184, 400, 240)])],
    'timber': [('prop-dock', [(110, 290, 430, 300), (100, 308, 430, 320)])],
    'board': [('house-smithy', [(200, 400, 232, 458), (260, 400, 292, 458), (200, 382, 290, 388)])],
    'foliage': [('tree-oak', [(120, 128, 420, 225), (170, 90, 380, 170)])],
    'canvas': [('prop-market-stall', [(263, 125, 281, 225), (290, 125, 308, 225), (316, 125, 334, 225)])],
    'leaded': [('house-cottage-claytile', [(177, 871, 231, 934)])],
    'wicker': [('prop-fences-haystack', [(82, 300, 276, 452)])],
}
SPEC = {   # tile px, block px, overlap px, output px, mean, own hue
    'slate': (250, 50, 14, 1024, 'slate', 0.35), 'tile': (240, 48, 14, 1024, 'tile', 0), 'thatch': (200, 50, 16, 768, 'thatch', 0.4),
    'stone': (200, 40, 12, 1024, 'stone', 0.25), 'plaster': (156, 34, 10, 512, 'plaster', 0.2),
    'planks': (160, 32, 10, 768, 'planks', 0.3), 'timber': (96, 8, 2, 512, 'timber', 0.4), 'board': (112, 28, 8, 512, 'board', 0.3),
    'canvas': (88, 16, 5, 512, 'canvas', 0), 'leaded': (0, 0, 0, 256, 'leaded', 0),
    'foliage': (192, 48, 16, 768, 'foliage', 0.4), 'wicker': (120, 40, 12, 512, 'wicker', 0),
}
MEAN = {'slate': [0.345, 0.385, 0.42], 'tile': [0.461, 0.461, 0.456], 'thatch': [0.692, 0.552, 0.321], 'stone': [0.565, 0.539, 0.503], 'plaster': [0.925, 0.879, 0.794],
        'timber': [0.52, 0.385, 0.28], 'planks': [0.607, 0.508, 0.399], 'board': [0.536, 0.427, 0.319], 'foliage': [0.41, 0.42, 0.24], 'wicker': [0.8, 0.8, 0.8], 'canvas': [0.93, 0.93, 0.93], 'leaded': [0.82, 0.82, 0.82]}


def quilt(src, n, b, ov, rng):
    """A ring-wrapped n x n image from blocks of the patches in src."""
    step = b - ov
    cells = max(2, round(n / step)); n = cells * step
    out = np.zeros((n, n, 3), np.float32); done = np.zeros((n, n), bool)
    pool = []
    for a in src:
        h, w = a.shape[:2]
        bh, bw = min(b, h), min(b, w)
        for y in range(0, h - bh + 1, 1):
            for x in range(0, w - bw + 1, 1):
                pool.append((a, y, x, bh, bw))
    full = [p for p in pool if p[3] == b and p[4] == b]
    assert full, 'patches smaller than the block'
    for cy in range(cells):
        for cx in range(cells):
            ys = (cy * step + np.arange(b)) % n; xs = (cx * step + np.arange(b)) % n
            old = out[np.ix_(ys, xs)]; have = done[np.ix_(ys, xs)]
            picks = [full[i] for i in rng.integers(0, len(full), 1400)]
            if have.any():
                cost = np.array([(((p[0][p[1]:p[1] + b, p[2]:p[2] + b] - old) ** 2).sum(2) * have).sum() for p in picks])
                good = np.flatnonzero(cost <= cost.min() * 1.08); p = picks[rng.choice(good)]
            else:
                p = picks[0]
            new = p[0][p[1]:p[1] + b, p[2]:p[2] + b]; err = ((new - old) ** 2).sum(2)
            keep = np.ones((b, b), bool)
            mid = b // 2
            if have[mid, 0]: keep &= side(err, ov, 'l')
            if have[mid, -1]: keep &= side(err, ov, 'r')
            if have[0, mid]: keep &= side(err, ov, 't')
            if have[-1, mid]: keep &= side(err, ov, 'b')
            keep |= ~have
            soft = np.asarray(Image.fromarray((keep * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)), np.float32)[..., None] / 255
            soft = np.where(have[..., None], soft, 1)
            out[np.ix_(ys, xs)] = old * (1 - soft) + new * soft; done[np.ix_(ys, xs)] = True
    return out


def side(err, ov, which):
    """True where the new block shows: beyond the cheapest path through the strip it shares with a neighbour."""
    e = {'l': err, 'r': err[:, ::-1], 't': err.T, 'b': err[::-1].T}[which][:, :ov]
    c = e.copy()
    for i in range(1, len(c)):
        for j in range(ov):
            c[i, j] += c[i - 1, max(0, j - 1):j + 2].min()
    m = np.ones_like(err if which in 'lr' else err.T, bool); j = int(c[-1].argmin())
    for i in range(len(c) - 1, -1, -1):
        m[i, :j] = False
        if i:
            lo = max(0, j - 1); j = lo + int(c[i - 1, lo:j + 2].argmin())
    return {'l': m, 'r': m[:, ::-1], 't': m.T, 'b': m.T[::-1]}[which]


def wrap_blur(a, r):
    k = np.exp(-np.arange(-3 * r, 3 * r + 1) ** 2 / (2 * r * r)); k /= k.sum(); n = a.shape[0]
    f = np.zeros(n); f[np.arange(-3 * r, 3 * r + 1) % n] = 0
    for i, v in zip(np.arange(-3 * r, 3 * r + 1), k): f[i % n] += v
    F = np.fft.fft(f)
    a = np.fft.ifft(np.fft.fft(a, axis=0) * F[:, None, None], axis=0).real
    return np.fft.ifft(np.fft.fft(a, axis=1) * F[None, :, None], axis=1).real


def enlarge(a, size):
    """Bigger, still tiling, with the drawn lines kept crisp."""
    pad = 12; n = a.shape[0]; w = np.pad(a, ((pad, pad), (pad, pad), (0, 0)), 'wrap')
    im = Image.fromarray(np.clip(w * 255, 0, 255).astype(np.uint8)); k = size / n
    im = im.resize((round(w.shape[1] * k),) * 2, Image.LANCZOS).filter(ImageFilter.UnsharpMask(k * 0.7, 90, 0))
    o = round(pad * k); return im.crop((o, o, o + size, o + size))


def main():
    sheets, out = Path(sys.argv[1]), Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[3:] or CUT:
        n, b, ov, size, mean, hue = SPEC[name]; rng = np.random.default_rng(3)
        src = []
        for sheet, boxes in CUT[name]:
            im = np.asarray(Image.open(sheets / (sheet + V)).convert('RGB'), np.float32) / 255
            src += [im[y0:y1, x0:x1] for x0, y0, x1, y1 in boxes]
        if name == 'canvas':   # only its folds and brush marks: the colour is the cloth's own
            src = [np.repeat(s.mean(2, keepdims=True), 3, 2) for s in src]
        if name == 'leaded':   # one whole window, not a tile; more contrast, so the leads still read from across the square
            e = Image.fromarray((np.clip((src[0] - 0.44) * 2.6 + 0.5, 0.12, 1) * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)
            e.save(out / f'{name}.webp', quality=88, method=6); print(name); continue
        ref = src[0].mean((0, 1)); src = [s * (ref / s.mean((0, 1))) for s in src]   # one light for all the patches
        a = quilt(src, n, b, ov, rng)
        a = a / (wrap_blur(a, max(6, a.shape[0] // 8)) / a.mean((0, 1))) ** 0.8             # no large stains that would show the repeat
        m = np.array(MEAN[mean]); own = a.mean((0, 1)); own = own / own.mean() * m.mean()
        a = a / a.mean((0, 1)) * (m * (1 - hue) + own * hue)
        if name == 'slate': a = np.clip(m + (a - m) * 1.35, 0, 1)   # single slates stand out a little more
        enlarge(a, size).save(out / f'{name}.webp', quality=86, method=6)
        print(name, a.shape[0], 'sheet px')


main()
