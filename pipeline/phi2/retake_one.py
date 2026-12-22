"""One clip again, until both listeners hear what it should say and it passes the sound checks; then to the audio standard.

    python -m phi2.retake_one audio/lines/clock.15/m1.normal.ogg <word both must hear, or its digits>...
"""

from __future__ import annotations

import json
import sys

from phi_pipeline.audio import stt_check, texts as tx, tts
from phi_pipeline.providers.base import Audio

from . import recording_list as L
from .record import PUBLIC, STATE, clips, texts


def main() -> None:
    import audio_standard as std
    from run import providers_for

    rel, must = sys.argv[1], sys.argv[2:]
    speech = providers_for(False).speech
    ts, _ = texts()
    c = next(c for cs in clips(ts, tx.load_voices(False, L.ROOT / "voices.json")).values() for c in cs if c.rel == rel)
    man = tts.Manifest(STATE / "manifest.json")
    start = (man.get(rel) or {}).get("attempt", 0) + 1
    for attempt in range(start, start + 5):
        tts.make_one(speech, c, PUBLIC, man, stage="phi2-retake", attempt=attempt, force=True)
        d = (PUBLIC / rel).read_bytes()
        a = Audio(d, "audio/ogg", 2.0, c.voice, "")
        one, two = speech.stt(stage="phi2-retake", audio=a).text, speech.stt_second(stage="phi2-retake", audio=a).text
        m = man.get(rel)
        ok = all(any(w in h for w in must) for h in (one, two)) and stt_check.compare(c.text.thai, one, c.text.kind)["stt"] == "pass" and m["clipping"] == m["truncation"] == "pass"
        print(attempt, m["seconds"], one, "/", two, m["clipping"], m["truncation"], "OK" if ok else "")
        if ok:
            break
    man.save()
    rep = json.loads((STATE / "report.json").read_text(encoding="utf-8"))
    rep["clips"][rel].update(ok=ok, why=[] if ok else ["listeners disagree"], heard=one, heard2=two)
    (STATE / "report.json").write_text(json.dumps(rep, ensure_ascii=False, indent=1), encoding="utf-8")
    (std.BACKUP / rel).unlink(missing_ok=True)  # the old take's original
    print(std.even_one(rel), std.on_standard(std.measure_one(rel)))


if __name__ == "__main__":
    main()
