"""Record the approved list (phi2/recording_list.py) with the course's own recorder and checks, and nothing else.

Every clip goes to app/public/audio in the course's own layout, normal speed only (the app slows a clip with its pitch kept).
Resumable: a clip that is recorded and passed is never paid for again. The ledger's cap stops the run.

    python -m phi2.record list      # what would be recorded, no calls
    python -m phi2.record run       # record, check, up to five takes of a clip that fails
    python -m phi2.record listen    # the clock clips again, written out in Thai words by the second listener (digits hide the wording)
    python -m phi2.record even      # bring every passed clip to the course's audio standard (silence, loudness)
"""

from __future__ import annotations

import json
import shutil
import sys
from collections import Counter

from phi_pipeline import config
from phi_pipeline.audio import check as chk, pitch, run as ar, stt_check, texts as tx, tts

from . import recording_list as L

STATE = L.ROOT / "work/phi2/audio"
PUBLIC = L.ROOT.parent / "app/public"
FOUR = ["f1", "f2", "m1", "m2"]
# who speaks the other side of each conversation: the street's own voices, chosen for the part
SPEAKER = {"seven-eleven-toastie": "fah", "massage-one-hour": "mai", "sim-seven-days": "ploy", "baht-bus": "ton", "scooter-hire": "lek",
           "temple-visit": "nok", "wrong-order": "nok", "which-day": "ploy"}
CLOCK_IDS = {"3 a.m.": "3", "6 a.m.": "6", "9 a.m.": "9", "11 a.m.": "11", "noon": "12", "1 p.m.": "13", "3 p.m.": "15", "5 p.m.": "17", "6 p.m.": "18",
             "10 p.m.": "22", "11 p.m.": "23", "midnight": "0", "2:30 a.m.": "2-30", "8:30 a.m.": "8-30", "12:30 p.m.": "12-30", "2:30 p.m.": "14-30",
             "5:30 p.m.": "17-30", "8:30 p.m.": "20-30"}


def have() -> dict[tuple[str, str], str]:
    """What the course already says in each voice: (voice, text) -> file."""
    course = json.loads(L.COURSE.read_text(encoding="utf-8"))
    out: dict[tuple[str, str], str] = {}
    for x in course["lines"].values():
        for k, v in (x.get("audio") or {}).items():
            if v and k[:2] in FOUR and k.endswith(".normal"):
                out.setdefault((k[:2], L.norm(x["thai"])), v)
    for i in course["items"]:
        for k, v in i["media"]["audio"].items():
            if v and k[:2] in FOUR and k.endswith(".normal"):
                out.setdefault((k[:2], L.norm(i["thai"])), v)
    return out


def units() -> list[tuple[str, str, dict, list[str]]]:
    """(kind, owner, said, voices) for everything on the list, repeats still in, in the order they are taught."""
    d = json.loads(L.SCRIPT.read_text(encoding="utf-8"))
    out: list[tuple[str, str, dict, list[str]]] = []
    for words in d["topics"].values():
        for w in words:
            out.append(("item", w["id"], w, FOUR))
            out.append(("example", f"example.{w['id']}", w["example"], ["f1", "m1"]))
    for s in d["scenes"]:
        for n, l in enumerate(s["lines"]):
            out.append(("line", f"{s['id']}.them.{n}", l["them"], [SPEAKER[s["id"]]]))
            out.append(("line", f"{s['id']}.you.{n}", l["you"], ["f1", "m1"]))
    for thai, roman, en in L.HOURS + L.HALVES:
        out.append(("line", f"clock.{CLOCK_IDS[en]}", {"thai": thai, "roman": roman}, ["f1", "m1"]))
    for thai, en in L.NUMBERS:
        out.append(("item", f"n{en.replace(',', '')}", {"thai": thai, "roman": L.roman(thai)}, FOUR))
    for thai, en in L.PRICES:
        out.append(("line", f"price.{en.replace(',', '')}", {"thai": thai, "roman": L.roman(thai)}, ["f1", "m1"]))
    return out


def texts() -> tuple[list[tx.AudioText], dict[str, dict[str, str]]]:
    """The texts to record, and for every owner the file each voice's line lives in (new or already in the course)."""
    old = have()
    seen: dict[tuple[str, str], str] = {}
    out, files = [], {}
    for kind, owner, x, voices in units():
        by: dict[str, tuple[dict, list[str]]] = {}
        for v in voices:
            said = x["forms"][v[0]] if "forms" in x else x
            k = (v, L.norm(said["thai"]))
            if k in old or k in seen:
                files.setdefault(owner, {})[v] = old.get(k) or seen[k]
                continue
            g = v[0] if "forms" in x else ""
            by.setdefault(g, (said, []))[1].append(v)
            t = tx.AudioText(kind, owner, said["thai"], None, [v], owner)
            seen[k] = files.setdefault(owner, {})[v] = f"{t.dir}/{v}.normal.ogg"
        for g, (said, vs) in by.items():
            out.append(tx.AudioText(kind, owner, said["thai"], tx.roman_tones(said["roman"]) or None, vs, owner, group=g))
    return out, files


def clips(ts: list[tx.AudioText], cfg: dict) -> dict[str, list[tx.Clip]]:
    return {t.key: [c for c in tx.clips_for(t, cfg) if c.speed == "normal"] for t in ts}


def run() -> None:
    from run import providers_for

    pr = providers_for(False)
    if (STATE / "evened").exists():  # the files have changed since they were checked, so every one would be transcribed and paid for again
        raise SystemExit("this list is recorded, checked and evened; use phi2.retake_one for a single clip")
    cfg = tx.load_voices(False, L.ROOT / "voices.json")
    ts, files = texts()
    cm = clips(ts, cfg)
    every = [c for cs in cm.values() for c in cs]
    STATE.mkdir(parents=True, exist_ok=True)
    for f in ("profiles.json", "tone_model.json"):
        if not (STATE / f).exists():
            shutil.copy2(L.ROOT / "work/audio" / f, STATE / f)
    p = ar.Paths(PUBLIC, L.COURSE, L.COURSE, STATE, L.ROOT / "voices.json", L.ROOT / "work/voices")
    man, cache = tts.Manifest(STATE / "manifest.json"), chk.Cache(STATE / "analysis.json")
    for c in every:  # never write over a clip the course has
        if (PUBLIC / c.rel).exists() and not man.get(c.rel):
            raise SystemExit(f"already there and not ours: {c.rel}")
    if config.budget_usd() != 62:  # what the owner approved on 22 Dec 2026
        raise SystemExit(f"cap is {config.budget_usd()}, not 62")
    print(f"start: {pr.ledger.summary()}", flush=True)
    todo, verdict = every, {}
    for attempt in range(5):
        # a take already made at this attempt is kept, so a stopped run carries on where it was
        made = tts.generate(pr.speech, todo, PUBLIC, man, stage="phi2-audio", workers=2, attempt=attempt)
        print(f"take {attempt + 1}: {Counter(r.status for r in made)} {[r.error for r in made if r.error][:3]}", flush=True)
        if any(r.status == "budget" for r in made):
            break
        an = ar._analyse_all(pr, every, p, cache, 2, True)
        model, prof = pitch.load_model(STATE / "tone_model.json"), ar._profiles(every, an, p)
        by_voice: dict[str, list] = {}
        for c in every:
            if c.rel in an:
                by_voice.setdefault(c.voice, []).append(an[c.rel].entry.get("mos"))
        med = {v: chk.voice_mos_median(x) for v, x in by_voice.items()}
        verdict = {}
        for t in ts:
            verdict.update(ar.evaluate(t, cm[t.key], an, man, prof, model, med)["per"])
        for c in every:  # both listeners write พันห้าร้อย as 1,500, which the comparison only reads as หนึ่งพันห้าร้อย
            r = verdict[c.rel]
            if r["why"] == ["stt"] and c.text.thai.startswith("พัน") and stt_check.compare("หนึ่ง" + c.text.thai, r["heard"] or "", "line")["stt"] == "pass":
                r.update(ok=True, why=[], verdict="short-form")
        todo = [c for c in every if not verdict[c.rel]["ok"]]
        print(f"  {len(every) - len(todo)} of {len(every)} pass; why not: {Counter(w for c in todo for w in verdict[c.rel]['why'])}", flush=True)
        print(f"  {pr.ledger.summary()}", flush=True)
        text = {c.rel: c.text.thai for c in every}
        (STATE / "report.json").write_text(json.dumps({"clips": {k: {"thai": text[k], **v} for k, v in verdict.items()}, "files": files},
                                                      ensure_ascii=False, indent=1, default=str), encoding="utf-8")
        if not todo:
            break
    for c in todo:
        r = verdict.get(c.rel, {})
        print("FAIL", c.rel, c.text.thai, r.get("why"), r.get("heard"), "/", r.get("heard2"))


def listen() -> None:
    from concurrent.futures import ThreadPoolExecutor

    from phi_pipeline.providers.base import Audio
    from run import providers_for

    pr = providers_for(False)
    ts, _ = texts()
    rels = [(c.rel, c.text.thai) for cs in clips([t for t in ts if t.owner.startswith("clock.")], tx.load_voices(False, L.ROOT / "voices.json")).values() for c in cs]

    def one(x: tuple[str, str]) -> tuple[str, str, str]:
        return (*x, pr.speech.stt_second(stage="phi2-listen", audio=Audio((PUBLIC / x[0]).read_bytes(), "audio/ogg", 2.0, "", "")).text)

    first = one(rels[0])  # makes the one client before the threads share it
    with ThreadPoolExecutor(3) as ex:
        res = [first, *ex.map(one, rels[1:])]
    for rel, want, got in res:
        print("same" if L.norm(want) == L.norm(got) else "DIFF", rel, want, "|", got)
    print(sum(L.norm(w) == L.norm(g) for _, w, g in res), "of", len(res), pr.ledger.summary())


def even() -> None:
    import audio_standard as std

    rep = json.loads((STATE / "report.json").read_text(encoding="utf-8"))
    rels = [k for k, v in rep["clips"].items() if v["ok"]]
    print("before:", std.summary(std.measure_all(rels)))
    from concurrent.futures import ThreadPoolExecutor

    with ThreadPoolExecutor(6) as ex:
        res = list(ex.map(std.even_one, rels))
    print("problems:", [r for r in res if r[1] != "ok"])
    (STATE / "evened").write_text("done")
    ms = std.measure_all(rels)
    print("after: ", std.summary(ms))
    for m in ms:
        if not std.on_standard(m):
            print("  off:", m["rel"], {k: round(v, 3) if isinstance(v, float) else v for k, v in m.items() if k != "rel"})


def show() -> None:
    ts, files = texts()
    cm = clips(ts, tx.load_voices(False, L.ROOT / "voices.json"))
    every = [c for cs in cm.values() for c in cs]
    rels = [c.rel for c in every]
    chars = sum(len(c.text.thai) for c in every)
    print(f"{len(every)} clips, {len(set(rels))} files, {chars} characters, voices {dict(Counter(c.slot for c in every))}")
    print("on disk already:", sum((PUBLIC / r).exists() for r in rels), "| no tones:", [t.owner for t in ts if not t.tones][:5])
    print("a woman's voice on a man's words, or the other way:",
          [(c.rel, c.text.thai) for c in every if (s := tx.text_sex(c.text.thai)) and s != tx.slot_sex({}, c.slot)])
    print("cap:", config.budget_usd())


if __name__ == "__main__":
    {"list": show, "run": run, "listen": listen, "even": even}[sys.argv[1]]()
