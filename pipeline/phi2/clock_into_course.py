"""Put the recorded clock times into course.json as lines (clock.<hour>, clock.<hour>-30). Only clips that passed every check go in.

    python -m phi2.clock_into_course            # report
    python -m phi2.clock_into_course --write
"""

from __future__ import annotations

import json
import shutil
import sys

from phi_pipeline import pack

from . import recording_list as L
from .record import CLOCK_IDS, PUBLIC, STATE
from .word_breaks import breaks_for

SAID = {"noon": "Noon.", "midnight": "Midnight."}


def main() -> None:
    rep = json.loads((STATE / "report.json").read_text(encoding="utf-8"))["clips"]
    course = json.loads(L.COURSE.read_text(encoding="utf-8"))
    n = 0
    for thai, roman, en in L.HOURS + L.HALVES:
        lid = f"clock.{CLOCK_IDS[en]}"
        audio = {}
        for v in ("f1", "m1"):
            rel = f"audio/lines/{lid}/{v}.normal.ogg"
            ok = rep.get(rel, {}).get("ok") and (PUBLIC / rel).exists()
            audio[f"{v}.normal"] = rel if ok else None
            n += bool(ok)
            if not ok:
                print("no clean clip:", rel, thai, rep.get(rel, {}).get("why"))
        course["lines"][lid] = {"thai": thai, "roman": roman, "en": SAID.get(en, f"{en[0].upper()}{en[1:]}"), "speaker": "you", "audio": audio,
                                "breaks": breaks_for(thai, roman) or []}
    print(n, "clips in", len(L.HOURS + L.HALVES), "clock lines")
    if "--write" in sys.argv:
        keep = L.ROOT / "work/course.before-clock-voices.json"
        if not keep.exists():
            shutil.copy2(L.COURSE, keep)
        pack.save_course(course)
        print("written", course["version"])


if __name__ == "__main__":
    main()
