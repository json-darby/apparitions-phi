"""Skin and planes for whole people, after export.py: coat.py name [name...]  Writes <name>-body.png, -head.png, -planes.png"""
import os, sys
if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../work/people/coat.hold")) and not os.environ.get("NOW"): sys.exit()  # painting is on hold
import json, os, sys, time
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
import cv2, numpy as np
import cast, close, features, skin
O = skin.WORK + "/out/"


def coat(n):
    p = json.load(open(f"{O}{n}-who.json")); was = p.get("feat") or {}; p = features.give(p, n); p["feat"] = {**was, **p["feat"]}; d = np.load(skin.WORK + "/planes.npz"); co = np.load(f"{O}{n}-co.npy"); T, face, lab = d["T"], d["face"], d["label"]
    q = np.cross(co[T[:, 1]] - co[T[:, 0]], co[T[:, 2]] - co[T[:, 0]]); K = int(face.max()) + 1; N = np.zeros((K, 3)); ok = face >= 0; np.add.at(N, face[ok], q[ok]); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    im = np.where((lab >= 0)[..., None], N[np.maximum(lab, 0)], [0, -1, 0]); im = cv2.GaussianBlur(im.astype("f"), (0, 0), .8); im /= np.maximum(np.linalg.norm(im, axis=-1, keepdims=True), 1e-6); cv2.imwrite(f"{O}{n}-planes.png", ((im * .5 + .5) * 255).round().astype("u1")[::-1, :, ::-1])
    bare = f"{O}{n}-bare.npy"; again = close.has(n) and bool(os.environ.get("CLOSE")) and os.path.exists(bare)  # CLOSE=1: only what close.py lays over the skin has changed
    for which in (("body", "head") if n in cast.CAST and not again else ("head",)):
        if again: c = np.load(bare).astype("f")
        else: c, _ = skin.paint(p, which); c = np.clip(c, 0, 1)
        if which == "head" and close.has(n) and not again: np.save(bare, c.astype("f2"))
        if which == "head":  # whatever else goes wrong, nobody ever comes out in somebody else's skin
            Q = skin.texels("head")["pos"]; near = (np.abs(np.abs(Q[..., 0]) - .035) < .012) & (np.abs(Q[..., 2] - 1.368) < .010) & (Q[..., 1] < -.09); want = skin.true_tone(p["feat"].get("skin") or (n if n in cast.CAST else p["feat"]["detail"]), "head"); want = want * (skin.lighter(p) if p["feat"].get("grown") else 1); y3 = np.array([.25, .6, .15]); r_ = float(np.median(c[near], 0) @ y3 / (want @ y3)); hi_ = 1.25 if not p["feat"].get("skin") == "theo" else 1.45; assert .80 < r_ < hi_, f"{n}: cheek is {r_:.2f} times as light as it should be"; dark = "theo" in features.W.get(n, ({},))[0]; assert not dark or p["feat"].get("skin") == "theo" or n == "theo", f"{n}: lost whose skin it is"
        if which == "head" and close.has(n): c = close.over(n, c, skin)
        i = (np.where(c < .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055) * 255).astype("u1"); f = 1 if which == "body" else 2
        q = cv2.edgePreservingFilter(cv2.bilateralFilter(i, 0, 14, 5 * f) if f == 2 else cv2.pyrMeanShiftFiltering(i, 7, 14), flags=1, sigma_s=10 * f, sigma_r=.16 if f == 2 else .22).astype("f"); q = np.clip(q + (q - cv2.GaussianBlur(q, (0, 0), 14 * f)) * .30, 0, 255).astype("u1"); 
        if which == "head":  # broad skin stays painted in clean shapes; brows, lids, lashes, nose, lips and hairline keep every hair
            P = skin.texels("head")["pos"]; x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; b = lambda cx, cz, rx, rz: np.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2) ** 2) * (y < -.05)
            keep = np.clip(np.maximum.reduce([b(.031, 1.404, .033, .022), b(0, 1.334, .034, .017), b(0, 1.357, .020, .012), skin.ss(1.432, 1.446, z) * (y < -.05)]), .62, .94)[..., None]; sh = i + (i.astype("f") - cv2.GaussianBlur(i, (0, 0), 2.2)) * .55; q = np.clip(q * (1 - keep) + sh * keep, 0, 255).astype("u1")
        cv2.imwrite(f"{O}{n}-{which}.png", q[::-1, :, ::-1])
    print("COAT", n)


def alone():
    """one person painted at a time in each lane on this computer (COAT_LANE=2 is a second lane, for when there is memory to spare), whoever asks: two at once fill the memory and then the disk"""
    import msvcrt; f = open(skin.WORK + f"/coat{os.environ.get('COAT_LANE', '')}.lock", "w")
    while True:
        try: msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1); return f
        except OSError: time.sleep(1)


if __name__ == "__main__":
    fresh = lambda n: os.path.exists(f"{O}{n}-head.png") and os.path.getmtime(f"{O}{n}-head.png") > max(os.path.getmtime(f"{O}{n}.bin"), os.path.getmtime(skin.__file__))
    for n in [q for q in sys.argv[1:] if os.environ.get("FORCE") or not fresh(q)]: t0 = time.time(); f = alone(); t1 = time.time(); coat(n); f.close(); print(f"  waited {t1 - t0:.0f} s, painted in {time.time() - t1:.0f} s", flush=True)
