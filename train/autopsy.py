"""Flip every single bit of a creature, one at a time, and measure how much of the face is lost.

    python autopsy.py pip soot volt boo gulp
"""
import base64, json, sys
import numpy as np
from train import SHAPES

np.seterr(all="ignore")
SIZES = [int(np.prod(s)) for s in SHAPES]


def grid(n, poses):
    a = (np.arange(n) + .5) / n * 2 - 1
    x, y = np.meshgrid(a, -a)
    return np.concatenate([np.column_stack([x.ravel(), y.ravel()] + [np.full(n * n, v) for v in p]) for p in poses])


def tensors(raw):
    out, o = [], 0
    for s, n in zip(SHAPES, SIZES):
        scale = float(raw[o:o + 4].view("<f4")[0])
        out.append(raw[o + 4:o + 4 + n].view("i1").reshape(s) * scale)
        o += 4 + n
    return out


def run(raw, u):
    """All arithmetic is in doubles, like JavaScript, so the page gets the same picture."""
    P, h = tensors(raw), u
    for i in range(0, 6, 2):
        h = np.sin(h @ P[i].T + P[i + 1])
    return np.rint(np.nan_to_num(np.clip(h @ P[6].T + P[7], 0, 1), nan=0) * 255) / 255


POSES = [(0, 0, 0, 0), (.8, .5, 0, 0), (-.8, -.5, 0, .5), (0, 0, 1, 1)]


def shape(img):
    """The picture with its overall tint removed, scaled to length 1. A blank picture has no shape."""
    d = img - img.mean(0)
    n = np.linalg.norm(d)
    return d / n if n > 1e-6 else d * 0


def autopsy(raw):
    """Per bit: how much of the face is lost, from 0 (all there) to 255 (gone, or a negative of itself)."""
    u = grid(24, POSES)
    base, out = shape(run(raw, u)), np.zeros(len(raw) * 8, "u1")
    for b in range(len(out)):      # bit 0 of a byte is its lowest bit
        r = raw.copy()
        r[b >> 3] ^= 1 << (b & 7)
        out[b] = round(255 * (1 - max(0, float((shape(run(r, u)) * base).sum()))))
    return out


if __name__ == "__main__":
    for n in sys.argv[1:]:
        j = json.load(open(f"out/{n}.json"))
        d = autopsy(np.frombuffer(base64.b64decode(j["raw"]), "u1"))
        j["damage"] = base64.b64encode(d.tobytes()).decode()
        json.dump(j, open(f"out/{n}.json", "w"))
        print(n, len(d), "bits;", {t: int((d > t * 2.55).sum()) for t in (1, 5, 10, 20, 30, 40, 50, 60, 70, 80, 90)}, flush=True)
