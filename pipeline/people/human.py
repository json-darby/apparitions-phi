"""A real person's measures for anybody, found by itself. Give a name from the cast (street.CROWD); it looks up people of that group, sex, height,
age and build in the ANSUR II survey (public, 6,068 adults) and solves the body maker's sliders until this body measures like them.
  python human.py want kaew               what somebody like this measures (no Blender)
  blender.sh human.py solve kaew [...]    solve, and keep it in work/people/human/<name>.json (used by recipes that ask for it: apply())
Groups are Asian, Black, White in the survey; Thai people take Asian proportions. A US survey of soldiers is not Thailand: for Thai people each limit is held loosely (SOFT)."""
import csv, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
WORK = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../work/people")); KEEP = WORK + "/human"; ON = [True]
GROUP = dict(thai="4", asian="4", african="2", black="2", european="1", white="1"); SOFT = {"4": 1.25, "2": 1., "1": 1.}
# our measure (anatomy.py): the survey's, how ours reads against it (joint to joint is shorter than bone to bone; arms hang loose, not flexed), how much it matters
MAP = dict(across=("bideltoidbreadth", .99, 2.), waist=("waistbreadth", 1., 1.2), waistd=("waistdepth", 1., 1.2), hips=("hipbreadth", 1.02, 1.5), chestd=("chestdepth", 1., .7), uparm=("acromionradialelength", .85, 2.), fore=("radialestylionlength", .99, 2.), hand=("handlength", .99, 2.), neck=("neckcircumference", 1., 1.2), bicep=("bicepscircumferenceflexed", .94, 1.), forearm=("forearmcircumferenceflexed", .97, 1.), wrist=("wristcircumference", .94, .8), thigh=("thighcircumference", .98, 1.), calf=("calfcircumference", 1., 1.), crotch=("crotchheight", .99, 1.))


def want(group, woman, cm, age=30, build=0.):
    """build: -1 slim, 0 ordinary, 1 heavy, in spreads of weight for height"""
    R = list(csv.DictReader(open(f"{WORK}/ansur/ANSUR_II_{'FEMALE' if woman else 'MALE'}_Public.csv", encoding="latin-1"))); g = GROUP[group]; H = lambda r: float(r["stature"]) / 10; bmi = lambda r: float(r["weightkg"]) / 10 / (H(r) / 100) ** 2
    A = [r for r in R if r["DODRace"] == g and abs(int(r["Age"]) - age) <= 12]; to = {}; X = np.array([[1, H(r) - cm, bmi(r)] for r in A]); mid, sd = np.mean(X[:, 2]), np.std(X[:, 2]); ordinary = min(mid, 23.5 if woman else 24.5); X[:, 2] -= ordinary + build * sd * .8; near = np.exp(-(X[:, 1] / 14) ** 2)[:, None] + .05
    for k, (s, m, w) in MAP.items(): y = np.array([float(r[s]) / 10 for r in A]); c, *_ = np.linalg.lstsq(X * near, y * near[:, 0], rcond=None); to[k] = (c[0] * m, max(np.std(y - X @ c), .01) * SOFT[g], w)  # not the average soldier: what the survey says of somebody this tall and this slight
    return to, len(A)


def row(n):
    import street; q = street.CROWD[n]; x = q[11]; w = x.get("weight", .36 if q[3] == street.F else .42); return q[4] if q[4] in GROUP else "thai", q[3] in (street.F, "trans_woman"), q[6], q[5], x.get("build", float(np.clip((w - (.36 if q[3] == street.F else .50)) / .16, -1.2, 1.4)))


# ------------------------------------------------ what may be moved: a name, where it goes, how far
PAIR = lambda path: (path + "-decr", path + "-incr"); BOTH = lambda p: [PAIR(p.replace("*", q)) for q in "lr"]
MOVE = dict(shoulders=("body", "shoulders", 1.4), hips=("body", "hips", 1.4), waist=("body", "waist", 1.), thighs=("body", "thighs", 1.), calves=("body", "calves", 1.), arm=("body", "arm_muscle", .8), weight=("build", "weight", .30),
            uplen=("fit", [PAIR("arms/measure-upperarm-length")], .9), lowlen=("fit", [PAIR("arms/measure-lowerarm-length")], .9), hand=("fit", BOTH("hands/*-hand-scale"), .7), neckw=("fit", [PAIR("neck/neck-scale-horiz"), PAIR("neck/neck-scale-depth")], .45), low=("fit", BOTH("arms/*-lowerarm-scale-depth") + BOTH("arms/*-lowerarm-scale-vert"), 1.), up=("fit", BOTH("arms/*-upperarm-scale-depth") + BOTH("arms/*-upperarm-scale-vert"), .8), deep=("fit", [PAIR("torso/torso-scale-depth")], .7), long=("fit", [PAIR("torso/torso-scale-vert")], .5))


def put(p, x):
    """moves a recipe by x: {name: amount}"""
    fit = dict(p["fit"])
    for k, v in x.items():
        kind, to, _m = MOVE[k]
        if kind == "body": p["body"][to] = float(np.clip(p["body"].get(to, 0) + v, -1, 1))
        elif kind == "build": p["build"][to] = float(np.clip(p["build"][to] + v, .05, .95))
        else:
            for less, more in to: s = fit.pop(more, 0) - fit.pop(less, 0) + v; fit[more if s > 0 else less] = min(abs(s), 1.)
    p["fit"] = [(k, float(v)) for k, v in fit.items() if v > .004]; return p


def apply(p, n):
    f = f"{KEEP}/{n}.json"
    if not os.path.exists(f): return p
    k = json.load(open(f)); p["build"]["proportions"] = .5; return put(p, k["x"])


def solve(n, rounds=3):
    import bpy, body, anatomy, street
    ON[0] = False
    group, woman, cm, age, build = row(n); to, many = want(group, woman, cm, age, build); K = list(MAP); T = np.array([to[k][0] for k in K]); W = np.array([to[k][2] / to[k][1] for k in K])
    def made(x):
        for q in list(bpy.data.objects): bpy.data.objects.remove(q)
        p = street.person(n)[0]; p["build"]["proportions"] = .5; put(p, x); o, rig, J = body.make(p); names = {b.name for b in rig.data.bones}; g = {v.index: v.name for v in o.vertex_groups}; ids = body.ids(o, "body"); V = o.data.vertices; own = np.array([max(((w.weight, g[w.group]) for w in V[int(i)].groups if g[w.group] in names), default=(0, "none"))[1] for i in ids]); B = np.array([V[int(i)].co[:] for i in ids]); m = anatomy.measure(B, own, {b.name: np.array(b.head_local[:]) for b in rig.data.bones}, {k: np.array(v[:]) for k, v in J.items()}); return np.array([m[k] * 100 for k in K]), B[own == "head"]
    names = list(MOVE); x = np.zeros(len(names)); lim = np.array([MOVE[k][2] for k in names]); m0, h0 = made({}); step = .25 * lim; J_ = np.stack([(made({k: float(s)})[0] - m0) / s for k, s in zip(names, step)], 1); m = m0; best = (np.inf, x, m, h0)
    for _ in range(rounds):
        A = np.concatenate([J_ * W[:, None], np.diag(.35 / lim)]); b = np.concatenate([(T - m + J_ @ x) * W, np.zeros(len(names))]); x1 = np.clip(np.linalg.lstsq(A, b, rcond=None)[0], -lim, lim); m1, h1 = made(dict(zip(names, map(float, x1)))); dx = x1 - x; s = ((m1 - T) * W) @ ((m1 - T) * W)
        if s < best[0]: best = (s, x1, m1, h1)
        if np.abs(dx).max() < .02: break
        J_ += np.outer(m1 - m - J_ @ dx, dx) / max(dx @ dx, 1e-9); x, m = x1, m1
    _s, x, m, h = best; os.makedirs(KEEP, exist_ok=True); head = float(np.linalg.norm((h - h.mean(0)) - (h0 - h0.mean(0)), axis=1).max() * 1e3) if len(h) == len(h0) else -1
    json.dump(dict(x={k: round(float(v), 3) for k, v in zip(names, x)}, like=dict(group=group, woman=bool(woman), cm=cm, age=age, build=round(build, 2), people=many), measures={k: dict(was=round(float(a), 1), now=round(float(b), 1), want=round(float(t), 1), spread=round(to[k][1], 1)) for k, a, b, t in zip(K, m0, m, T)}), open(f"{KEEP}/{n}.json", "w"), indent=1)
    off = np.abs(m - T) / np.array([to[k][1] for k in K]); print("HUMAN", n, f"{group} {'woman' if woman else 'man'} {cm} cm, {many} people in the survey; outside one spread before {int((np.abs(m0 - T) / np.array([to[k][1] for k in K]) > 1).sum())}, now {int((off > 1).sum())} of {len(K)}; head moved {head:.1f} mm")
    for k, a, b_, t, o_ in zip(K, m0, m, T, off): print("HUMAN   %-8s was %6.1f  now %6.1f  want %6.1f  %s" % (k, a, b_, t, "" if o_ <= 1 else "%.1f spreads off" % o_))


if __name__ == "__main__":
    if "--" in sys.argv:
        a = sys.argv[sys.argv.index("--") + 1:]
        import story, street
        for n in a[1:]:
            if n != sys.argv[-1] or n in street.CROWD: solve(n)
    else:
        sys.modules.setdefault("bpy", None)
        for g, w, cm in (("thai", 1, 150), ("thai", 1, 160), ("thai", 0, 170), ("black", 1, 168), ("black", 0, 180), ("white", 0, 186)):
            t, k = want(g, w, cm, 30, -.4); print(g, "woman" if w else "man", cm, k, " ".join(f"{q} {v[0]:.1f}" for q, v in t.items()))
