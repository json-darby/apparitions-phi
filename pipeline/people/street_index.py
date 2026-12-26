"""After street.py: the list of everybody (index.json), the painted skins they share, and the plan of the planes. Work is shared between three helpers, and paintings that have not changed are left alone"""
import glob, hashlib, json, os, zlib
from concurrent.futures import ProcessPoolExecutor
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
import cv2, numpy as np
import beard, cast, check, join, skin
W = skin.WORK; TO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../app/public/packs/people")
CUT = (.20, .17, .60, .68); FACE = (704, 800)  # the same cut as FACE_CUT in folk.ts
rd = lambda f: cv2.imread(f)[::-1, :, ::-1].astype("f8"); back = lambda c: c.round().astype("u1")[::-1, :, ::-1]; when = lambda *f: max(os.path.getmtime(q) for q in f)


def look(f):
    bad, _ = check.person(f); raw = zlib.decompress(open(f, "rb").read(), -15); n = int(np.frombuffer(raw[:4], "<u4")[0]); h = json.loads(raw[4:4 + n]); assert h["person"]["age"] >= 25
    return bad, {k: h[k] for k in ("name", "base", "tall", "shoe", "hair", "wear", "head")} | dict(person=h["person"], beard=beard.worn(h["name"], json.load(open(f"{W}/out/{h['name']}-who.json"))))


def paint(a):
    """a neck, and every head that stands on it, brought to one colour where they meet (join.py)"""
    base, names = a; body = f"{W}/out/{base}-body.png"; old = f"{W}/out/steps-{base}.json"; steps = json.load(open(old)) if os.path.exists(old) else {}; todo = [n for n in names if len(steps.get(n, ())) < 5 or not all(os.path.exists(f"{TO}/{n}-{q}.jpg") and os.path.getmtime(f"{TO}/{n}-{q}.jpg") > when(body, f"{W}/out/{n}-head.png", join.__file__) for q in ("head", "face"))]
    if not todo: return {n: steps[n] for n in names}
    neck = join.calm(rd(body)); cv2.imwrite(f"{TO}/{base}-body.jpg", cv2.resize(back(neck), (512, 512), interpolation=cv2.INTER_AREA), [1, 88])
    for n in todo:  # everybody has their own head, and the face again at twice the detail
        i = rd(f"{W}/out/{n}-head.png"); t = join.tint(i, neck); own = join.tinted(neck, t); i = join.meet(i, own); steps[n] = [*join.step(i, own), t]; i = back(i); s = i.shape[0]; cv2.imwrite(f"{TO}/{n}-head.jpg", cv2.resize(i, (320, 320), interpolation=cv2.INTER_AREA), [1, 88]); a, b, w, h = (round(v * s) for v in CUT); cv2.imwrite(f"{TO}/{n}-face.jpg", cv2.resize(i[s - b - h:s - b, a:a + w], FACE, interpolation=cv2.INTER_AREA), [1, 88])
    json.dump(steps, open(old, "w")); return {n: steps[n] for n in names}


def main():
    import order; order.everybody()  # half the work for the graphics chip, before anything is checked
    F = sorted(glob.glob(TO + "/*.bin")); rows, out, L = [], [], list(cast.CAST)
    with ProcessPoolExecutor(3) as pool:
        for bad, h in pool.map(look, F):
            if bad: out.append((h["name"], bad))
            if not bad or os.environ.get("LAX"): rows.append(h)  # LAX=1 only for looking at work in progress, never for what ships
        json.dump(rows, open(TO + "/index.json", "w"), separators=(",", ":")); lab = np.load(W + "/planes.npz")["label"]; cv2.imwrite(TO + "/label.png", np.where(lab < 0, 255, lab).astype("u1")[::-1]); H = {}
        for q in rows: H.setdefault(hashlib.md5(open(f"{W}/out/{q['name']}-head.png", "rb").read()).hexdigest(), []).append(q["name"])
        twins = [v for v in H.values() if len(v) > 1]
        if twins: print("STAND-IN SKIN, not finished:", twins)
        steps = {k: v for r in pool.map(paint, sorted(((b, [q["name"] for q in rows if L[q["base"]] == b]) for b in L), key=lambda a: -len(a[1]))) for k, v in r.items()}
    for r in rows: r["tint"] = steps[r["name"]][4]
    json.dump(rows, open(TO + "/index.json", "w"), separators=(",", ":"))
    worst = sorted(((v[0], n) for n, v in steps.items()), reverse=True); print("HEAD MEETS NECK, colour step (100 is black to white): middle %.2f, worst" % np.median([v[1] for v in steps.values()]), *("%s %.1f" % (n, v) for v, n in worst[:4]), "| at the nape under the hair, worst %.1f" % max(v[3] for v in steps.values()))
    for n, b in out: print("LEFT OUT", n, "; ".join(b[:3]))
    print(len(rows), "people", lab.shape, round(sum(os.path.getsize(TO + "/" + f) for f in os.listdir(TO)) / 1e6, 2), "MB")
    if worst[0][0] > 2.5: raise SystemExit("a head does not match its neck")


if __name__ == "__main__": main()
