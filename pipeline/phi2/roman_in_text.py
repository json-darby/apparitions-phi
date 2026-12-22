"""Romanised Thai words inside English text (memory hooks, feedback, notes): move them to the flashcard style too.

The dictionary is the conversion itself: every old word -> its checked new spelling, taken from the roman fields
before (pipeline/work/before-roman) and after. A word not in the dictionary is reported, never guessed.

    python -m phi2.roman_in_text            # report
    python -m phi2.roman_in_text --write    # rewrite the English text in course.json, school.json and work/text
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path

from phi2.apply_roman import BACKUP, ROOT, TARGETS

SKIP_KEYS = {"roman", "thai", "id", "audio", "pitch", "nameThai", "char"}
WORD = re.compile(r"[A-Za-zɔɛəʉ̀-ͯàáâǎèéêěìíîǐòóôǒùúûǔ]+(?:-[A-Za-zɔɛəʉ̀-ͯàáâǎèéêěìíîǐòóôǒùúûǔ]+)*")
OLD = re.compile(r"kh|ph|th|aw|ae|oe")


def nfc(s: str) -> str:
    return unicodedata.normalize("NFC", s)


def looks_old(w: str) -> bool:
    d = unicodedata.normalize("NFD", w)
    bare = re.sub(r"[̀-ͯ]", "", d).lower()  # a tone mark can sit inside "ae" / "aw" (bpàet, sǎwng)
    return bool(re.search(r"[̀-ͯɔɛəʉ]", d)) and bool(OLD.search(bare))


def build_dictionary() -> dict[str, str]:
    out: dict[str, str] = {}

    def pairs(a, b):
        if isinstance(a, dict) and isinstance(b, dict):
            if isinstance(a.get("roman"), str) and isinstance(b.get("roman"), str):
                ow, nw = a["roman"].split(), b["roman"].split()
                if len(ow) == len(nw):
                    for x, y in zip(ow, nw):
                        x, y = x.strip("?!.,;:\"'()"), y.strip("?!.,;:\"'()")
                        out.setdefault(nfc(x.lower()), nfc(y.lower()))
                        xs, ys = x.split("-"), y.split("-")
                        if len(xs) == len(ys):
                            for p, q in zip(xs, ys):
                                out.setdefault(nfc(p.lower()), nfc(q.lower()))
            for k in a:
                if k in b:
                    pairs(a[k], b[k])
        elif isinstance(a, list) and isinstance(b, list):
            for x, y in zip(a, b):
                pairs(x, y)

    for p in TARGETS:
        bk = BACKUP / p.relative_to(ROOT)
        if p.exists() and bk.exists():
            pairs(json.loads(bk.read_text(encoding="utf-8")), json.loads(p.read_text(encoding="utf-8")))
    return {k: v for k, v in out.items() if k != v}


def convert_text(text: str, dic: dict[str, str], unknown: list[str]) -> str:
    def one(m: re.Match) -> str:
        w = m.group(0)
        if not looks_old(w):
            return w
        key = nfc(w.lower())
        new = dic.get(key)
        if new is None:
            parts = key.split("-")
            if all(p in dic or not looks_old(p) for p in parts):
                new = "-".join(dic.get(p, p) for p in parts)
        if new is None:
            unknown.append(w)
            return w
        return new[0].upper() + new[1:] if w[0].isupper() else new

    return WORD.sub(one, text)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    args = ap.parse_args()
    dic = build_dictionary()
    unknown: list[str] = []
    changed = 0
    for p in TARGETS:
        if not p.exists():
            continue
        data = json.loads(p.read_text(encoding="utf-8"))

        def walk(o, key=""):
            nonlocal changed
            if isinstance(o, dict):
                for k, v in list(o.items()):
                    if k in SKIP_KEYS:
                        continue
                    if isinstance(v, str):
                        nv = convert_text(v, dic, unknown)
                        if nv != v:
                            o[k] = nv
                            changed += 1
                    else:
                        walk(v, k)
            elif isinstance(o, list):
                for i, v in enumerate(o):
                    if isinstance(v, str):
                        nv = convert_text(v, dic, unknown)
                        if nv != v:
                            o[i] = nv
                            changed += 1
                    else:
                        walk(v, key)

        walk(data)
        if args.write:
            raw = p.read_bytes().decode("utf-8")
            crlf = "\r\n" in raw[:200]
            m = re.match(r"[\[{]\r?\n( +)", raw)
            text = json.dumps(data, ensure_ascii=False, indent=len(m.group(1)) if m else None)
            if raw.endswith("\n"):
                text += "\n"
            if crlf:
                text = text.replace("\n", "\r\n")
            p.write_bytes(text.encode("utf-8"))
    print(f"dictionary {len(dic)} words · {changed} text fields changed · {len(set(unknown))} unknown words")
    for w in sorted(set(unknown)):
        print("  unknown:", w)
    return 0


if __name__ == "__main__":
    sys.exit(main())
