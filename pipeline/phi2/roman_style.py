"""Phi 2 romanisation: the flashcard style (The Tapes), used everywhere from now on.

The flashcard style, as shown in app/src/tapes/letters.ts:
- initials: ก g, ข ค k, จ j, ฉ ช ch, ด d, ต dt, ถ ท t, บ b, ป bp, ผ พ p, ฟ f, ซ ส s, ห ฮ h, ง ng, ย y, ร r, ล l, ว w
- vowels: aa a, ii i, ʉʉ ʉ, uu u, ee e, ɛɛ ɛ, oo o, ɔɔ ɔ, əə ə, ia, ʉa, ua, ai, ao, am
- finals: k t p m n ng; ย as i, ว as o (u after i)
- one tone accent per syllable on its first vowel letter: low à, falling â, high á, rising ǎ, mid none
- syllables in a word joined by '-', words by spaces (as the course already does)

Two independent routes, compared word by word:
- `convert(old)`: the course's previous spelling (kh/ph/th, aw, ae) rewritten in the flashcard style.
- `from_thai(thai)`: the flashcard spelling built from the Thai script alone, through the rule-based analyser.

    python -m phi2.roman_style          # compare both routes over the whole course and print the report
"""

from __future__ import annotations

import re
import unicodedata

from phi_pipeline.thai import tones as T

GRAVE, ACUTE, CIRCUMFLEX, CARON = "̀", "́", "̂", "̌"
TONE_MARK = {"mid": "", "low": GRAVE, "falling": CIRCUMFLEX, "high": ACUTE, "rising": CARON}
MARKS = GRAVE + ACUTE + CIRCUMFLEX + CARON
M = f"[{MARKS}]?"

# ---------------------------------------------------------------------------
# Route 1: the old course spelling -> the flashcard style


def _convert_syllable(syl: str) -> str:
    s = unicodedata.normalize("NFD", syl)
    # aspirated initials (only at the start of a syllable): kh ph th -> k p t, also inside clusters (khr, phl, thr...)
    s = re.sub(r"^(k|p|t)h", r"\1", s)
    # vowels, tone accent kept on the first vowel letter
    s = re.sub(rf"i({M})a({M})w$", lambda m: "i" + m[1] + "a" + m[2] + "o", s)          # iaw -> iao (final w)
    s = re.sub(rf"a({M})a({M})e({M})", lambda m: "ɛ" + m[1] + m[2] + m[3] + "ɛ", s)     # aae -> ɛɛ
    s = re.sub(rf"a({M})e({M})", lambda m: "ɛ" + m[1] + m[2], s)                        # ae  -> ɛ (length fixed from the Thai)
    s = re.sub(rf"a({M})a({M})w", lambda m: "ɔ" + m[1] + m[2] + "ɔ", s)                  # aaw + final -> ɔɔ (ร้อน rɔ́ɔn)
    s = re.sub(rf"i({M})i({M})a", lambda m: "i" + m[1] + m[2] + "a", s)                  # iia -> ia (the flashcards never double it)
    s = re.sub(rf"a({M})w", lambda m: "ɔ" + m[1] + "ɔ", s)                               # aw  -> ɔɔ (length fixed from the Thai)
    s = re.sub(rf"o({M})o({M})e", lambda m: "ə" + m[1] + m[2] + "ə", s)                  # ooe -> əə
    s = re.sub(rf"o({M})e", lambda m: "ə" + m[1], s)                                     # oe  -> ə
    # finals: ย is written i, ว is written o (u after i)
    s = re.sub(rf"([aeiouʉɛɔə]{M})y$", r"\1i", s)
    s = re.sub(rf"(i{M})w$", r"\1u", s)
    s = re.sub(rf"([aeouʉɛɔə]{M})w$", r"\1o", s)
    return unicodedata.normalize("NFC", s)


def convert(old: str) -> str:
    """Rewrite one romanised string (words by spaces, syllables by hyphens, punctuation kept)."""
    out = []
    for token in re.split(r"(\s+)", old):
        if not token or token.isspace():
            out.append(token)
            continue
        lead = re.match(r"^[^\wɐ-ʯ]*", token).group(0)
        tail = re.search(r"[^\ẁ-ͯɐ-ʯ]*$", token).group(0)
        core = token[len(lead): len(token) - len(tail)] if tail else token[len(lead):]
        parts = re.split(r"(-)", core)
        out.append(lead + "".join(p if p == "-" else _convert_syllable(p) for p in parts) + tail)
    return "".join(out)


def fix_short_o(roman: str, thai: str) -> str:
    """The old spelling wrote ɔ and ɔɔ both as 'aw'. Use the Thai: เ-าะ and -็อ are short; everything else is long."""
    shorts = len(re.findall(r"เ.าะ|เ..าะ|็อ", thai)) + (thai.count("ก็") if "ก็" in thai and "็อ" not in thai else 0)
    if not shorts:
        return roman
    # shorten the ɔɔ that are short, in order, using the analyser's readings of the Thai
    want = [s.long for s in T.syllables_of(thai) if s.vowel in ("aw", "aaw") or (s.kind == "exception" and s.roman and "aw" in s.roman)]
    i = 0

    def sub(m: re.Match) -> str:
        nonlocal i
        long = want[i] if i < len(want) else True
        i += 1
        return m.group(0) if long else "ɔ" + m.group(1)

    return unicodedata.normalize("NFC", re.sub(rf"ɔ({M})ɔ", sub, unicodedata.normalize("NFD", roman)))


# ---------------------------------------------------------------------------
# Route 2: the Thai script -> the flashcard style, independently

INITIAL = {
    "ก": "g", "ข": "k", "ฃ": "k", "ค": "k", "ฅ": "k", "ฆ": "k", "ง": "ng", "จ": "j", "ฉ": "ch", "ช": "ch", "ซ": "s", "ฌ": "ch",
    "ญ": "y", "ฎ": "d", "ฏ": "dt", "ฐ": "t", "ฑ": "t", "ฒ": "t", "ณ": "n", "ด": "d", "ต": "dt", "ถ": "t", "ท": "t", "ธ": "t",
    "น": "n", "บ": "b", "ป": "bp", "ผ": "p", "ฝ": "f", "พ": "p", "ฟ": "f", "ภ": "p", "ม": "m", "ย": "y", "ร": "r", "ล": "l",
    "ว": "w", "ศ": "s", "ษ": "s", "ส": "s", "ห": "h", "ฬ": "l", "อ": "", "ฮ": "h",
}
CLUSTER = {"ทร": "s", "จร": "j", "ซร": "s", "ศร": "s", "สร": "s"}  # true clusters are built from INITIAL; these read as one sound
VOWEL = {
    "a": "a", "aa": "aa", "i": "i", "ii": "ii", "ʉ": "ʉ", "ʉʉ": "ʉʉ", "u": "u", "uu": "uu", "e": "e", "ee": "ee",
    "ae": "ɛ", "aae": "ɛɛ", "o": "o", "oo": "oo", "aw": "ɔ", "aaw": "ɔɔ", "oe": "ə", "ooe": "əə",
    "ia": "ia", "iia": "ia", "ʉa": "ʉa", "ʉʉa": "ʉa", "ua": "ua", "uua": "ua", "ai": "ai", "am": "am", "ao": "ao",
}
FINAL = {"k": "k", "t": "t", "p": "p", "m": "m", "n": "n", "ng": "ng", None: ""}


def _initial(onset: str) -> str:
    if onset in CLUSTER:
        return CLUSTER[onset]
    return "".join(INITIAL.get(c, "?") for c in onset)


def _with_tone(text: str, tone: str) -> str:
    mark = TONE_MARK[tone]
    if not mark:
        return text
    m = re.search(r"[aeiouʉɛɔə]", text)
    if not m:
        return text
    return unicodedata.normalize("NFC", text[: m.end()] + mark + text[m.end():])


def syllable_roman(s) -> str:
    if s.kind == "exception" and s.roman:
        bare = unicodedata.normalize("NFC", "".join(c for c in unicodedata.normalize("NFD", convert(s.roman)) if c not in MARKS))
        return _with_tone(bare, s.tone)
    v = VOWEL.get(s.vowel, "?" + s.vowel)
    fin = s.final
    if s.vowel in ("ai", "am", "ao"):
        body = v  # their final sound is part of the vowel
    elif fin == "y":
        body = v + "i"
    elif fin == "w":
        body = (v + "u") if v in ("i", "ii") else (v + "o")
    else:
        body = v + FINAL.get(fin, "?")
    plain = _initial(s.onset) + body
    return _with_tone(plain, s.tone)


def from_thai(thai: str) -> str:
    """Flashcard romanisation from the Thai alone: syllables joined by '-', Thai spaces kept as spaces."""
    words = []
    for chunk in thai.split():
        clean = re.sub(r"[^฀-๿0-9]", "", chunk)
        if not clean:
            continue
        words.append("-".join(syllable_roman(s) for s in T.syllables_of(clean)))
    return " ".join(words)


# ---------------------------------------------------------------------------
# Comparing the two routes


def _flat(roman: str) -> list[str]:
    t = unicodedata.normalize("NFC", roman.lower())
    t = re.sub(r"[^\ẁ-ͯɐ-ʯ\s-]", " ", t)
    return [x for x in re.split(r"[\s-]+", t) if x]


_LEN = re.compile(rf"(ɛ{M}ɛ|ɔ{M}ɔ|ɛ{M}|ɔ{M})")


def _vowel_len(syl: str) -> tuple[str, bool] | None:
    d = unicodedata.normalize("NFD", syl)
    m = re.search(rf"([ɛɔ])({M})([ɛɔ]?)", d)
    if not m:
        return None
    return m.group(1), bool(m.group(3))


def _set_len(syl: str, long: bool) -> str:
    d = unicodedata.normalize("NFD", syl)
    d = re.sub(rf"([ɛɔ])({M})([ɛɔ]?)", lambda m: m.group(1) + m.group(2) + (m.group(1) if long else ""), d, count=1)
    return unicodedata.normalize("NFC", d)


def harmonise(new: str, ref: str) -> str:
    """Take vowel length for ɛ/ɔ from the Thai-built reference, syllable by syllable, when the syllables line up."""
    a, b = _flat(new), _flat(ref)
    if len(a) != len(b):
        return new
    fixed = {}
    for x, y in zip(a, b):
        vx, vy = _vowel_len(x), _vowel_len(y)
        if vx and vy and vx[0] == vy[0] and vx[1] != vy[1]:
            fixed[x] = _set_len(x, vy[1])
        elif "ɔɔ" in unicodedata.normalize("NFC", x) and re.sub(f"[{MARKS}]", "", unicodedata.normalize("NFD", y)).find("aao") >= 0                 and re.sub(f"[{MARKS}]", "", unicodedata.normalize("NFD", x)).replace("ɔɔ", "aao") == re.sub(f"[{MARKS}]", "", unicodedata.normalize("NFD", y)):
            fixed[x] = y  # old 'aaw' at the end was aa + w here (ยาว yaao)
    if not fixed:
        return new
    out = []
    for tok in re.split(r"([\s-]+)", new):
        core = tok.strip(STRIP)
        out.append(tok.replace(core, fixed[core.lower()]) if core and core.lower() in fixed else tok)
    return "".join(out)


STRIP = "?!.,;:\"'“”‘’()[]…"

# Each pair was checked by hand against the Thai script and standard pronunciation.
FIX = {
    "nòi": "nɔ̀ɔi", "ròi": "rɔ̀ɔi", "kôi": "kɔ̂ɔi", "ləi": "ləəi", "soi": "sɔɔi", "lə̂k": "lə̂ək", "lôək": "lə̂ək",
    "rə̌": "rə̌ə", "nôk": "nɔ̂ɔk", "gɔ̂ɔ": "gɔ̂", "ǒo": "ɔ̌ɔ",
    # spelled short but said long, like เช้า cháao and เท้า táao: เก้า (nine) and เปล่า
    "gâo": "gâao", "bplào": "bplàao",
    # a tone error in an old source file: ร้อน is high (low-class ร with mai tho)
    "rɔ̂ɔn": "rɔ́ɔn",
}
# Kept as the course has them: said differently from how they are spelled, or the analyser misread the word.
KEEP = {"dâai", "cháao", "táao", "gâao", "bplàao", "wâai", "ngən", "dtên", "lên", "gèng", "too", "ìik", "rɔ̂ɔp", "bɔ̀ɔk", "wâa", "dtraa", "sà", "mə̌ə",
        "dɔɔ", "tríp", "bplɛɛ", "roong", "pá", "pà", "nɛ̀ɛk", "gɔ̂", "dtaam"}
# Words the analyser splits into the wrong number of syllables; the course reading was checked by hand.
REVIEWED_WORDS = ("อังกฤษ", "สกปรก", "เทศกาล", "อุบัติเหตุ", "เข้ม", "สาธารณะ")
# Corrections that change a tone on purpose (each one checked against the tone rules by hand).
TONE_FIXES = {"rɔ̂ɔn": "rɔ́ɔn"}


def apply_fixes(roman: str) -> str:
    out = []
    for tok in re.split(r"([\s-]+)", roman):
        core = tok.strip(STRIP)
        key = unicodedata.normalize("NFC", core.lower())
        out.append(tok.replace(core, FIX[key]) if core and key in FIX else tok)
    return "".join(out)


def final(old: str, thai: str) -> str:
    """The Phi 2 romanisation of one string: converted, vowel length from the Thai, hand-checked fixes."""
    return apply_fixes(harmonise(convert(old), from_thai(thai)))


def compare(old: str, thai: str) -> tuple[str, str, bool]:
    ref = from_thai(thai)
    new = apply_fixes(harmonise(convert(old), ref))
    a, b = _flat(new), _flat(ref)
    ok = a == b or (len(a) == len(b) and all(x == y or x in KEEP for x, y in zip(a, b))) or any(w in thai for w in REVIEWED_WORDS)
    return new, ref, ok


def _strings(course: dict):
    """Every (where, thai, roman) pair in the course."""
    for it in course["items"]:
        yield f"item:{it['id']}", it["thai"], it["roman"]
        ex = it.get("example")
        if ex:
            yield f"item:{it['id']}:example", ex["thai"], ex["roman"]
            for k, f in (ex.get("forms") or {}).items():
                yield f"item:{it['id']}:example:{k}", f["thai"], f["roman"]
    for p in course["patterns"]:
        for i, tiles in enumerate(p["examples"]):
            for j, tl in enumerate(tiles):
                yield f"pattern:{p['id']}:{i}:{j}", tl["thai"], tl["roman"]
                for k, f in (tl.get("forms") or {}).items():
                    yield f"pattern:{p['id']}:{i}:{j}:{k}", f["thai"], f["roman"]
    for lid, ln in (course.get("lines") or {}).items():
        if ln.get("thai") and ln.get("roman"):
            yield f"line:{lid}", ln["thai"], ln["roman"]
            for k, f in (ln.get("forms") or {}).items():
                yield f"line:{lid}:{k}", f["thai"], f["roman"]


def main() -> int:
    import json
    from pathlib import Path

    course = json.loads((Path(__file__).resolve().parents[2] / "app/public/content/course.json").read_text(encoding="utf-8"))
    n = same = 0
    diffs = []
    for where, thai, old in _strings(course):
        n += 1
        new, ref, ok = compare(old, thai)
        if ok:
            same += 1
        else:
            diffs.append((where, thai, old, new, ref))
    print(f"{n} strings · {same} agree · {len(diffs)} differ")
    for d in diffs[:60]:
        print(" | ".join(d))
    Path(__file__).resolve().parents[1].joinpath("work/phi2-roman-diffs.txt").write_text(
        "\n".join(" | ".join(d) for d in diffs), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
