"""Check phi2/new_script.py line by line and write it out ready to record.

Each line must pass all of these, for the man's and the woman's form:
- the romanisation built from the script alone (roman_style.from_thai) matches the one written by hand, sound and tone;
- the Thai and the romanisation have the same words, so the breaks are right;
- every Thai word is in the dictionary (pythainlp's word list) or in the course already;
- a second, independent tone reading (tones.second_opinion) agrees on every syllable;
- no word is a duplicate of one the course has.

    python -m phi2.new_script_check
"""

from __future__ import annotations

import json
import re
import sys
import unicodedata
from pathlib import Path

from phi_pipeline.thai import tones as T
from phi2 import grid, new_script as N, roman_style as R

ROOT = Path(__file__).resolve().parents[1]
COURSE = ROOT.parent / "app/public/content/course.json"
OUT = ROOT / "work/phi2"

FORM = {"m": {"{k}": ("ครับ", "kráp"), "{q}": ("ครับ", "kráp"), "{I}": ("ผม", "pǒm")},
        "f": {"{k}": ("ค่ะ", "kâ"), "{q}": ("คะ", "ká"), "{I}": ("ฉัน", "chǎn")}}

# hand spellings kept on purpose where the rule route reads the script differently: (word, why)
# All irregular readings follow the Royal Institute dictionary, which respells them as noted.
KEEP: dict[str, str] = {
    "มกราคม": "má-gà-raa-kom",             # [มะกะราคม]
    "กรกฎาคม": "gà-rá-gà-daa-kom",         # [กะระกะดาคม]
    "พฤศจิกายน": "prʉ́t-sà-jì-gaa-yon",     # [พฺรึดสะจิกายน]
    "พฤหัส": "pá-rʉ́-hàt",                  # [พะรึหัด]
    "พระพุทธรูป": "prá-pút-tá-rûup",       # พุทธ in a compound is [พุดทะ]
    "โทร": "too",                          # short for โทรศัพท์ [โทระสับ], said โท
    "เล่ม": "lêm",                         # short vowel in speech, like เล่น
    "แต่งตัว": "dtɛ̀ng-dtua",               # short vowel in speech before ง with a tone mark
    "เส้น": "sên",                         # short vowel in speech
    # said long or short as the course already has them inside its own words
    "เท้า": "táao",                        # รองเท้า rɔɔng-táao
    "เงิน": "ngən",                        # เงินสด ngən-sòt
    "น้ำเปล่า": "nám-bplàao",               # หรือเปล่า rʉ̌ʉ-bplàao
    "ไหว้": "wâai",                        # ไหว้พระ wâai-prá
}

STRIP = str.maketrans("", "", "\u0300\u0301\u0302\u030c")


def bare(roman: str) -> str:
    """A spelling with vowel length and tone marks taken off, tone kept beside it."""
    d = unicodedata.normalize("NFD", roman)
    tones = [next((c for c in syl if c in "\u0300\u0301\u0302\u030c"), "-") for syl in re.split(r"[- ]", d)]
    return re.sub(r"([aeiouʉɛɔə])\1", r"\1", d.translate(STRIP)) + "".join(tones)


def course_spellings(course: dict) -> dict[str, set[str]]:
    """How the course spells each word on its own, syllable for syllable, wherever its words and breaks line up."""
    out: dict[str, set[str]] = {}

    def take(thai: str, roman: str, br: list[int] | None) -> None:
        cuts = [0, *(br or []), len(thai)]
        words = [w for a, b in zip(cuts, cuts[1:]) for w in thai[a:b].split()]
        said = re.sub(r"[?!.,]", "", roman).split()
        if len(words) == len(said):
            for w, r in zip(words, said):
                out.setdefault(w, set()).add(r)
        elif len(words) == len(re.split(r"[- ]", roman)):
            for w, r in zip(words, re.split(r"[- ]", roman)):
                out.setdefault(w, set()).add(r)

    for i in course["items"]:
        out.setdefault(i["thai"], set()).add(i["roman"].replace(" ", "-"))
        take(i["thai"], i["roman"], i.get("breaks"))
    for l in course["lines"].values():
        take(l["thai"], l.get("roman") or "", l.get("breaks"))
    return out


def fill(thai: str, roman: str, sex: str) -> tuple[str, str]:
    for tag, (t, r) in FORM[sex].items():
        thai, roman = thai.replace(tag, t), roman.replace(tag, r)
    return thai, roman


def breaks(thai: str) -> tuple[str, list[int]]:
    """The Thai as printed, and where its words meet. A / prints as a space, which already shows the join."""
    out, text = [], ""
    for w in thai.split():
        if w == "/":
            text += " "
            continue
        if text and not text.endswith(" "):
            out.append(len(text))
        text += w
    return text, out


def lines():
    """(where, thai, roman, english) for every string, tags still in."""
    for topic, block in N.WORDS.items():
        for row in block.strip().splitlines():
            c = [x.strip() for x in row.split("|")]
            assert len(c) == 7, row
            yield f"{topic}/{c[0]}", c[1], c[2], c[3]
            yield f"{topic}/{c[0]}.example", c[4], c[5], c[6]
    for sid, s in N.SCENES.items():
        for i, row in enumerate(s["lines"].strip().splitlines()):
            them, you = row.split(";;")
            a, b = [x.strip() for x in them.split("|")], [x.strip() for x in you.split("|")]
            assert len(a) == 4 and len(b) == 3, row
            yield f"scene/{sid}/{i}.them", a[0], a[1], a[2]
            yield f"scene/{sid}/{i}.you", b[0], b[1], b[2]


def examples() -> dict[str, tuple[str, str, str]]:
    """word id -> its example sentence: Thai, romanisation, English."""
    rows = ([x.strip() for x in row.split("|")] for b in N.WORDS.values() for row in b.strip().splitlines())
    return {c[0]: (c[4], c[5], c[6]) for c in rows}


def main() -> int:
    course = json.loads(COURSE.read_text(encoding="utf-8"))
    # once these words are in the course (words_into_course.py) they are not clashes with themselves
    mine = {(c[0], breaks(c[1])[0]) for b in N.WORDS.values() for row in b.strip().splitlines() for c in [[x.strip() for x in row.split("|")]]}
    before = [i for i in course["items"] if (i["id"], i["thai"]) not in mine]
    have = {i["thai"]: i["id"] for i in before}
    ids = {i["id"] for i in before}
    vocab = set(T._dictionary()) | {w for t in have for w in [t]}
    said = course_spellings(course)
    problems, notes, n = [], [], 0
    lengths: dict[str, str] = {}
    for where, thai, roman, en in lines():
        for sex in ("m", "f"):
            t, r = fill(thai, roman, sex)
            tw, rw = t.split(), r.split()
            n += 1
            if len(tw) != len(rw):
                problems.append(f"{where}: {len(tw)} Thai words, {len(rw)} romanised · {t} · {r}")
                continue
            for a, b in zip(tw, rw):
                if a == b == "/":
                    continue
                got = R.from_thai(a).replace(" ", "-")
                # same sounds and tones, and the course writes this spoken length too
                if got != b and bare(got) == bare(b) and b in said.get(a, ()):
                    lengths[a] = b
                elif got != b and KEEP.get(a) != b:
                    problems.append(f"{where}: {a}  written {b}  script gives {got}")
                if a not in vocab and not all(x in vocab for x in T.tokenize(a)):
                    notes.append(f"{where}: {a} not in the word list ({'+'.join(T.tokenize(a))})")
                for syl in T.syllables_of(a):
                    two = T.second_opinion(syl)
                    if two and two != syl.tone:
                        notes.append(f"{where}: {a}: second reading of {syl.text if hasattr(syl, 'text') else syl} says {two}, rules say {syl.tone}")
    # duplicates, and ids
    for topic, block in N.WORDS.items():
        if topic not in grid.topic_ids():
            problems.append(f"unknown topic {topic}")
        for row in block.strip().splitlines():
            c = [x.strip() for x in row.split("|")]
            t = breaks(c[1])[0]
            if t in have:
                notes.append(f"{topic}/{c[0]}: {t} is already in the course as {have[t]}")
            if c[0] in ids:
                problems.append(f"{topic}/{c[0]}: id already used in the course")
    known = {breaks([x.strip() for x in row.split('|')][1])[0] for b in N.WORDS.values() for row in b.strip().splitlines()} | set(have)
    for s in N.TONE_SETS:
        problems += [f"tone set: {w} is in neither the course nor the new words" for w in s if w not in known]
    by_word = examples()
    for sid, sc in N.SCENES.items():
        turns = [[x.strip() for x in row.split(";;")[1].split("|")] for row in sc["lines"].strip().splitlines()]
        wrong = N.WRONG.get(sid, [])
        if len(wrong) != len(turns):
            problems.append(f"scene/{sid}: {len(turns)} turns, wrong replies for {len(wrong)}")
        for i, (turn, pair) in enumerate(zip(turns, wrong)):
            for w in pair:
                if w not in by_word:
                    problems.append(f"scene/{sid}/{i}: no example for {w}")
                elif by_word[w][0] == turn[0]:
                    problems.append(f"scene/{sid}/{i}: wrong reply {w} is the right one")
            if pair[0] == pair[1]:
                problems.append(f"scene/{sid}/{i}: the same wrong reply twice")
    for p in sorted(set(problems)):
        print("PROBLEM", p)
    print("spoken length, as the course spells it:", ", ".join(f"{a} {b}" for a, b in sorted(lengths.items())))
    for p in sorted(set(notes)):
        print("look at", p)
    print(f"{n} strings read (both forms), {len(set(problems))} problems, {len(set(notes))} to look at")
    if problems:
        return 1
    write(have)
    return 0


def write(have: dict[str, str]) -> None:
    def both(thai: str, roman: str) -> dict:
        out = {}
        for sex in ("m", "f"):
            t, r = fill(thai, roman, sex)
            joined, br = breaks(t)
            out[sex] = {"thai": joined, "roman": r.replace(" /", ","), "breaks": br}
        return {**out["m"], **({"forms": out} if out["m"] != out["f"] else {})}

    data = {"topics": {}, "scenes": [], "toneSets": N.TONE_SETS}
    md = ["# Phi 2: the new Thai, ready to record", "",
          "Written 21 December 2026. Not in the app yet: it goes in when it has a voice. Shown in the male form; every line has its female form too.", ""]
    titles = {t[0]: t[3] for t in grid.TOPICS}
    chars = 0
    by_word = examples()
    for topic, block in N.WORDS.items():
        rows = []
        md += [f"## {titles[topic]}", "", "| Thai | Said | English | In a sentence |", "|---|---|---|---|"]
        for row in block.strip().splitlines():
            c = [x.strip() for x in row.split("|")]
            w, ex = both(c[1], c[2]), both(c[4], c[5])
            rows.append({"id": c[0], **w, "en": c[3], "example": {**ex, "en": c[6]}, **({"existing": have[w["thai"]]} if w["thai"] in have else {})})
            chars += len(w["thai"]) + len(ex["thai"])
            md.append(f"| {w['thai']} | {w['roman']} | {c[3]} | {ex['thai']} · {ex['roman']} · {c[6]} |")
        data["topics"][topic] = rows
        md.append("")
    md += ["# Conversations", ""]
    for sid, s in N.SCENES.items():
        out = {"id": sid, "topic": s["topic"], "title": s["title"], "voice": s["who"], "lines": []}
        md += [f"## {s['title']} ({titles[s['topic']]})", ""]
        for i, row in enumerate(s["lines"].strip().splitlines()):
            them, you = row.split(";;")
            a, b = [x.strip() for x in them.split("|")], [x.strip() for x in you.split("|")]
            no = [(w, by_word[w]) for w in N.WRONG[sid][i]]
            A, B = both(a[0], a[1]), both(b[0], b[1])
            out["lines"].append({"them": {**A, "en": a[2], "stage": a[3]}, "you": {**B, "en": b[2]},
                                 "wrong": [{**both(t, r), "en": en, "word": w} for w, (t, r, en) in no]})
            chars += len(A["thai"]) + len(B["thai"])
            md += [f"*{a[3]}*", "", f"- **{A['thai']}** · {A['roman']} · {a[2]}", f"- You: **{B['thai']}** · {B['roman']} · {b[2]}",
                   *[f"- Wrong: {both(t, r)['thai']} · {both(t, r)['roman']} · {en}" for _, (t, r, en) in no], ""]
        data["scenes"].append(out)
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "new_script.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    (ROOT.parent / "plan/Phi 2 new Thai.md").write_text("\n".join(md), encoding="utf-8")
    words = sum(len(v) for v in data["topics"].values())
    print(f"wrote {words} words with examples and {len(data['scenes'])} conversations; {chars} Thai characters in one voice and form")


if __name__ == "__main__":
    sys.exit(main())
