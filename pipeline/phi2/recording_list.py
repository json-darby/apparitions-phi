"""Exactly what the next recording run would say, and what it would cost. Counts only: it records nothing and calls nothing.

Words and number pieces are said by all four main voices, as in the rest of the course; sentences, replies, times and prices by
one woman and one man (f1, m1); the other person in a conversation by that person. A text the course already has in that voice is reused, never recorded twice.

    python -m phi2.recording_list      # counts by category, and work/phi2/recording_list.json
"""

from __future__ import annotations

import json
import re
from collections import OrderedDict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
COURSE = ROOT.parent / "app/public/content/course.json"
SCRIPT = ROOT / "work/phi2/new_script.json"

# Twelve hours the course has no recording of, some from every stretch of the day, and one half past for each stretch that has one.
HOURS = [("ตีสาม", "dtii sǎam", "3 a.m."), ("หกโมงเช้า", "hòk moong-cháao", "6 a.m."), ("เก้าโมงเช้า", "gâao moong-cháao", "9 a.m."),
         ("สิบเอ็ดโมงเช้า", "sìp-èt moong-cháao", "11 a.m."), ("เที่ยง", "tîang", "noon"), ("บ่ายโมง", "bàai moong", "1 p.m."),
         ("บ่ายสามโมง", "bàai sǎam moong", "3 p.m."), ("ห้าโมงเย็น", "hâa moong-yen", "5 p.m."), ("หกโมงเย็น", "hòk moong-yen", "6 p.m."),
         ("สี่ทุ่ม", "sìi tûm", "10 p.m."), ("ห้าทุ่ม", "hâa tûm", "11 p.m."), ("เที่ยงคืน", "tîang-kʉʉn", "midnight")]
HALVES = [("ตีสองครึ่ง", "dtii sɔ̌ɔng krʉ̂ng", "2:30 a.m."), ("แปดโมงครึ่ง", "bpɛ̀ɛt moong krʉ̂ng", "8:30 a.m."), ("เที่ยงครึ่ง", "tîang krʉ̂ng", "12:30 p.m."),
          ("บ่ายสองโมงครึ่ง", "bàai sɔ̌ɔng moong krʉ̂ng", "2:30 p.m."), ("ห้าโมงครึ่ง", "hâa moong krʉ̂ng", "5:30 p.m."), ("สองทุ่มครึ่ง", "sɔ̌ɔng tûm krʉ̂ng", "8:30 p.m.")]
NUMBERS = [("สิบห้า", "15"), ("สี่สิบ", "40"), ("ห้าสิบ", "50"), ("แปดสิบ", "80"), ("สองร้อย", "200"), ("ห้าร้อย", "500"), ("สองพัน", "2,000"), ("ห้าพัน", "5,000")]
PRICES = [("ยี่สิบห้าบาท", "25"), ("สามสิบห้าบาท", "35"), ("ห้าสิบบาท", "50"), ("ร้อยยี่สิบบาท", "120"), ("ร้อยแปดสิบบาท", "180"),
          ("สองร้อยเก้าสิบเก้าบาท", "299"), ("ห้าร้อยบาท", "500"), ("แปดร้อยบาท", "800"), ("พันห้าร้อยบาท", "1,500"), ("สองพันห้าร้อยบาท", "2,500")]

# Google list prices (checked 22 Dec 2026), the average length of a checked clip so far, and how much more than one clean pass the
# whole course took once retakes and re-checks were in (ledger: $12.70 for 5,169 clips).
TTS_CHAR, STT_SECOND, CLIP_SECONDS, PAST_PER_CLIP = 30e-6, 0.016 / 60, 2.1, 12.70 / 5169


def norm(t: str) -> str:
    return re.sub(r"\s", "", t)


def roman(thai: str) -> str:
    from . import roman_style

    return roman_style.from_thai(thai)


def wanted() -> list[tuple[str, str, str]]:
    """(category, voice, text), repeats still in."""
    d = json.loads(SCRIPT.read_text(encoding="utf-8"))
    out: list[tuple[str, str, str]] = []

    def both(cat: str, x: dict, voices: tuple[str, ...] = ("m1", "f1")) -> None:
        for v in voices:
            out.append((cat, v, x["forms"][v[0]]["thai"] if "forms" in x else x["thai"]))

    four = ("f1", "f2", "m1", "m2")

    for words in d["topics"].values():
        for w in words:
            both("New words", w, four)
            both("Example sentences", w["example"])
    for s in d["scenes"]:
        for l in s["lines"]:
            out.append(("Conversations: their lines", f"{s['voice']}:them", l["them"]["thai"]))
            both("Conversations: your replies", l["you"])
            for w in l["wrong"]:
                both("Conversations: wrong replies", w)
    for cat, rows in (("Clock: hours", HOURS), ("Clock: half past", HALVES), ("Numbers", NUMBERS), ("Prices", PRICES)):
        for r in rows:
            both(cat, {"thai": r[0]}, four if cat == "Numbers" else ("m1", "f1"))
    return out


def main() -> None:
    course = json.loads(COURSE.read_text(encoding="utf-8"))
    have: set[tuple[str, str]] = set()
    for x in course["lines"].values():
        for k, v in (x.get("audio") or {}).items():
            if v and k[:2] in ("m1", "f1", "m2", "f2"):
                have.add((k[:2], norm(x["thai"])))
    for i in course["items"]:
        for k, v in i["media"]["audio"].items():
            if v and k[:2] in ("m1", "f1", "m2", "f2"):
                have.add((k[:2], norm(i["thai"])))
    seen: set[tuple[str, str]] = set()
    rows, reused = OrderedDict(), OrderedDict()
    for cat, v, t in wanted():
        rows.setdefault(cat, [])
        reused.setdefault(cat, 0)
        k = (v, norm(t))
        if k in seen or k in have:
            reused[cat] += 1
            continue
        seen.add(k)
        rows[cat].append({"voice": v, "thai": t})
    n = sum(map(len, rows.values()))
    chars = sum(len(r["thai"]) for rs in rows.values() for r in rs)
    for cat, rs in rows.items():
        print(f"{cat:32}{len(rs):5} clips{reused[cat]:5} reused{sum(len(r['thai']) for r in rs):7} characters")
    once = chars * TTS_CHAR + n * CLIP_SECONDS * STT_SECOND
    print(f"total {n} clips, {chars} characters: ${once:.2f} if every clip is right first time, ${n * PAST_PER_CLIP:.2f} at the rate of retakes so far")
    (ROOT / "work/phi2/recording_list.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
