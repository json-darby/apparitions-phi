"""Make the vehicles fit real adults: taller tuk-tuk, lower floor in the baht bus, a side-stand that folds away when ridden,
and scooter wheels that are their own round pieces, so they can turn.
Always works from the untouched copy in work/before-seats, so running it twice is safe."""
import json, struct, numpy as np
A, B = "../work/before-seats/models.bin", "../../app/public/packs/ride/models.bin"
b = bytearray(open(A, "rb").read()); n = struct.unpack("<I", b[:4])[0]; h = json.loads(b[4:4 + n]); body = bytearray(b[4 + n:])

AX, FZ, RZ = .272, .655, -.615


def wheels(lod, only=None):
    """both wheels as (rows, faces). The spare number beside each position says what it does: 1 front, 2 back; +2 spokes, +4 the blur they become at speed"""
    seg, tube = ((40, 12), (22, 8), (12, 6))[lod]; V, F = [], []
    def quad(ps, ns, c, gloss, mark): i = len(V); V.extend((*p, *n, *c, gloss, mark) for p, n in zip(ps, ns)); F.extend([(i, i + 1, i + 2), (i, i + 2, i + 3)])
    def ring(prof, nor, c, gloss, mark, z0, shade=lambda i, j: 1.):
        a = np.linspace(0, 2 * np.pi, seg + 1); at = lambda p, q: (p[1], AX + p[0] * np.cos(q), z0 + p[0] * np.sin(q)); up = lambda n, q: (n[1], n[0] * np.cos(q), n[0] * np.sin(q))
        for j in range(len(prof) - 1):
            for i in range(seg): p, q, u, w = prof[j], prof[j + 1], nor[j][0], nor[j][1]; quad([at(p, a[i]), at(q, a[i]), at(q, a[i + 1]), at(p, a[i + 1])], [up(u, a[i]), up(w, a[i]), up(w, a[i + 1]), up(u, a[i + 1])], np.array(c) * shade(i, j), gloss, mark)
    def flat(prof): return [((lambda d: (d, d))((-(b[1] - a[1]), b[0] - a[0]) / np.hypot(b[0] - a[0], b[1] - a[1]))) for a, b in zip(prof, prof[1:])]
    for w, (z0, R, T) in enumerate(((FZ, .226, .043), (RZ, .224, .050)), 1):
        if only and w != only: continue
        q = np.linspace(-np.pi, np.pi, tube + 1); prof = [(R + T * np.cos(k), T * np.sin(k)) for k in q]; n = [((np.cos(a), np.sin(a)), (np.cos(b), np.sin(b))) for a, b in zip(q, q[1:])]
        mid = lambda j: abs((q[j] + q[j + 1]) / 2)
        ring(prof, n, (.036, .036, .040), 0, w, z0, lambda i, j: (.55 if (i + (j % 2)) % 4 == 0 else 1.) if mid(j) < .75 else (2.3 if i % (seg // 2) < max(1, seg // 9) and 1.0 < mid(j) < 1.9 else 1.))  # tread blocks, and the maker's raised letters on the wall
        rim = [(.176, -.034), (.202, -.034), (.202, .034), (.176, .034), (.176, -.034)]; ring(rim, flat(rim), (.085, .086, .092), .55, w, z0)
        hub = [(.0, -.056), (.046, -.056), (.046, .056), (.0, .056)]; ring(hub, flat(hub), (.078, .079, .085), .55, w, z0)
        for s in range(5):
            b = s * 2 * np.pi / 5 + .3; e, o = np.array([0, np.cos(b), np.sin(b)]), np.array([0, -np.sin(b), np.cos(b)]); X = np.array([1., 0, 0]); O = np.array([0, AX, z0]); P = lambda k, sd, x: tuple(O + e * k + o * sd * (.010 + .055 * (.2 - k)) + X * x)
            for sd in (-1, 1): quad([P(.040, sd, -.015), P(.180, sd, -.015), P(.180, sd, .015), P(.040, sd, .015)], [tuple(o * sd)] * 4, (.070, .071, .077), .55, w + 2)
            for x in (-.015, .015): quad([P(.040, -1, x), P(.180, -1, x), P(.180, 1, x), P(.040, 1, x)], [tuple(X * np.sign(x))] * 4, (.088, .089, .096), .55, w + 2)
        if lod < 2: ring([(.046, 0.), (.178, 0.)], [((0, 1), (0, 1))], (.040, .041, .044), .3, w + 4, z0)
        if w == 1:
            disc = [(.066, -.056), (.104, -.056), (.104, -.048), (.066, -.048), (.066, -.056)]; ring(disc, flat(disc), (.15, .15, .155), .6, w, z0, lambda i, j: .45 if j in (0, 2) and i % 4 == 0 else 1.)
    V = np.array(V, "f8"); F = np.array(F); f = np.cross(V[F[:, 1], :3] - V[F[:, 0], :3], V[F[:, 2], :3] - V[F[:, 0], :3]); F = F[np.linalg.norm(f, axis=1) > 1e-12]
    out = np.zeros((len(V), 20), np.uint8); out[:, :8] = np.c_[np.round(V[:, :3] / 6 * 32767), V[:, 10]].astype(np.int16).view(np.uint8).reshape(-1, 8); out[:, 8:11] = np.round(V[:, 3:6] * 127).astype(np.int8).view(np.uint8); out[:, 12:15] = np.round(np.clip(V[:, 6:9], 0, 1) * 255); out[:, 18] = np.round(V[:, 9] * 255); return out, F


blocks = []
for m in h["meshes"]:
    if m["name"] not in ("tuktuk", "songthaew", "scooter"): blocks.append((bytes(body[m["v"]:m["v"] + m["verts"] * 20]), bytes(body[m["i"]:m["i"] + m["count"] * 2]))); continue
    raw = np.frombuffer(body, np.int16, count=m["verts"] * 10, offset=m["v"]).reshape(-1, 10); P = raw[:, :3] / 32767 * 6; Q = P.copy()
    I = np.frombuffer(body, np.uint16, count=m["count"], offset=m["i"]).reshape(-1, 3); x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    if m["name"] == "tuktuk":
        wheel = ((x > .54) & (y < .49) & (z > -1.25) & (z < -.74))  # wheels stay round
        Q[:, 1] = np.where(wheel, y, np.interp(y, [0, .38, .62, .80, .96, 1.12, 1.38, 1.62, 1.81], [0, .34, .44, .76, .84, 1.02, 1.32, 1.80, 1.97]))
    elif m["name"] == "songthaew": Q[:, 1] = np.where((z < .12) & (y > .84) & (y < .97) & (x < .82), y - .13, y)
    new = raw.copy(); new[:, :3] = np.round(Q / 6 * 32767); vb, ib = new.tobytes(), I.tobytes()
    if m["name"] == "tuktuk":  # one wheel at the front, a real one
        W, Fw = wheels(m["lod"], 1); q = W[:, :6].copy().view(np.int16).astype("f8") / 32767 * 6; q[:, 0] *= 1.05; q[:, 1:] = (q[:, 1:] - (AX, FZ)) * .24 / .269 + (.24, 1.2); W[:, :6] = np.round(q / 6 * 32767).astype(np.int16).view(np.uint8).reshape(-1, 6); vb += W.tobytes(); ib = np.concatenate([I, Fw + len(raw)]).astype(np.uint16).tobytes(); m["verts"] += len(W); m["count"] += int(Fw.size)
    if m["name"] == "scooter":
        c, top = P[I].mean(1), P[I][:, :, 1].max(1); stand = (top < .24) & (c[:, 2] > -.10) & (c[:, 2] < .08) & (np.abs(c[:, 0]) > .05) & (np.abs(P[I][:, :, 0]).max(1) > .08) & (c[:, 1] < .215); m["stand"] = int(stand.sum() * 3); W, Fw = wheels(m["lod"]); order = np.concatenate([I[~stand], Fw + len(raw), I[stand]]); vb += W.tobytes(); ib = order.astype(np.uint16).tobytes(); m["verts"] += len(W); m["count"] = int(order.size); assert m["verts"] < 65536
    print(m["name"], m["lod"], Q.min(0).round(2), Q.max(0).round(2), m.get("stand"), m["verts"], m["count"] // 3); blocks.append((vb, ib))
body = bytearray()
for m, (vb, ib) in zip(h["meshes"], blocks):
    for k, b in (("v", vb), ("i", ib)): m[k] = len(body); body += b + bytes(-len(b) % 4)
j = json.dumps(h, separators=(",", ":")).encode(); j += b" " * (-(4 + len(j)) % 4); open(B, "wb").write(struct.pack("<I", len(j)) + j + bytes(body))
