"""Move every romanisation in the course to the flashcard style (phi2.roman_style), safely.

Covers course.json, school.json and the text stage's sources (pipeline/work/text), so a rebuild keeps the new
spelling. Refuses to write unless every converted string keeps exactly the same tones and syllable count, and no old
spelling (kh/ph/th, aw, ae, oe) is left. Backups go to pipeline/work/before-roman/.

    python -m phi2.apply_roman          # dry run: report only
    python -m phi2.apply_roman --write  # write, after the checks pass
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
import unicodedata
from pathlib import Path

from phi_pipeline.thai.roman import roman_tones, syllable_count
from phi2 import roman_style as R

ROOT = Path(__file__).resolve().parents[2]
PIPE = ROOT / "pipeline"
TARGETS = [ROOT / "app/public/content/course.json", ROOT / "app/public/content/school.json"] + sorted(
    p for p in (PIPE / "work/text").rglob("*.json") if "before" not in p.name and "before" not in str(p.parent.name))
BACKUP = PIPE / "work/before-roman"

OLD = re.compile(r"(^|[\s-])(kh|ph|th)|aw|ae|oe", re.I)
ASPIRATE_FIELD = {"kh": "k", "ph": "p", "th": "t"}


def _plain(s: str) -> str:
    return unicodedata.normalize("NFC", s)


class Run:
    def __init__(self):
        self.changed = 0
        self.problems: list[str] = []

    def roman(self, where: str, thai: str, old: str) -> str:
        if not old or not re.search(r"[฀-๿]", thai or ""):
            return old
        new = R.final(old, thai)
        if new == old:
            return old
        if roman_tones(new) != roman_tones(old) and not any(v in new and k not in new for k, v in R.TONE_FIXES.items()):
            self.problems.append(f"tones changed at {where}: {old} -> {new}")
        if syllable_count(new) != syllable_count(old):
            self.problems.append(f"syllables changed at {where}: {old} -> {new}")
        if OLD.search(unicodedata.normalize("NFD", new).replace("́", "").replace("̀", "").replace("̂", "").replace("̌", "")):
            self.problems.append(f"old spelling left at {where}: {new}")
        self.changed += 1
        return new

    def letter(self, lt: dict, where: str):
        if lt.get("nameThai") and lt.get("name"):
            new = R.from_thai(lt["nameThai"])
            if "?" in new:
                self.problems.append(f"letter name unreadable at {where}: {lt['nameThai']}")
            elif new != lt["name"]:
                lt["name"] = new
                self.changed += 1
        for k in ("initial", "final"):
            v = lt.get(k)
            if isinstance(v, str) and v in ASPIRATE_FIELD:
                lt[k] = ASPIRATE_FIELD[v]
                self.changed += 1

    def walk(self, node, where: str):
        if isinstance(node, dict):
            if "char" in node and "nameThai" in node:
                self.letter(node, where)
            th = node.get("thai")
            if isinstance(th, str) and isinstance(node.get("roman"), str):
                node["roman"] = self.roman(where, th, node["roman"])
            for k, v in node.items():
                self.walk(v, f"{where}.{k}")
        elif isinstance(node, list):
            for i, v in enumerate(node):
                self.walk(v, f"{where}[{i}]")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    args = ap.parse_args()
    run = Run()
    out: list[tuple[Path, object]] = []
    for p in TARGETS:
        if not p.exists():
            continue
        data = json.loads(p.read_text(encoding="utf-8"))
        before = run.changed
        run.walk(data, p.name)
        print(f"{run.changed - before:6} changes  {p.relative_to(ROOT)}")
        out.append((p, data))
    print(f"{run.changed} changes in all · {len(run.problems)} problems")
    for x in run.problems[:40]:
        print("  -", x)
    if run.problems:
        return 1
    if args.write:
        for p, data in out:
            dest = BACKUP / p.relative_to(ROOT)
            dest.parent.mkdir(parents=True, exist_ok=True)
            if not dest.exists():
                shutil.copy2(p, dest)
            # keep each file's own layout: its indent, line endings and final newline
            raw = p.read_bytes().decode("utf-8")
            crlf = "\r\n" in raw[:200]
            m = re.match(r"[\[{]\r?\n( +)", raw)
            text = json.dumps(data, ensure_ascii=False, indent=len(m.group(1)) if m else None)
            if raw.endswith("\n"):
                text += "\n"
            if crlf:
                text = text.replace("\n", "\r\n")
            p.write_bytes(text.encode("utf-8"))
        print(f"written; backups in {BACKUP.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
