"""The second street (Soi Khong, the street of things): ONE wide 4K picture, made with the first street as its reference so
the two sit side by side. Prints the brief and the price; spends only with --go, once the owner has said yes.

    python -m phi2.street_two                 what would be sent, and what it costs
    python -m phi2.street_two --go --take a   one take, saved to generated/street-two/take-a.png
"""
import argparse
import io
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "generated" / "street-two"
REF = ROOT / "generated" / "street-one" / "street-final.png"
MODEL, PRICE = "gemini-nano-banana-3", 0.12  # $0.1134 for a 4K image, plus the reference going in
PRO, PRO_PRICE = "gemini-3-pro-image", 0.25  # the model that made the first street
CAP = 1.00  # the most this street may cost, all takes together

PROMPT = (
    "The attached photograph is one side of a street. Photograph the NEXT street, round the corner from it: a different street with "
    "different buildings, in the same neighbourhood, on the same night, minutes later, with the same camera. Keep from the reference: the "
    "camera height and distance, the perfectly square-on view, the flat facades, the level kerb line at the same height in the frame, the "
    "size of doors and shopfronts, the darkness of the shadows, the haze, the grain and the wet road filling the bottom of the frame. Do not "
    "copy any of its shops. "
    "One single photorealistic night photograph, ultra-wide 21:9: one continuous row of old two- and three-storey Thai concrete shophouses, about 11 pm, "
    "just after rain. All vertical lines vertical, no street corners, no view down the road, no vanishing point. 35 mm look at f/8, everything "
    "sharp. Mood: dark and moody, most of the row in deep shadow, with separate pools of light; the late-night feel of a Pattaya side street "
    "seen from a passing tuk-tuk. Neon is an accent, not a wash: a few thin tubes in pink, red, blue and green, in simple shapes only (an "
    "arrow, a palm tree, a lotus, a cocktail glass), and strings of bare warm bulbs, all smeared in long reflections on the wet road. Real "
    "Thai details: thick tangled black power cables across the upper windows, tin awnings, air-conditioning units, folded metal shutters, "
    "plastic stools, plant pots, marigold garlands; the dim gold tip of a temple spire behind the roofs near the left. "
    "From left to right, evenly spaced across the whole width with shuttered shopfronts between them, nine things stand at the front of the "
    "pavement or fill an open shopfront. Each is large, complete, unobstructed and easy to recognise at a glance, and each is in its own pool of light: "
    "(1) an ornate red and gold Thai spirit house on its pedestal with marigold garlands and incense smoke, a bronze temple bell hanging from a small wooden frame beside it, warm candlelight; "
    "(2) a slim old brass and concrete street clock tower about three metres tall with one large round glowing white clock face, the face completely blank with no hands, no numerals and no marks; "
    "(3) a tiny photo shop with a large wall calendar grid with empty squares and rows of empty picture frames in its lit window, soft white light; "
    "(4) a small money-exchange booth with a glass window, a blank glowing rate board and a tray, cool blue-green light; "
    "(5) a market fruit stall with a big round-dial hanging scale and piles of mangoes, mangosteens and rambutans under bare bulbs, amber light; "
    "(6) a clothes stall with a rail of plain shirts in different colours and a full-length mirror, one pink neon tube; "
    "(7) an old radio repair shop, open-fronted, stacked to the ceiling with vintage radios and loudspeakers with glowing dials, warm orange light; "
    "(8) a phone shop with a glass counter of handsets with dark blank screens, bright white and violet light; "
    "(9) a tall lit street map board with an abstract blank map and a pole of blank direction arrows, and beside it one parked empty blue and yellow tuk-tuk with its lamps on, under a blue street lamp. "
    "Above each of the nine is one plain dark blank sign board. In front of each is a clear stretch of empty pavement. "
    "No people, no animals, no reflections of people. No writing of any kind anywhere: no letters, no numerals, no brand names, no logos. "
    "Real textures: stained concrete, rust, peeling paint, puddles."
)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--go", action="store_true")
    ap.add_argument("--take", default="a")
    ap.add_argument("--pro", action="store_true", help="the first street's own model")
    a = ap.parse_args()
    from PIL import Image

    model, price = (PRO, PRO_PRICE) if a.pro else (MODEL, PRICE)
    print(PROMPT, f"\n\n{model}, 4K 21:9, about ${price} a take, ${CAP:.2f} at most in all")
    if not a.go:
        return
    out = OUT / f"take-{a.take}.png"
    log = ROOT / "pipeline" / "work" / "ledger.jsonl"
    spent = sum(r["usd"] for r in map(json.loads, log.read_text(encoding="utf-8").splitlines()) if r["stage"] == "street-two")
    if out.exists() or spent + price > CAP:
        raise SystemExit(f"that take exists, or it would pass the ${CAP:.2f} agreed (spent ${spent:.2f})")
    from phi_pipeline.ledger import Ledger
    from phi_pipeline.providers.media import VertexMedia

    ledger = Ledger(dry=False)
    ref = Image.open(REF).convert("RGB").resize((2048, 869), Image.LANCZOS)
    buf = io.BytesIO()
    ref.save(buf, "PNG")
    im = VertexMedia(ledger).image(stage="street-two", prompt=PROMPT, refs=[buf.getvalue()], model=model, aspect="21:9", size="4K", price=price)
    OUT.mkdir(parents=True, exist_ok=True)
    got = Image.open(io.BytesIO(im.data)).convert("RGB")
    got.save(out, "PNG")
    print("saved", out, got.size)


if __name__ == "__main__":
    main()
