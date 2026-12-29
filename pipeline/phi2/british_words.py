"""American words in the course's English, put into British. Only English text changes: ids, Thai and recordings stay.

    python -m phi2.british_words --write
"""
import json
import re
import sys

from phi_pipeline import pack

from .record import PUBLIC

SWAP = [(r"\bshrimps?\b(?! paste)", "prawns"), (r"\brestroom\b", "toilet"), (r"\bbathroom\b", "shower room"), (r"\bthe whole truck\b", "the whole pick-up"), (r"\basked for the check\b", "asked for the bill")]
TEXT = {"en", "note", "body", "title", "why", "feedback", "hook"}


def fix(o):
    n = 0
    if isinstance(o, dict):
        for k, v in o.items():
            if k in TEXT and isinstance(v, str):
                new = v
                for a, b in SWAP: new = re.sub(a, b, new)
                if new != v: print(f"  {v}  ->  {new}"); o[k] = new; n += 1
            else: n += fix(v)
    elif isinstance(o, list):
        for v in o: n += fix(v)
    return n


if __name__ == "__main__":
    course = json.load(open(PUBLIC / "content/course.json", encoding="utf-8"))
    print(fix(course), "changed")
    if "--write" in sys.argv: pack.save_course(course); print("written", course["version"])
