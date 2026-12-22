"""Phi 2 grid: every course item, pattern and conversation sits in exactly one topic, and the grid is well formed."""
import json
from pathlib import Path

from phi2 import grid

COURSE = json.loads((Path(__file__).resolve().parents[2] / "app/public/content/course.json").read_text(encoding="utf-8"))


def test_grid_covers_the_course_exactly_once():
    assert grid.check(COURSE) == []


def test_every_level_has_a_core_topic_in_every_theme():
    for lvl, *_ in grid.LEVELS:
        themes = {t[1] for t in grid.TOPICS if t[2] == lvl and not t[4]}
        assert themes == {k for k, _ in grid.THEMES}, f"level {lvl} is missing a core topic in {set(dict(grid.THEMES)) - themes}"


def test_topic_ids_are_stable_slugs():
    for tid in grid.topic_ids():
        theme, _, slug = tid.partition(".")
        assert theme in dict(grid.THEMES) and slug and slug == slug.lower() and " " not in slug


def test_adult_topics_are_side_topics():
    for t in grid.TOPICS:
        if t[5]:
            assert t[4], f"{t[0]} is 18+ so it must be optional"
