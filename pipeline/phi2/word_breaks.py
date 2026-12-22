"""Word breaks for Thai script, taken from the course's own romanisation.

Thai is written without spaces between words. The app can show faint breaks to help a new reader; those breaks must
agree exactly with the romanised words, so they are worked out here, not guessed in the browser:

  - the analyser cuts the Thai into tokens and reads each one's syllables;
  - the romanisation says how many syllables each word has (syllables joined by "-", words by spaces);
  - the tokens are grouped so their syllable counts land exactly on the word boundaries.

A line gets `breaks` (character offsets into its `thai` where a faint gap goes, never where a real space already is)
only when every boundary lands cleanly. Otherwise it gets none, and the app shows the line as written.

  python -m phi2.word_breaks            # report
  python -m phi2.word_breaks --write    # add/refresh `breaks` in app/public/content/course.json and school.json
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

from phi_pipeline.thai import syllables as S
from phi_pipeline.thai.tones import analyse

ROOT = Path(__file__).resolve().parents[2]
FILES = [ROOT / "app/public/content/course.json", ROOT / "app/public/content/school.json"]
SKIP = re.compile(r"[\s\?\!\.,;:\"'“”‘’()\[\]…\-_]")


def roman_words(roman: str) -> list[int]:
    """Syllables per romanised word."""
    words = [w for w in re.split(r"\s+", roman.strip()) if re.search(r"[a-zɔɛəʉ]", w, re.I)]
    return [len([s for s in w.split("-") if s]) for w in words]


def breaks_for(thai: str, roman: str) -> list[int] | None:
    """Offsets into `thai` where a word starts (not counting the first, nor any after a real space); None if the
    analyser's syllables cannot be lined up with the romanised words."""
    counts = roman_words(roman)
    if len(counts) < 2 or re.search(r"\d", thai):
        return None
    norm = S.normalize_thai(thai)
    if norm != thai:
        return None
    tokens = analyse(thai)
    # every syllable, with where it starts in the original text; a linking syllable (written once, read twice, as
    # in ผลไม้) never starts a word
    syl: list[tuple[int, bool]] = []  # start, can start a word
    cur = 0
    for tok in tokens:
        if not tok.text.strip("_"):
            continue  # a blank (___) in a frame
        i = thai.find(tok.text, cur)
        if i < 0 or SKIP.sub("", thai[cur:i]):
            return None
        ss = tok.best.syllables
        if not ss:
            return None
        for k, sy in enumerate(ss):
            syl.append((i + sy.start, k == 0 or (sy.kind != "linking" and bool(sy.text))))
        cur = i + len(tok.text)
    if SKIP.sub("", thai[cur:]):
        return None
    if len(syl) != sum(counts):
        return None
    starts: list[int] = []
    k = 0
    for c in counts:
        at, can = syl[k]
        if not can:
            return None
        starts.append(at)
        k += c
    out = [s for s in starts[1:] if not thai[s - 1].isspace()]
    return out


def walk(node, found: list):
    if isinstance(node, dict):
        if isinstance(node.get("thai"), str) and isinstance(node.get("roman"), str) and " " in node["roman"].strip():
            found.append(node)
        for v in node.values():
            walk(v, found)
    elif isinstance(node, list):
        for v in node:
            walk(v, found)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    args = ap.parse_args()
    for p in FILES:
        raw = p.read_bytes().decode("utf-8")
        data = json.loads(raw)
        nodes: list[dict] = []
        walk(data, nodes)
        ok = fail = 0
        misses: list[str] = []
        for n in nodes:
            b = breaks_for(n["thai"], n["roman"])
            if b is None:
                fail += 1
                n.pop("breaks", None)
                if len(misses) < 15:
                    misses.append(f"  {n['thai']} | {n['roman']}")
            else:
                ok += 1
                if b:
                    n["breaks"] = b
                else:
                    n.pop("breaks", None)
        print(f"{p.relative_to(ROOT)}: {ok} lines lined up, {fail} left as written")
        for m in misses:
            print(m)
        if args.write:
            crlf = "\r\n" in raw[:200]
            m = re.match(r"[\[{]\r?\n( +)", raw)
            text = json.dumps(data, ensure_ascii=False, indent=len(m.group(1)) if m else None)
            if raw.endswith("\n"):
                text += "\n"
            if crlf:
                text = text.replace("\n", "\r\n")
            p.write_bytes(text.encode("utf-8"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
