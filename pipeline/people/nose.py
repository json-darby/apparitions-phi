"""A nose built from its parts, the way a nose is made: a round tip, two wings that are bodies of their own with a crease above them, the strip between the nostrils hanging a little lower
than the wings, nostrils that lie at a slant, and a bridge of this person's own height and width. Stretching a narrower nose sideways gives a cone with the right width and the wrong shape.

What Black women's noses measure (Porter & Olson 2003, 107 women): width to height .80 (.57 to 1.02), how far the tip stands out to width .43 (.32 to .61), angle under the nose 86 degrees,
strip to lobule 1.5 to 1, width to the space between the eyes 5 to 4. The wing runs from least to very prominent, the tip from defined to round. Everybody has a place of their own in that.
tip: radius of the ball in mm · up: mm it is turned up · out: mm it stands further out · wing: (thick, deep, high) radii of a wing in mm · crease: mm the skin sinks above the wing ·
bridge: (mm forward at the root, mm forward half way) · slim: how much the walls between bridge and wing draw in · strip: mm the strip hangs under the rims · drop: mm the tip comes down, which closes the angle under the nose"""
import os, sys
import numpy as np
import skin
from skin import ss
S = np.nan_to_num(np.load(skin.WORK + "/std.npz")["co"]).astype("f8"); T = np.load(skin.WORK + "/std.npz")["T"]; T = T[(T < 13380).all(1)]
NOSES = dict(
    amara=dict(tip=8.0, up=.6, drop=3.6, out=.6, wing=(7.0, 9.4, 7.6), crease=1.0, bridge=(.4, .2), slim=1.2, strip=.8),    # long and even, the tip clearly drawn
    zola=dict(tip=9.0, up=.5, drop=3.4, out=.0, wing=(8.2, 10.2, 8.6), crease=1.3, bridge=(-1.0, -.8), slim=1.4, strip=.5),   # broad and soft, full wings, a low bridge
    nina=dict(tip=7.4, up=1.2, drop=2.6, out=.8, wing=(6.4, 8.8, 7.0), crease=.9, bridge=(.6, -.5), slim=1.2, strip=1.0),   # small and turned up, a fine bridge
    ama=dict(tip=8.8, up=1.2, drop=3.0, out=-.4, wing=(7.6, 9.4, 8.0), crease=1.1, bridge=(-1.2, -1.4), slim=1.1, strip=.4),  # short and round, a scooped bridge
    kofi=dict(tip=9.8, up=.4, drop=3.2, out=.2, wing=(8.6, 10.8, 9.0), crease=1.5, bridge=(.2, -.2), slim=1.3, strip=.6),   # broad, strong wings
    malik=dict(tip=8.6, up=.6, drop=3.6, out=.8, wing=(7.4, 10.0, 8.0), crease=1.3, bridge=(.8, .6), slim=1.3, strip=1.0),  # longer, a straight high bridge
    dre=dict(tip=9.4, up=1.0, drop=3.0, out=.0, wing=(8.0, 10.2, 8.6), crease=1.4, bridge=(-.4, -.8), slim=1.3, strip=.6))  # round, a softer bridge


def normals(c):
    n = np.zeros_like(c); f = np.cross(c[T[:, 1]] - c[T[:, 0]], c[T[:, 2]] - c[T[:, 0]])
    for k in range(3): np.add.at(n, T[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]


_near = None
def around():
    """the points a nose is made of, who their neighbours are, and which of them line the inside of a nostril"""
    global _near
    if _near is None:
        used = np.zeros(len(S), bool); used[T] = True; o = np.flatnonzero(used & (np.abs(S[:, 0]) < .040) & (S[:, 1] < -.055) & (S[:, 2] > 1.336) & (S[:, 2] < 1.425)); at = -np.ones(len(S), int); at[o] = np.arange(len(o)); e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); e = at[e]; e = e[(e >= 0).all(1)]; e = np.unique(np.r_[e, e[:, ::-1]], axis=0); _near = o, e
    return _near


def soften(d, e, n, k, hold=None):
    deg = np.maximum(np.bincount(e[:, 0], minlength=n), 1)
    for _ in range(k):
        m = np.stack([np.bincount(e[:, 0], d[e[:, 1], j], n) for j in range(3)], 1) / deg[:, None]; d = d + (m - d) * (.5 if hold is None else .5 * (1 - hold)[:, None])
    return d


def creases(c):
    """how deep every point of the nose lies in a fold (0 to 1), worked out from the finished shape: light does not get into the crease of a wing or under a tip, on anybody"""
    c = c[:len(S)]; o, e = around(); p = c[o] * 1e3; n = normals(c)[o]; mid = (np.abs(S[o][:, 0]) < .0015) & (S[o][:, 2] < 1.40); t = np.argmin(np.where(mid, p[:, 1], 1e9)); n = -n if n[t, 1] > 0 else n; h = np.zeros(len(o))
    for k, a in ((6, .45), (18, 1.1)): h = np.maximum(h, ((soften(p.copy(), e, len(o), k) - p) * n).sum(1) / a)
    h = soften(np.repeat(np.clip(h, 0, 1.2)[:, None], 3, 1), e, len(o), 2)[:, 0]; at = S[o]; h = h * ss(.036, .028, np.abs(at[:, 0])) * ss(1.376, 1.363, at[:, 2]) * ss(1.3385, 1.3425, at[:, 2]); full = np.zeros(len(S)); full[o] = np.clip(h, 0, 1); return full


def build(c, plan, width):
    """c: a finished head in metres (standing at its own height) · width: how wide the wings have to end up, in metres. Returns how far every point moves"""
    c = c[:len(S)]; o, e = around(); M = 1e3; p0 = c[o] * M; s = S[o] * M; mid = (np.abs(s[:, 0]) < 1.5) & (s[:, 2] < 1410); t0 = p0[mid][np.argmin(p0[mid][:, 1])]; tip = np.array([0, t0[1], t0[2]]); n0 = normals(c)[o]; p = p0 - tip  # everything from here in millimetres from the point of the nose: x out, y back, z up
    if n0[mid & (np.abs(p[:, 2]) < 3)][:, 1].mean() > 0: n0 = -n0
    under = (np.abs(s[:, 0]) < 1.5) & (p[:, 2] < 0) & (p[:, 2] > -16); q = p[under]; sub = q[np.argmax(q[:, 1] - .25 * np.abs(q[:, 2] + 9))]; half = width * M / 2; ax = np.abs(p[:, 0]); sg = np.sign(p[:, 0]); base = float(sub[2]); fade = ss(30, 21, ax) * ss(base - 5, base - 1, p[:, 2]) * ss(46, 36, p[:, 2]) * ss(23, 15, p[:, 1] - .45 * np.maximum(p[:, 2] - 6, 0))
    hole = np.array([.50 * half, 8.5, base + 2.]); v = np.stack([ax, p[:, 1], p[:, 2]], 1) - hole; nn = n0 * np.stack([sg, np.ones_like(sg), np.ones_like(sg)], 1); inside = (np.linalg.norm(v / np.array([.42 * half, 7.5, 9.]), axis=1) < 1) & ((v[:, :2] * nn[:, :2]).sum(1) < -.2) | ((np.linalg.norm(v[:, :2] / np.array([.34 * half, 6.]), axis=1) < 1) & (v[:, 2] > 2.0) & (nn[:, 2] < .2) & (v[:, 1] > -4) & (v[:, 2] < 9))
    p1 = p.copy(); p1[:, 2] -= plan["drop"] * ss(sub[1] * 1.05, sub[1] * .12, p[:, 1]) * ss(27, 5, p[:, 2]) * ss(base - 4.5, base - .5, p[:, 2]) * ss(half * 1.0, half * .46, ax)  # the tip comes down round the root of the strip, nostrils and all
    g = p1.copy(); g[:, 0] = ax; R = plan["tip"]; W = np.array(plan["wing"], "f8")
    # 1 the bridge, and the walls beside it: a cone is drawn in until bridge, tip and wings can stand on their own
    z = p[:, 2]; ridge = np.exp(-(ax / 7.) ** 2); g[:, 1] -= fade * ridge * (plan["bridge"][0] * np.exp(-((z - 32) / 8.) ** 2) + plan["bridge"][1] * np.exp(-((z - 17) / 8.) ** 2)); wall = fade * ss(3.5, 8, ax) * ss(half + 5, half - 1, ax) * np.exp(-((z - base - 19) / 5.) ** 2) * (p[:, 1] < 18); g -= nn * (plan["slim"] * wall)[:, None]
    # 2 the bodies: each point that lies inside one is carried out to its skin
    ball = np.array([0, .80 * R - plan["out"], base + .90 * R + plan["up"]]); BR = np.array([1.24, .80, .95])  # its underside comes down almost level with the wings: that is what makes the angle under the nose a right one
    wing = np.array([half - W[0] + .25, 10.6 - .3 * plan["out"], base + W[2] - 1.0])
    a = np.deg2rad(16); rot = np.array([[np.cos(a), np.sin(a), 0], [-np.sin(a), np.cos(a), 0], [0, 0, 1]])  # a wing runs back and outwards
    def body(q):
        b = np.linalg.norm((q - ball) / BR, axis=1) - R; k = (q - wing) @ rot.T; r = np.linalg.norm(k / W, axis=1); w_ = (r - 1) * np.minimum(np.linalg.norm(k, axis=1) / np.maximum(r, 1e-6), W.max()); return b, w_
    out = ~inside
    for _ in range(14):
        b, w_ = body(g); h = 1.5; m = np.minimum(b, w_); u = np.clip(.5 + .5 * (w_ - b) / h, 0, 1); m = w_ * (1 - u) + b * u - h * u * (1 - u) * .6; grow = np.clip(-m, 0, None) * fade * out; eps = .05; G = np.stack([(np.minimum(*body(g + eps * np.eye(3)[j])) - np.minimum(*body(g - eps * np.eye(3)[j]))) / (2 * eps) for j in range(3)], 1); G /= np.maximum(np.linalg.norm(G, axis=1), 1e-6)[:, None]; g += G * (grow * .6)[:, None]
    # 3 the crease that sets the wing off from the cheek, the wall and the tip
    k = (g - wing) @ rot.T / W; r = np.linalg.norm(k, axis=1); ring = np.exp(-((r - 1.20) / .27) ** 2) * ss(-.15, .45, k[:, 2] + .55 * np.maximum(k[:, 1], 0)) * ss(-1.25, -.55, k[:, 1]); g -= nn * (1.55 * plan["crease"] * ring * fade * out)[:, None]
    # 4 the strip between the nostrils comes down, the rims of the wings arch up, so the opening is seen as a slant and not as a slot
    col = np.exp(-(ax / 3.6) ** 2) * ss(2, -3, g[:, 2]) * ss(-1.5, 3, g[:, 1]) * ss(base - 2.5, base + 1.0, g[:, 2] + .001) ; g[:, 2] -= fade * col * plan["strip"]; rim = np.exp(-((ax - .60 * half) / (.24 * half)) ** 2) * ss(base + 4.5, base + .5, g[:, 2]) * ss(1, 5, g[:, 1]) * ss(15, 10, g[:, 1]); g[:, 2] += fade * rim * 1.3
    d = g - np.stack([ax, p[:, 1], p[:, 2]], 1); d[:, 0] *= sg; d[np.abs(s[:, 0]) < .05, 0] = 0
    # 5 the lining of a nostril goes where its wall goes, then one light pass of the hand over everything
    k = np.where(inside)[0]; j = np.where(out)[0]; w = np.exp(-((p[k][:, None] - p[j][None]) ** 2).sum(-1) / (2 * 2.2 ** 2)) + 1e-12; d[k] = (w @ d[j]) / w.sum(1)[:, None]; edge = 1 - ss(0, .06, fade); d = soften(d, e, len(o), 14, .12 * out); d *= (1 - edge)[:, None]
    full = np.zeros_like(c); full[o] = d / M; return full
