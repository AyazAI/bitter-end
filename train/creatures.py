"""The five creatures, drawn with plain maths. The networks learn to paint these."""
import torch

NAMES = ["pip", "soot", "volt", "boo", "gulp"]


def rgb(h):
    return torch.tensor([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


BG = {"pip": "F7C843", "soot": "F7A1B5", "volt": "C5B4F5", "boo": "4A63D9", "gulp": "FF8F5E"}


def paint(name, x, y, gx, gy, blink, fear, edge=0.02):
    """Colour of the point (x, y) for a pose. x, y in [-1, 1], y up. All inputs are 1-D tensors."""
    col = rgb(BG[name]).expand(len(x), 3).clone()

    def cover(d, c):
        nonlocal col
        a = torch.sigmoid(-d / edge * 3)[:, None]
        c = c if isinstance(c, torch.Tensor) else rgb(c)
        col = col * (1 - a) + c * a

    def ell(cx, cy, rx, ry):
        k = torch.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + 1e-9)
        return (k - 1) * torch.minimum(torch.as_tensor(rx), torch.as_tensor(ry))

    def box(cx, cy, w, h, r):
        qx, qy = (x - cx).abs() - w + r, (y - cy).abs() - h + r
        return torch.sqrt(qx.clamp(min=0) ** 2 + qy.clamp(min=0) ** 2 + 1e-9) + torch.maximum(qx, qy).clamp(max=0) - r

    def seg(ax, ay, bx, by, r):
        px, py, vx, vy = x - ax, y - ay, bx - ax, by - ay
        t = ((px * vx + py * vy) / (vx * vx + vy * vy + 1e-9)).clamp(0, 1)
        return torch.sqrt((px - t * vx) ** 2 + (py - t * vy) ** 2 + 1e-9) - r

    def tri(s, ax, ay, bx, by, cx, cy, r):
        X, d = x * s, None
        for (px, py), (qx, qy) in (((ax, ay), (cx, cy)), ((cx, cy), (bx, by)), ((bx, by), (ax, ay))):
            ex, ey = qx - px, qy - py
            e = ((y - py) * ex - (X - px) * ey) / torch.sqrt(torch.as_tensor(ex * ex + ey * ey))
            d = e if d is None else torch.maximum(d, e)
        return d - r

    def mix(a, b, t):
        return rgb(a) * (1 - t[:, None]) + rgb(b) * t[:, None]

    def eyes(ex, ey, r, white, pupil, pr, lid=None):
        lid = lid or pupil
        for s in (-1, 1):
            R = r * (1 + 0.28 * fear)
            d = ell(s * ex, ey, R, R * (1 - 0.93 * blink) + 0.004) + .1 * ((blink - .6) / .4).clamp(0, 1)
            cover(seg(s * ex - r * .7, ey, s * ex + r * .7, ey, .028) + .1 * (1 - blink), lid)
            cover(d, white)
            p = ell(s * ex + gx * r * .5, ey + gy * r * .5, pr * (1 - .5 * fear), pr * (1 - .5 * fear))
            cover(torch.maximum(p, d), pupil)

    def brows(ex, ey, c, w=.13):
        for s in (-1, 1):
            up = .16 * fear - .03
            cover(seg(s * (ex - w), ey + up + .05 * fear, s * (ex + w), ey + up * .3 - .06 * fear, .032), c)

    def mouth(cx, cy, w, c, inside):
        k = (1 - 1.7 * fear) * .9
        yy = cy + k * ((x - cx) ** 2 / w - w * .4)
        d = torch.maximum((y - yy).abs() - .034, (x - cx).abs() - w)
        cover(d, c)
        o = ((fear - .45) / .55).clamp(0, 1)
        cover(ell(cx, cy - .05, .02 + w * .62 * o, .004 + .15 * o), inside)

    def sweat(cx, cy):
        s = ((fear - .25) / .75).clamp(0, 1)
        cy = cy - .12 * s
        cover(torch.minimum(ell(cx, cy, .004 + .075 * s, .004 + .085 * s),
                            seg(cx, cy, cx, cy + .15 * s, .004 + .03 * s) + (1 - s) * .05) + .06 * (s < .01), "8FE3FF")

    q = 1 - .07 * fear
    if name == "pip":
        cover(ell(0, -.1, .68 * q, .66), mix("F0502E", "F58B6B", fear))
        cover(seg(0, .5, .1, .78, .05), "3B7A3A")
        cover(ell(.25, .76, .17, .09), "4FA34B")
        for s in (-1, 1):
            cover(ell(s * .46, -.2, .1, .07), "FF8E7A")
        eyes(.24, .08, .18, "FFFFFF", "2A1220", .1)
        brows(.24, .3, "2A1220")
        mouth(0, -.3, .2, "2A1220", "2A1220")
        sweat(.6, .42)
    elif name == "soot":
        body = mix("2B2438", "5B5270", fear)
        for s in (-1, 1):
            tip = .8 - .22 * fear
            tx = .56 + .14 * fear
            cover(tri(s, .12, .4, .68, .1, tx, tip, .05), body)
            cover(tri(s, .32, .42, .56, .3, tx - .02, tip - .16, .02), "F7A1B5")
        cover(ell(0, -.1, .74 * q, .62), body)
        eyes(.3, .06, .2, "F5E663", "17121F", .11, "F5E663")
        cover(ell(0, -.16, .07, .045), "F7A1B5")
        for s in (-1, 1):
            for j in (0, 1):
                cover(seg(s * .5, -.2 - .1 * j, s * .9, -.13 - .19 * j, .014), "FFE9EF")
        mouth(0, -.34, .17, "FFE9EF", "D8486B")
        sweat(.72, .42)
    elif name == "volt":
        cover(seg(0, .5, 0, .76, .035), "3A3357")
        cover(ell(0, .82, .09, .09), mix("FF5A4F", "FFE14F", fear))
        for s in (-1, 1):
            cover(box(s * .74, -.05, .09, .17, .05), "3A3357")
        cover(box(0, -.07, .7 * q, .6, .2), mix("22B8A5", "7FD6CB", fear))
        cover(box(0, .08, .56, .3, .14), "24304A")
        eyes(.27, .08, .17, "F4FFE8", "24304A", .09, "F4FFE8")
        mouth(0, -.42, .24, "17313B", "17313B")
        sweat(.84, .5)
    elif name == "boo":
        top = ell(0, .08, .6 * q, .7)
        skirt = torch.maximum((x.abs() - .6 * q), (-.72 + .09 * torch.cos(x * 15.7)) - y)
        skirt = torch.maximum(skirt, y - .1)
        cover(torch.minimum(torch.maximum(top, -y), skirt), mix("FFFFFF", "C9D6FF", fear))
        for s in (-1, 1):
            cover(ell(s * .4, -.06, .09, .055), "FFB3C7")
        eyes(.23, .18, .17, "2B2F6B", "FFFFFF", .075, "2B2F6B")
        brows(.23, .42, "2B2F6B")
        mouth(0, -.16, .15, "2B2F6B", "2B2F6B")
        sweat(.66, .5)
    elif name == "gulp":
        body = mix("4DB04A", "A5D392", fear)
        for s in (-1, 1):
            cover(ell(s * .38, .36, .29, .29), body)
        cover(ell(0, -.16, .8 * q, .56), body)
        cover(ell(0, -.44, .5, .24), mix("D9EFA0", "ECF6CE", fear))
        eyes(.38, .4, .2, "FFFFFF", "1E2B1A", .11)
        for s in (-1, 1):
            cover(ell(s * .07, -.02, .02, .025), "2C6B2E")
        mouth(0, -.22, .4, "1E4420", "7A1F35")
        sweat(.78, .3)
    return col
