"""Fits the small trees behind app/src/audio/sameWord.ts and writes app/src/audio/sameWord.model.json.

The numbers come from the app's own code run over the course's recordings (tries: a recording against the other voices saying the
same word; right = as it was said, wrong = the same recording with another of that voice's pitch lines, whole or in one syllable).
Every figure printed is for a voice AND a word the trees had not seen. Statistics on measurements: no AI model hears anything.

    python -m phi2.same_word_fit <folder with X1.f32 M1.json .. mids.json>
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier as Trees

OUT = Path(__file__).resolve().parents[2] / "app/src/audio/sameWord.model.json"
RIGHT_CALLED_OFF, WRONG_LET_BY, ONE_WRONG_LET_BY = 0.05, 0.09, 0.15


def make() -> Trees:
    return Trees(max_depth=4, max_iter=140, learning_rate=0.07, min_samples_leaf=40, l2_regularization=4, class_weight="balanced", max_bins=63, random_state=0)


def eer(r, w):
    t = np.sort(np.r_[r, w])
    miss, by = np.searchsorted(np.sort(r), t) / len(r), 1 - np.searchsorted(np.sort(w), t) / len(w)
    i = np.argmin(abs(miss - by))
    return (miss[i] + by[i]) / 2


def fit(job):
    here, n = job
    M = json.load(open(here / f"M{n}.json"))
    lab, voice, word = np.array([m[0] for m in M]), np.array([m[1] for m in M]), np.array([m[2] for m in M])
    X = np.fromfile(here / f"X{n}.f32", np.float32).reshape(len(M), -1)
    app = word >= 0
    s = np.full(len(M), np.nan)
    for v in sorted(set(voice[app])):
        for h in (0, 1):
            te = app & (voice == v) & (word % 2 == h)
            s[te] = make().fit(X[app & (voice != v) & (word % 2 != h)], lab[app & (voice != v) & (word % 2 != h)] == 0).decision_function(X[te])
    m = make().fit(X[app], lab[app] == 0)
    s[~app] = m.decision_function(X[~app])
    R, W = s[app & (lab == 0)], s[app & (lab > 0)]
    off, right = np.quantile(R, RIGHT_CALLED_OFF), np.quantile(s[app & (lab == 1)], 1 - WRONG_LET_BY)
    if (lab == 2).any():
        right = max(right, np.quantile(s[app & (lab == 2)], 1 - ONE_WRONG_LET_BY))
    right = max(right, off)
    say = [f"{n} syllables, off {off:.2f} right {right:.2f}"]
    for name, who in (("unheard course voice", app), ("real Thai speakers", ~app)):
        for kind, t in ((0, "said right"), (1, "all tones off"), (2, "one tone off")):
            q = s[who & (lab == kind)]
            if len(q):
                e = f", error rate {eer(s[who & (lab == 0)], q):.1%}" if kind else ""
                say.append(f"   {name:21s} {t:14s} ({len(q)}): right {np.mean(q >= right):.0%}, not sure {np.mean((q < right) & (q >= off)):.0%}, off {np.mean(q < off):.0%}{e}")
    trees = []
    for (p,) in m._predictors:
        flat = []
        for q in p.nodes:
            flat += [-1, 0, 0, 0, round(float(q["value"]), 4)] if q["is_leaf"] else [int(q["feature_idx"]), float(f"{q['num_threshold']:.5g}"), int(q["left"]), int(q["right"]), 0]
        trees.append(flat)
    probe = X[app][::max(1, app.sum() // 5)][:5]
    return n, dict(base=round(float(np.ravel(m._baseline_prediction)[0]), 5), trees=trees, off=round(float(off), 3), right=round(float(right), 3)), say, [[[round(float(v), 4) for v in x], round(float(y), 3)] for x, y in zip(probe, m.decision_function(probe))]


def main() -> None:
    here = Path(sys.argv[1])
    with ProcessPoolExecutor(3) as ex:
        done = list(ex.map(fit, [(here, n) for n in (1, 2, 3)]))
    mids = json.load(open(here / "mids.json"))
    model = dict(mids={k: v for k, v in mids.items() if k[0] != "H"}, by={str(n): b for n, b, _, _ in done})
    OUT.write_text(json.dumps(model, separators=(",", ":")), encoding="utf-8")
    json.dump({str(n): p for n, _, _, p in done}, open(here / "probe.json", "w"))
    for _, _, say, _ in done:
        print("\n".join(say))
    print(OUT.stat().st_size // 1024, "kB")


if __name__ == "__main__":
    main()
