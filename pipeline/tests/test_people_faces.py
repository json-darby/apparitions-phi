"""What went wrong on the faces of the night ride once, and must not come back (26 Dec 2026)."""

from __future__ import annotations

import sys
from pathlib import Path
from unittest.mock import MagicMock

import numpy as np
import pytest

PEOPLE = Path(__file__).resolve().parents[1] / "people"


@pytest.fixture()
def features(monkeypatch):
    for k in ("bpy", "bmesh", "mathutils", "mathutils.kdtree", "mathutils.bvhtree"):
        if k not in sys.modules:
            monkeypatch.setitem(sys.modules, k, MagicMock())
    monkeypatch.syspath_prepend(str(PEOPLE))
    return pytest.importorskip("features")


def brow(climb, tail):
    """a brow 40 mm long that climbs `climb` mm to its peak and ends `tail` mm under it"""
    u = np.linspace(0, 1, 75)
    c = np.interp(u, [0, 0.12, 0.7, 1], [0, 0, climb, climb - tail]) / 1000 + 1.41
    return dict(bx=(0.012 + 0.040 * u).astype("f4"), blo=(c - 0.003).astype("f4"), bhi=(c + 0.003).astype("f4"), eye=np.zeros(4))


def shape(q):
    c = (q["blo"] + q["bhi"]) / 2 * 1000
    u = (q["bx"] - q["bx"][0]) / (q["bx"][-1] - q["bx"][0])
    return float(c.max() - np.interp(0.12, u, c)), float(c.max() - c[-1])


def test_a_grown_woman_never_gets_a_cross_brow(features):
    climb, tail = shape(features.kind_brow("dao", brow(7.0, 0.3)))
    assert climb < 5.0
    assert tail > 1.5


def test_a_soft_brow_is_left_as_it_is(features):
    q = brow(2.5, 3.5)
    out = features.kind_brow("dao", q)
    assert np.allclose(out["blo"], q["blo"], atol=1e-5)
    assert np.allclose(out["bhi"], q["bhi"], atol=1e-5)


def test_measured_people_and_men_keep_their_own_brow(features):
    q = brow(7.0, 0.3)
    measured = {k: v for k, v in q.items() if k != "eye"}
    assert features.kind_brow("ploy", measured) is measured
    assert features.kind_brow("win", q) is q


def test_the_brow_keeps_its_thickness(features):
    q = brow(7.0, 0.3)
    out = features.kind_brow("dao", q)
    assert np.allclose(out["bhi"] - out["blo"], q["bhi"] - q["blo"], atol=1e-5)
