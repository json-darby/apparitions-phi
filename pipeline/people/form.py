"""The character engine, part 1c: what makes a face and neck read as a woman's or a man's before anything else is seen. One form for
each, worn by everybody the engine makes, over whatever face they have. Every number is a share, so nobody turns into a template.
Written from the measured differences between adult women and men: neck against face, jaw and chin, brow ridge, nose, eyes, lips."""
import os
import numpy as np
W = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "work", "people"); _s = {}
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
g = lambda v, m, s: np.exp(-((v - m) / s) ** 2)


def neck(co, woman, k=1.):
    """a woman's neck is slim and seems longer, a man's is a column. The only part of this file a face solved on its own portrait still needs"""
    if not _s: _s["std"] = np.nan_to_num(np.load(f"{W}/std.npz")["co"]).astype("f8")
    S = _s["std"]; n = min(len(S), len(co)); x, y, z = S[:n].T; a = np.abs(x); c = co[:n].astype("f8").copy(); w = ss(1.205, 1.245, z) * ss(1.312, 1.288, z) * ss(.095, .072, a) * (1 - ss(-.066, -.092, y) * ss(1.276, 1.292, z)); q = -.20 * k if woman else .05 * k
    c[:, 0] += c[:, 0] * q * w; c[:, 1] += (c[:, 1] + .012) * q * .72 * w; co = np.array(co); co[:n] = c; return co


def give(co, woman, own=False, k=1.):
    """co: every point of the unscaled body. own: this face was measured from a portrait, so its features are only nudged"""
    if not _s: _s["std"] = np.nan_to_num(np.load(f"{W}/std.npz")["co"]).astype("f8")
    S = _s["std"]; n = min(len(S), len(co)); x, y, z = S[:n].T; a = np.abs(x); sg = np.sign(x); c = co[:n].astype("f8").copy(); f = (.85 if own else 1.) * k; face = ss(-.045, -.075, y) * ss(1.262, 1.285, z)
    # neck: a woman's is slim and seems longer, a man's is a column
    w = ss(1.205, 1.245, z) * ss(1.312, 1.288, z) * ss(.095, .072, a) * (1 - ss(-.066, -.092, y) * ss(1.276, 1.292, z)); q = -.20 * k if woman else .05 * k
    c[:, 0] += c[:, 0] * q * w; c[:, 1] += (c[:, 1] + .012) * q * .72 * w
    if woman:
        jaw = g(z, 1.318, .030) * ss(.022, .046, a) * ss(-.125, -.085, y) * ss(.035, .005, y); c[:, 0] -= sg * .0052 * k * jaw  # the corner of the jaw comes in
        side = ss(1.325, 1.350, z) * ss(1.440, 1.405, z) * ss(.048, .064, a) * ss(-.095, -.060, y) * ss(.03, .0, y); c[:, 0] -= sg * .0026 * k * side  # and the side of the face
        chin = g(z, 1.292, .014) * ss(.040, .010, a) * face; c[:, 2] += .0024 * k * chin; c[:, 0] -= sg * .0022 * k * g(z, 1.294, .013) * ss(.006, .018, a) * ss(.046, .030, a) * face  # chin: shorter, and it comes to a soft point
        c[:, 1] += .0024 * k * g(z, 1.4145, .010) * ss(.046, .030, a) * face  # no ridge over the eyes
        c[:, 1] -= .0016 * k * g(z, 1.436, .016) * ss(.045, .020, a) * face  # the forehead is round
        c[:, 1] -= .0014 * k * g(z, 1.364, .013) * g(a, .043, .013) * face; c[:, 0] += sg * .0006 * k * g(z, 1.366, .012) * g(a, .050, .010) * face  # the apple of the cheek
        nose = ss(1.340, 1.348, z) * ss(1.392, 1.372, z) * ss(.027, .017, a) * ss(-.112, -.124, y); c[:, 0] -= x * .25 * f * nose; tip = g(z, 1.3585, .0075) * ss(.013, .004, a) * ss(-.128, -.140, y); c[:, 2] += .0014 * f * tip; c[:, 1] += .0012 * f * nose * ss(.004, .014, a)  # finer nose, the tip a touch up
        m = ss(.031, .023, a) * ss(-.108, -.116, y); up = z >= 1.3338; c[:, 2] += np.where(up, .0011 * g(z, 1.3405, .0042), -.0013 * g(z, 1.3262, .0050)) * f * m * ss(.028, .012, a); c[:, 1] -= .0015 * f * m * (g(z, 1.3385, .0040) + 1.15 * g(z, 1.3285, .0050)) * ss(.026, .012, a)  # lips: fuller, and rounder from the side
        ear = ss(.066, .072, a) * ss(-.040, -.015, y) * ss(.06, .045, y) * ss(1.325, 1.340, z) * ss(1.435, 1.420, z); c[:, 0] -= sg * np.maximum(0, np.abs(c[:, 0]) - .069) * .42 * k * ear  # ears lie closer
    else:
        c[:, 0] -= x * .09 * k * ss(1.340, 1.348, z) * ss(1.392, 1.372, z) * ss(.027, .017, a) * ss(-.112, -.124, y)
        jaw = g(z, 1.312, .026) * ss(.024, .046, a) * ss(-.125, -.085, y) * ss(.035, .005, y); c[:, 0] += sg * .0026 * k * jaw
        c[:, 0] += sg * .0014 * k * g(z, 1.292, .013) * ss(.006, .018, a) * ss(.046, .030, a) * face; c[:, 1] -= .0014 * k * g(z, 1.290, .012) * ss(.030, .008, a) * face  # chin: square and forward
        c[:, 1] -= .0016 * k * g(z, 1.4155, .008) * ss(.046, .030, a) * face; c[:, 1] -= .0010 * f * g(z, 1.385, .014) * ss(.009, .003, a) * face  # brow ridge and a straight bridge
        ear = ss(.066, .072, a) * ss(-.040, -.015, y) * ss(.06, .045, y) * ss(1.325, 1.340, z) * ss(1.435, 1.420, z); c[:, 0] -= sg * np.maximum(0, np.abs(c[:, 0]) - .070) * .30 * k * ear
    co[:n] = c; return co
