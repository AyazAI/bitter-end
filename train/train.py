"""Train one network per creature, then store it the way small models are shipped:
8-bit weights, plus one 32-bit float per tensor that says how big the weights are.

    python train.py pip soot volt boo gulp
"""
import base64, json, os, sys, time
import torch
from creatures import paint

H, IN = 28, 6                      # hidden width; inputs are x, y, gaze x, gaze y, blink, fear
SHAPES = [(H, IN), (H,), (H, H), (H,), (H, H), (H,), (3, H), (3,)]
torch.set_num_threads(1)


def quant(p):
    """Fake 8-bit rounding with a straight-through gradient."""
    s = p.detach().abs().max() / 127
    return p + ((p / s).round() * s - p).detach()


def forward(P, u, q=False):
    P = [quant(p) for p in P] if q else P
    h = u
    for i in range(0, 6, 2):
        h = torch.sin(h @ P[i].T + P[i + 1])
    return h @ P[6].T + P[7]


def batch(name, n, poses=48):
    m = n // 4                     # a quarter anywhere, the rest where the face is
    x = torch.cat([torch.rand(m) * 2.1 - 1.05, torch.rand(n - m) * 1.9 - .95])
    y = torch.cat([torch.rand(m) * 2.1 - 1.05, torch.rand(n - m) * 1.5 - .7])
    c = torch.rand(n, 4)
    c[:, :2] = c[:, :2] * 2 - 1
    r = torch.rand(n, 2)
    c[:, 2] *= (r[:, 0] < .5)      # mostly eyes open
    c[r[:, 0] < .2, 2] = 1
    c[r[:, 1] < .3, 3] = 0         # often calm
    c[r[:, 1] > .85, 3] = 1
    return torch.cat([x[:, None], y[:, None], c], 1), paint(name, x, y, *c.T)


def train(name, steps):
    torch.manual_seed(5)
    P = []
    for i, s in enumerate(SHAPES):
        if len(s) == 1:
            p = torch.rand(s) * 6.28 - 3.14 if i < 6 else torch.full(s, .5)
        elif i == 0:
            p = torch.randn(s) * torch.tensor([5., 5., .5, .5, .5, .5])
        else:
            p = (torch.rand(s) * 2 - 1) * (6 / H) ** .5 * (1.6 if i < 6 else .3)
        P.append(p.requires_grad_())
    opt = torch.optim.Adam(P, 4e-3)
    sch = torch.optim.lr_scheduler.OneCycleLR(opt, 6e-3, steps, pct_start=.05, final_div_factor=100)
    t0 = time.time()
    for k in range(steps):
        u, t = batch(name, 6144)
        loss = (forward(P, u, k > steps * .6) - t).square().mean()
        opt.zero_grad(); loss.backward(); opt.step(); sch.step()
        if k % 2000 == 0 or k == steps - 1:
            print(name, k, f"{loss.item():.5f}", f"{time.time() - t0:.0f}s", flush=True)
    raw = b""
    for p in P:                    # each tensor: 4-byte float scale, then one signed byte per weight
        s = (p.detach().abs().max() / 127)
        raw += s.numpy().astype("<f4").tobytes() + (p.detach() / s).round().to(torch.int8).numpy().tobytes()
    os.makedirs("out", exist_ok=True)
    json.dump({"name": name, "h": H, "bytes": len(raw), "raw": base64.b64encode(raw).decode()}, open(f"out/{name}.json", "w"))


if __name__ == "__main__":
    for n in sys.argv[1:]:
        train(n, int(os.environ.get("STEPS", 12000)))
