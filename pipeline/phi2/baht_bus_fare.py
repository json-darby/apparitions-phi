"""The baht bus costs twenty baht now, not ten: three new clips under new names (a device keeps a clip it has), then the words.

    python -m phi2.baht_bus_fare record   # three clips, each heard back by both listeners, then to the audio standard
    python -m phi2.baht_bus_fare write    # the conversation in the script and the course
"""

from __future__ import annotations

import json
import sys

from phi_pipeline.audio import run as ar, stt_check, texts as tx, tts
from phi_pipeline.providers.base import Audio

from . import recording_list as L
from .record import PUBLIC, STATE

DRIVER = ("คนละยี่สิบบาทครับ", "kon lá yîi-sìp bàat kráp", [2, 4, 10, 13])
PAY = {"m": ("นี่ยี่สิบบาท ขอบคุณครับ", "nîi yîi-sìp bàat, kɔ̀ɔp-kun kráp"), "f": ("นี่ยี่สิบบาท ขอบคุณค่ะ", "nîi yîi-sìp bàat, kɔ̀ɔp-kun kâ")}
PAY_BREAKS = [3, 9, 19]


def wanted() -> list[tx.Clip]:
    cfg = tx.load_voices(False, L.ROOT / "voices.json")
    ts = [tx.AudioText("line", "baht-bus.fare20", DRIVER[0], tx.roman_tones(DRIVER[1]), ["ton"], "baht-bus.fare20"),
          tx.AudioText("line", "baht-bus.pay20", PAY["m"][0], tx.roman_tones(PAY["m"][1]), ["m1"], "baht-bus.pay20", group="m"),
          tx.AudioText("line", "baht-bus.pay20", PAY["f"][0], tx.roman_tones(PAY["f"][1]), ["f1"], "baht-bus.pay20", group="f")]
    return [c for t in ts for c in tx.clips_for(t, cfg) if c.speed == "normal"]


def record() -> None:
    import audio_standard as std
    from run import providers_for

    pr = providers_for(False)
    print(pr.ledger.summary())
    man = tts.Manifest(STATE / "manifest.json")
    cs = wanted()
    assert len(cs) == 3, cs
    for c in cs:
        assert man.get(c.rel) or not (PUBLIC / c.rel).exists(), c.rel
        for attempt in range(4):
            tts.make_one(pr.speech, c, PUBLIC, man, stage="phi2-fare", attempt=attempt, force=True)
            a = Audio((PUBLIC / c.rel).read_bytes(), "audio/ogg", 2.0, c.voice, "")
            one, two = (f(stage="phi2-fare", audio=a).text for f in (pr.speech.stt, pr.speech.stt_second))
            m = man.get(c.rel)
            ok = all(stt_check.compare(c.text.thai, h, "line")["stt"] == "pass" for h in (one, two)) and m["clipping"] == m["truncation"] == "pass"
            print(c.rel, c.text.thai, "|", one, "/", two, "OK" if ok else "again")
            if ok:
                break
        else:
            raise SystemExit("no take passed")
        print("  ", std.even_one(c.rel), std.on_standard(std.measure_one(c.rel)))
    man.save()
    print(pr.ledger.summary())


def write() -> None:
    from phi_pipeline import pack

    course = json.loads(L.COURSE.read_text(encoding="utf-8"))
    form = {k: {"thai": t, "roman": r, "breaks": PAY_BREAKS, "tones": tx.roman_tones(r)} for k, (t, r) in PAY.items()}
    for t, r, br in ((*DRIVER,), *((*PAY[k], PAY_BREAKS) for k in PAY)):
        print([t[a:b] for a, b in zip([0, *br], [*br, len(t)])], tx.roman_tones(r))
    says = {"thai": DRIVER[0], "roman": DRIVER[1], "breaks": DRIVER[2], "en": "Twenty baht each."}
    pays = {"thai": PAY["m"][0], "roman": PAY["m"][1], "breaks": PAY_BREAKS, "en": "Here's twenty baht. Thank you."}
    task = next(t for t in course["tasks"] if t["id"] == "baht-bus")
    task["title"] = "Twenty baht to the market"
    l3, l4 = task["nodes"]["l3"], task["nodes"]["l4"]
    swap = lambda xs: ["n20" if x == "n10" else x for x in xs]
    l3.update(says, items=swap(l3["items"]), heard=swap(l3["heard"]), tones=tx.roman_tones(DRIVER[1]))
    for o in l3["options"]:
        if o.get("feedback"):
            o["feedback"] = o["feedback"].replace("Ten baht each", "Twenty baht each")
    o = next(o for o in l4["options"] if o["correct"])
    o.update(pays, items=swap(o["items"]), tones=form["m"]["tones"], forms=form)
    course["lines"]["baht-bus.l3"].update(says, audio={"ton.normal": "audio/lines/baht-bus.fare20/ton.normal.ogg"})
    course["lines"]["baht-bus.l4.1"].update(pays, forms=form, audio={f"{v}.normal": f"audio/lines/baht-bus.pay20/{v}.normal.ogg" for v in ("f1", "m1")})
    for x in ("baht-bus.l3", "baht-bus.l4.1"):
        for rel in course["lines"][x]["audio"].values():
            assert (PUBLIC / rel).exists(), rel
    said = json.dumps(task, ensure_ascii=False)
    print("ten left:", said.count("สิบบาท") - said.count("ยี่สิบบาท"))
    pack.save_course(course)
    print("written", course["version"])


if __name__ == "__main__":
    {"record": record, "write": write}[sys.argv[1]]()
