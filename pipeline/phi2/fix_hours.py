"""Teach the hours one way throughout. The example for โมงเช้า gave สองโมงเช้า for 8 a.m., the old six-hour count, while
every conversation counts the everyday way (เจ็ดโมงเช้า is 7 a.m.). The example becomes เจ็ดโมงเช้า, spoken by the
recordings the hotel conversation already has, so nothing new is recorded. Safe to re-run after the course is rebuilt.

    pipeline/.venv/Scripts/python.exe pipeline/phi2/fix_hours.py
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
COURSE = ROOT.parent / "app" / "public" / "content" / "course.json"
SOURCE = ROOT / "work" / "text" / "items" / "day15.json"
ITEM, FROM, EN = "clock-word-for-morning-hours", "hotel-checkin.time.0", "7 a.m."


def main() -> None:
    raw = COURSE.read_text(encoding="utf-8")
    course = json.loads(raw)
    line = course["lines"][FROM]
    keep = ("thai", "roman", "breaks")
    forms = {s: {k: f[k] for k in keep if k in f} for s, f in line["forms"].items()}
    example = {"thai": line["thai"], "roman": line["roman"], "en": EN, "forms": forms, "breaks": line["breaks"]}
    next(i for i in course["items"] if i["id"] == ITEM)["example"] = example
    course["lines"][f"example.{ITEM}"] = {**example, "speaker": "you", "audio": dict(line["audio"])}
    indent = 1 if raw.startswith("{\n") else None
    COURSE.write_text(json.dumps(course, ensure_ascii=False, indent=indent, separators=None if indent else (",", ":")), encoding="utf-8", newline="\n")

    src = json.loads(SOURCE.read_text(encoding="utf-8"))

    def walk(node):
        if isinstance(node, dict):
            if node.get("id") == ITEM and "example" in node:
                node["example"] = {"thai": line["thai"], "roman": line["roman"], "en": EN}
            for v in node.values():
                walk(v)
        elif isinstance(node, list):
            for v in node:
                walk(v)

    walk(src)
    SOURCE.write_text(json.dumps(src, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    print("example is now", line["thai"], line["roman"])


if __name__ == "__main__":
    main()
