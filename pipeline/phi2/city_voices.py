"""Every line the city still needs a voice for: the three shops and the two nights. Records nothing, sends nothing.

    python -m phi2.city_voices      # writes plan/Voices still to record.md and work/city-voices.json
"""
from __future__ import annotations

import collections
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "pipeline/work"
END = {"m": ("ครับ", "ครับ", "kráp", "kráp"), "f": ("ค่ะ", "คะ", "kâ", "ká")}
NAMES = {"shy": "the shy one", "bold": "the bold one", "jonas": "Björn", "kaew": "Kaew", "fern": "Fern"}


def said(text: str, sex: str, roman: bool = False) -> str:
    k, q, rk, rq = END[sex]
    return re.sub(r"\s+", " ", text.replace("{k}", rk if roman else k).replace("{q}", rq if roman else q)).strip()


def shops() -> dict:
    out = WORK / "shop_lines.mjs"
    subprocess.run(["node", str(ROOT / "app/node_modules/rolldown/bin/cli.mjs"), str(ROOT / "pipeline/phi2/shop_lines.ts"), "--platform", "node", "--format", "esm", "-o", str(out)], check=True, capture_output=True)
    return json.loads(subprocess.run(["node", str(out)], check=True, capture_output=True, encoding="utf-8").stdout)


def main() -> None:
    rows: dict[tuple[str, str], dict] = {}

    def add(voice: str, sex: str, thai: str, roman: str, en: str, where: str) -> None:
        if not re.search(r"[\u0e00-\u0e7f]", thai):
            return
        t = said(thai, sex)
        r = rows.setdefault((voice, t), dict(voice=voice, thai=t, roman=said(roman, sex, True), en=en, where=[], chars=len(t)))
        if where not in r["where"]:
            r["where"].append(where)

    s = shops()
    for sex in "mf":
        for l in s["theirs"]:
            add(f"shop staff, {'a man' if sex == 'm' else 'a woman'}", sex, *l["line"], l["shop"])
        for l in s["yours"]:
            add(f"you, {'a man' if sex == 'm' else 'a woman'}", sex, *l["line"], l["shop"])
    d = json.load(open(ROOT / "app/src/night/story/two-nights.json", encoding="utf-8"))
    unknown = collections.Counter()

    def theirs(who: str, o: dict, where: str) -> None:
        if who in ("shy", "bold"):
            for sex in "mf":
                add(f"{NAMES[who]}, {'a man' if sex == 'm' else 'a woman'}", sex, o["thai"], o["roman"], o["en"], where)
        elif who == "jonas":
            add(NAMES[who], "m", o["thai"], o["roman"], o["en"], where)
        elif who in ("kaew", "fern"):
            add(NAMES[who], "f", o["thai"], o["roman"], o["en"], where)
        else:
            unknown[who] += 1
            for sex in "mf":
                add(f"others ({who}), {'a man' if sex == 'm' else 'a woman'}", sex, o["thai"], o["roman"], o["en"], where)

    def mine(o: dict, where: str) -> None:
        for sex in "mf":
            add(f"you, {'a man' if sex == 'm' else 'a woman'}", sex, o["thai"], o["roman"], o["en"], where)

    for sc in d["scenes"]:
        for st in sc["steps"]:
            if st["do"] == "say" and st.get("thai"):
                theirs(st.get("who", "?"), st, sc["title"])
            for o in st.get("options", []):
                if o.get("thai"):
                    mine(o, sc["title"])
    out = list(rows.values())
    json.dump(out, open(WORK / "city-voices.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    by = collections.defaultdict(list)
    for r in out:
        by[r["voice"]].append(r)
    n, c = len(out), sum(r["chars"] for r in out)
    L = ["# Voices still to record: the shops and the two nights", "",
         "Nothing here is recorded yet. Made by `pipeline/phi2/city_voices.py` from the app's own lines, so it is always exact.", "",
         f"**{n} recordings, {c:,} characters for one take each.** Three takes each, to keep the best one: {3 * c:,}. "
         "The phone messages are read, not heard, so they are not in here.", "", "| Voice | Lines | Characters |", "|---|---|---|"]
    order = sorted(by, key=lambda v: (not v.startswith("you"), not v.startswith("shop"), v))
    L += [f"| {v} | {len(by[v])} | {sum(r['chars'] for r in by[v]):,} |" for v in order]
    for v in order:
        L += ["", f"## {v[0].upper() + v[1:]}", "", "| Thai | How it sounds | Meaning | Where |", "|---|---|---|---|"]
        L += [f"| {r['thai']} | {r['roman']} | {r['en']} | {', '.join(r['where'])} |" for r in by[v]]
    (ROOT / "plan/Voices still to record.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    print(n, "recordings", c, "characters"); print({v: len(by[v]) for v in order}); print("not a named person:", dict(unknown))


if __name__ == "__main__":
    main()
