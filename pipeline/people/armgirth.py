import sys, json, numpy as np, drape as d, realbody as rb, anatomy
np.set_printoptions(linewidth=200, suppress=True)
for n in sys.argv[1:]:
    D = dict(np.load(f"{d.WORK}/drape-{n}.npz")); nm = [str(x) for x in D["names"]]; H = dict(zip(nm, D["head"].astype("f8"))); R = np.load(f"{d.WORK}/real-{n}.npz"); S, E, W = (H[b + "_l"] for b in ("upperarm", "lowerarm", "hand")); own = np.array(nm)[D["bi"][np.arange(len(D["bP"])), D["bw"].argmax(1)]]; old = np.load(f"{d.WORK}/body-{n}.npz")["bP"].astype("f8"); print(n, "limb scale", dict(zip(rb.GROUPS, R["x"][12:].round(2))))
    TB, TP = rb.Tape(D["bT"], own), rb.Tape(R["T"], R["own"])
    for name, P, T in (("ours", D["bP"].astype("f8"), TB), ("real, fitted", R["P"].astype("f8"), TP), ("before", old, TB)):
        g = [T.round(T.cut(P, T.arm, S + (E - S) * t, (E - S) / np.linalg.norm(E - S)), S + (E - S) * t, (E - S) / np.linalg.norm(E - S), .10) * 100 for t in np.linspace(.2, 1, 9)]; h = [T.round(T.cut(P, T.arm, E + (W - E) * t, (W - E) / np.linalg.norm(W - E)), E + (W - E) * t, (W - E) / np.linalg.norm(W - E), .10) * 100 for t in np.linspace(.1, 1, 7)]; print("  %-13s round the upper arm, cm, shoulder to elbow %s   forearm %s" % (name, np.round(g, 1), np.round(h, 1)))
