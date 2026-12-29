"""The memory hooks, rewritten by hand on 27 December 2026 (owner: "the hooks are garbage, Americanised, need to be British").

    python -m phi2.hooks_into_course            # report
    python -m phi2.hooks_into_course --write

hooks_1..3.txt hold one line per word: id|hook. A sound-alike only where it is true in a British accent; otherwise what the
word is made of, or one true thing about it. Only the hook of a course word changes. A hook a learner wrote is never touched:
those are kept apart, in the app.
"""
from __future__ import annotations

import json
import shutil
import sys

from phi_pipeline import pack

from . import recording_list as L
from .record import PUBLIC

KEEP = L.ROOT / "work/course.before-british-hooks.json"


def hooks() -> dict[str, str]:
    out: dict[str, str] = {}
    for n in (1, 2, 3):
        for line in open(L.ROOT / f"phi2/hooks_{n}.txt", encoding="utf-8"):
            k, v = line.rstrip("\n").split("|", 1)
            assert k not in out and v.strip() == v and 3 < len(v) <= 86, k
            out[k] = v
    return out


def main() -> None:
    path = PUBLIC / "content/course.json"
    course = json.load(open(path, encoding="utf-8"))
    h, ids = hooks(), {i["id"] for i in course["items"]}
    assert set(h) == ids, (sorted(ids - set(h)), sorted(set(h) - ids))
    changed = sum(i["hook"] != h[i["id"]] for i in course["items"])
    print(len(h), "hooks,", changed, "different from the course")
    if "--write" in sys.argv and changed:
        if not KEEP.exists():
            shutil.copy(path, KEEP)
        for i in course["items"]:
            i["hook"] = h[i["id"]]
        pack.save_course(course)
        print("written", course["version"])


if __name__ == "__main__":
    main()
