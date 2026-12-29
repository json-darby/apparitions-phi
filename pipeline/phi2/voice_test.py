"""The ElevenLabs voice test: is it steadier than what we have on the words that went wrong? Records nothing until it is told to.

    python -m phi2.voice_test                    # what would be said, and how many characters. Free, no network
    python -m phi2.voice_test voices             # Thai voices in the library, to choose six from. Free, needs the key
    python -m phi2.voice_test record ID ID ...   # the test itself, to pipeline/work/voice-test/. Uses the plan's characters

The key is ELEVENLABS_API_KEY in server/.env.local, put there by the owner. It is read here, sent only to ElevenLabs and never
printed. Nothing from here goes into the app: the owner listens blind first.

Each word is said two ways: from the Thai alone, and with its exact sound written beside it (v4 reads IPA between slashes), three
takes of each, so that a voice that wanders is found out.
"""
from __future__ import annotations

import json
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

from . import recording_list as L
from .record import PUBLIC

API, MODEL, TAKES, CAP = "https://api.elevenlabs.io/v1", "eleven_v4", 3, 12_000
OUT = L.ROOT / "work/voice-test"
# what the owner heard go wrong on 27 December, the rest of the first lesson, then everyday words with a recording we skip
WORDS = ("dog tiger galangal leg rice-field near far shirt white mai-new value-or-fee face horse rice news come mai-not mai-q bpai gin yes "
         "thank-you room sleep doctor n2 n5 n9 n20 how-much khrap kha-statement kha-question softening-particle-na dai").split()
LINES = 8
TONE = {"mid": "˧", "low": "˨˩", "falling": "˥˩", "high": "˦˥", "rising": "˩˩˦"}
START = [("bp", "p"), ("dt", "t"), ("ng", "ŋ"), ("ch", "tɕʰ"), ("k", "kʰ"), ("g", "k"), ("p", "pʰ"), ("t", "tʰ"), ("j", "tɕ"), ("b", "b"), ("d", "d"), ("f", "f"), ("h", "h"), ("l", "l"), ("m", "m"), ("n", "n"), ("r", "r"), ("s", "s"), ("w", "w"), ("y", "j")]
REST = [("ʉʉ", "ɯː"), ("ʉa", "ɯa̯"), ("ʉ", "ɯ"), ("əə", "ɤː"), ("ə", "ɤ"), ("ɛɛ", "ɛː"), ("ɔɔ", "ɔː"), ("aa", "aː"), ("ii", "iː"), ("ia", "ia̯"), ("uu", "uː"), ("ua", "ua̯"), ("ee", "eː"), ("oo", "oː")]


def ipa(roman: str, tones: list[str]) -> str:
    out = []
    for s, tone in zip([x for x in re.split(r"[\s-]+", roman) if x], tones, strict=True):
        s = unicodedata.normalize("NFC", re.sub("[\u0300\u0301\u0302\u030c]", "", unicodedata.normalize("NFD", s)))
        head = ""
        for a, b in START:
            if s.startswith(a): head, s = b, s[len(a):]; break
        if s[:1] in "lrw" and head: head, s = head + s[0], s[1:]
        body = ""
        while s:
            hit = next(((a, b) for a, b in REST if s.startswith(a)), None)
            if hit: body += hit[1]; s = s[len(hit[0]):]; continue
            if s == "ng": body += "ŋ"; break
            body += {"p": "p̚", "t": "t̚", "k": "k̚", "y": "j", "o": "w" if body.endswith(("ː", "a", "e", "i")) else "o", "i": "j" if body else "i"}.get(s[0], s[0]); s = s[1:]
        out.append(head + body + TONE[tone])
    return "/" + ".".join(out) + "/"


def plan() -> list[dict]:
    course = json.load(open(PUBLIC / "content/course.json", encoding="utf-8"))
    items = {i["id"]: i for i in course["items"]}
    rows = [dict(id=w, thai=items[w]["thai"], roman=items[w]["roman"], ipa=ipa(items[w]["roman"], items[w]["tones"])) for w in WORDS]
    said = [k for k, l in course["lines"].items() if (l.get("audio") or {}) and k.startswith(("cafe-chat.", "taxi-meter.")) and k.count(".") == 1][:LINES]
    return rows + [dict(id=k, thai=course["lines"][k]["thai"], roman=course["lines"][k].get("roman", ""), ipa=None) for k in said]


def key() -> str:
    for line in open(L.ROOT.parent / "server/.env.local", encoding="utf-8"):
        if line.startswith("ELEVENLABS_API_KEY="): return line.split("=", 1)[1].strip().strip('"')
    sys.exit("No ELEVENLABS_API_KEY in server/.env.local yet. The owner puts it there.")


def call(path: str, body: dict | None = None) -> bytes:
    req = urllib.request.Request(API + path, data=json.dumps(body).encode() if body else None, headers={"xi-api-key": key(), "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=90) as r: return r.read()
    except urllib.error.HTTPError as e: sys.exit(f"ElevenLabs said {e.code}: {e.read()[:300].decode(errors='replace')}")


def main() -> None:
    rows, what = plan(), (sys.argv[1:] or ["plan"])
    jobs = [(r, way, text, n) for r in rows for way, text in [("thai", r["thai"]), *([("exact", r["ipa"])] if r["ipa"] else [])] for n in range(TAKES)]
    each = sum(len(t) for _, _, t, _ in jobs)
    if what[0] == "voices":
        for sex in ("female", "male"):
            for v in json.loads(call("/shared-voices?" + urllib.parse.urlencode(dict(language="th", gender=sex, page_size=30, sort="usage_character_count_1y"))))["voices"]:
                print(sex, v["voice_id"], v["name"], v.get("age"), v.get("accent"), v.get("preview_url"), sep=" | ")
    elif what[0] == "record":
        voices = what[1:]; assert voices, "which voices?"
        assert each * len(voices) <= CAP, f"{each * len(voices)} characters is over the cap of {CAP}"
        spent = 0
        for v in voices:
            for r, way, text, n in jobs:
                f = OUT / v / f"{r['id']}.{way}.{n}.mp3"
                if f.exists(): continue
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_bytes(call(f"/text-to-speech/{v}?output_format=mp3_44100_128", dict(text=text, model_id=MODEL, language_code="th", seed=1000 + n))); spent += len(text); time.sleep(0.3)
        print("characters used", spent)
    else:
        for r in rows: print(r["id"], r["thai"], r["roman"], r["ipa"] or "", sep=" | ")
        print(len(rows), "things to say;", each, "characters for each voice;", CAP // each, "voices fit under the cap of", CAP)


if __name__ == "__main__":
    main()
