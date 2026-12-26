"""Fits the small trees behind app/src/audio/sameLine.ts and writes app/src/audio/sameLine.model.json.

The numbers come from the app's own code (`compareLine`), run over the recordings. Fitted on the course's recordings only: a line in one voice
against the same line in another (right), or the same recording with other pitch lines put on it (wrong: the whole line, one to a
third of its syllables, or said flat with an English fall or rise). Then tried on real Thai speakers, a man and a woman saying the
same line, whom the trees have never met. Statistics on measurements: no AI model hears anything.

    python -m phi2.same_line_fit <folder with LX-0.f32 LM-0.json ..>
"""
import json
import sys
import zlib
from pathlib import Path

import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier as Trees

from .same_word_fit import eer

OUT = Path(__file__).resolve().parents[2] / "app/src/audio/sameLine.model.json"
KINDS = {1: "all of it wrong", 2: "part wrong", 3: "said flat"}
RIGHT_CALLED_OFF, RIGHT_NOT_SURE = 0.08, 0.28


def make() -> Trees:
    return Trees(max_depth=4, max_iter=140, learning_rate=0.06, min_samples_leaf=30, l2_regularization=5, class_weight="balanced", max_bins=63, random_state=0)


def main() -> None:
    here = Path(sys.argv[1])
    M, X = [], []
    for k in range(4):
        m = json.load(open(here / f"LM-{k}.json", encoding="utf-8"))
        M += m
        X.append(np.fromfile(here / f"LX-{k}.f32", np.float32).reshape(len(m), -1))
    X, lab, app = np.vstack(X), np.array([m[0] for m in M]), np.array([m[1] == "app" for m in M])
    fold = np.array([zlib.crc32(m[2].encode()) % 5 for m in M])
    s = np.full(len(M), np.nan)
    for f in range(5):
        te, tr = app & (fold == f), app & (fold != f)
        s[te] = make().fit(X[tr], lab[tr] == 0).decision_function(X[te])
    m = make().fit(X[app], lab[app] == 0)
    s[~app] = m.decision_function(X[~app])
    off = np.quantile(s[app & (lab == 0)], RIGHT_CALLED_OFF)
    right = np.quantile(s[app & (lab == 0)], RIGHT_NOT_SURE)  # one wrong syllable is hard to hear: say "not sure" rather than praise it
    for name, who in (("course voices, lines not seen", app), ("real Thai speakers", ~app)):
        for kind in range(4):
            q = s[who & (lab == kind)]
            e = f", error rate {eer(s[who & (lab == 0)], q):.0%}" if kind else ""
            print(f"{name:30s} {KINDS.get(kind, 'said right'):16s} ({len(q)}): right {np.mean(q >= right):.0%}, not sure {np.mean((q < right) & (q >= off)):.0%}, off {np.mean(q < off):.0%}{e}")
    trees = []
    for (p,) in m._predictors:
        flat = []
        for q in p.nodes:
            flat += [-1, 0, 0, 0, round(float(q["value"]), 4)] if q["is_leaf"] else [int(q["feature_idx"]), float(f"{q['num_threshold']:.5g}"), int(q["left"]), int(q["right"]), 0]
        trees.append(flat)
    model = dict(syllables=[3, 24], base=round(float(np.ravel(m._baseline_prediction)[0]), 5), trees=trees, off=round(float(off), 3), right=round(float(right), 3))
    OUT.write_text(json.dumps(model, separators=(",", ":")), encoding="utf-8")
    probe = np.round(X[app][:: max(1, app.sum() // 6)][:6].astype(float), 4)
    (OUT.parent / "sameLine.probe.json").write_text(json.dumps([[[round(float(v), 4) for v in x], round(float(y), 3)] for x, y in zip(probe, m.decision_function(probe))]), encoding="utf-8")
    print("off", round(off, 2), "right", round(right, 2), OUT.stat().st_size // 1024, "kB")


if __name__ == "__main__":
    main()
