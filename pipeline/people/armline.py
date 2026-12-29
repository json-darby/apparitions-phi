"""armline.py <name>: the outline of the arm from shoulder to elbow and on to the wrist, ours beside the model's, in the places arms take at a table. An arm has one elbow: its middle runs straight between the joints, and its girth changes slowly"""
import sys, numpy as np, drape as d, flesh_use as fl
from fleshon import *
from flesh_test import pose
def line(P, own, A, B, ts=np.linspace(.25, .98, 9)):
    u = B - A; L = np.linalg.norm(u); u = u / L; e = np.cross(u, [0, 0, 1.]); e /= np.linalg.norm(e); f = np.cross(e, u); Q = P[own] - A; t = Q @ u / L; o = []
    for a in ts:
        q = Q[np.abs(t - a) < .05]; x, y = q @ e * 1e3, q @ f * 1e3
        o.append((np.ptp(x), y.max(), y.min()) if len(q) > 6 else (0, 0, 0))
    return np.array(o)
n = sys.argv[1]; f = Fit(n); D, nm, H = f.D, f.names, f.H; own = np.array(nm)[D["bi"][np.arange(len(f.B)), D["bw"].argmax(1)]]; mo = np.array(rb.OWN).astype(str); np.set_printoptions(linewidth=200, suppress=True)
for v in (("reach", (.10, -.90, -.42), 25), ("glass", (.15, -.75, -.64), 70), ("drink", (.05, -.85, -.50), 110)):
    T = d.turns(D, v); Q, S = d.bones_at(nm, D["parent"], D["head"], T); joint = lambda b: d.qrot(Q[nm.index(b)], H[b]) + S[nm.index(b)]; plain = d.go(f.B, *d.screw(D["bi"], D["bw"], Q, S)); full, _ = fl.body(n, D, Q, S)
    J = MAN.joints(pose(f, v)); V = OURS(MAN.skin(J, f.shape)) * f.k; jp = OURS(J[1]) * f.k
    print(v[0], "underside and top of the upper arm, mm from the line shoulder to elbow, from a quarter of the way down to the elbow")
    for name, P, o, a, b in (("ours plain", plain, own == "upperarm_l", joint("upperarm_l"), joint("lowerarm_l")), ("ours now", full, own == "upperarm_l", joint("upperarm_l"), joint("lowerarm_l")), ("real body", V, mo == "upperarm_l", jp[at["l_uparm"]], jp[at["l_lowarm"]])):
        q = line(P, o, a, b); print("   %-10s top   %s" % (name, q[:, 1].round().astype(int))); print("   %-10s under %s   width %s" % ("", q[:, 2].round().astype(int), q[:, 0].round().astype(int)))
