"""The second street again, to the owner's notes on take a: nine shopfronts of exactly the same width, square-on like the first
street, and each thing standing on the pavement in front of its own shop, the way the people stand on the first one.

Three pictures go in: the first street (camera and buildings), take a (the things and the mood, which the owner liked) and a
measured drawing (where everything goes).

    python -m phi2.street_two_even                 draws the layout and prints the brief, free
    python -m phi2.street_two_even --go --take b   one take, about $0.12
"""
import argparse
import io
import json

from PIL import Image, ImageDraw

from phi2.street_two import CAP, MODEL, OUT, PRICE, REF, ROOT

W, H, TOP = 2048, 878, 9  # the pack cuts 9 rows from the top, so the kerb lands on the first street's line (716)
BAY = W / 9
# each thing: width and height in px of the 2048-wide street (76 px is a metre on the pavement)
SIZES = [("1", 130, 185), ("2", 84, 235), ("3", 112, 150), ("4", 140, 178), ("5", 150, 170), ("6", 140, 150), ("7", 140, 150), ("8", 140, 110), ("9", 130, 145)]


def layout() -> Image.Image:
    im = Image.new("RGB", (W, H), (58, 58, 62))
    d = ImageDraw.Draw(im)
    y = lambda v: v + TOP
    d.rectangle((0, 0, W, y(82)), fill=(24, 24, 30))  # sky
    d.rectangle((0, y(716), W, H), fill=(30, 30, 34))  # road
    d.rectangle((0, y(690), W, y(716)), fill=(96, 96, 100))  # pavement
    for i, (n, w, h) in enumerate(SIZES):
        x0, x1 = i * BAY, (i + 1) * BAY
        c = (x0 + x1) / 2
        d.rectangle((x0 + 26, y(226), x1 - 26, y(344)), fill=(34, 34, 40))  # upstairs window
        d.rectangle((x0 + 24, y(374), x1 - 24, y(424)), fill=(12, 12, 14))  # blank sign board
        d.rectangle((x0 + 20, y(466), x1 - 20, y(690)), fill=(44, 44, 50))  # shop opening
        d.rectangle((x0 - 6, y(82), x0 + 6, y(690)), fill=(112, 112, 116))  # party wall
        d.rectangle((c - w / 2, y(704) - h, c + w / 2, y(704)), fill=(214, 186, 120))
        d.text((c - 3, y(704) - h / 2), n, fill=(0, 0, 0))
    d.rectangle((W - 6, y(82), W, y(690)), fill=(112, 112, 116))
    d.rectangle((0, y(432), W, y(446)), fill=(90, 90, 94))  # concrete ledge
    return im


PROMPT = (
    "Three pictures are attached. Picture 1 is the FIRST street: match its camera, its perfectly flat square-on view, its evenly repeated concrete shophouses, "
    "its darkness, haze, grain and wet road. Picture 2 is an earlier try at the SECOND street: keep its mood, its colours of light, its tangled cables, its wet "
    "reflections and the look of its things, but not its layout. Picture 3 is a measured drawing of the layout, seen flat: follow it exactly for position and size, "
    "and never show its flat colours, boxes, outlines or numbers. "
    "Make one single photorealistic night photograph, ultra-wide 21:9, of the second street, about 11 pm just after rain, somewhere off Walking Street in Pattaya. "
    "BUILDINGS: one straight terrace of exactly nine identical-width three-storey Thai concrete shophouses filling the frame from edge to edge, each exactly one ninth of "
    "the width, divided by straight vertical party walls. The same floor heights, the same ledge and the same roof line all the way across. The first and the last are as wide as the "
    "rest. No corner building, no side street, no gap, no angle, no perspective: all verticals vertical, all horizontals level. They differ only in age and dressing: stains, "
    "peeling paint in faded white, cream and one pale green, air-conditioning units, plants, window bars. The dim gold tip of a temple spire shows behind the roof of the second shophouse. "
    "Above every shop, at the same height and the same size, is one plain dark blank sign board. "
    "THINGS: nine things, one per shophouse, each standing on the pavement in front of its shop, exactly in the middle of it, the way a person would stand there waiting: "
    "free-standing, whole, facing the camera squarely, feet or base on the same pavement line, well clear of the shopfront behind and of its neighbours, with empty pavement on both sides. "
    "Each is the clear subject of its shop, sharp and well lit, and the shop behind it is simpler, dimmer and glows in the same colour. From left to right: "
    "(1) an ornate red and gold Thai spirit house on its pedestal with marigold garlands, small candles and incense smoke; amber candlelight. "
    "(2) a slim old brass street clock on a post, its large round white glowing face turned squarely to the camera so it is a perfect circle, with twelve plain hour ticks and no hands and no numerals; ivory light. "
    "(3) a big wall calendar on a wooden easel, a picture of a temple at the top and one large empty grid of seven columns and five rows below; soft white light from a small photo shop. "
    "(4) a small free-standing money-exchange kiosk with a glass window, stacks of plain banknotes and coins on view behind the glass, and a brass tray; cool teal light. "
    "(5) a fruit cart piled with mangoes, mangosteens and rambutans with a large round-dial market scale hanging in the middle above it; warm bare bulbs. "
    "(6) a full-length mirror in a wooden frame beside a short rail of plain shirts in different colours; one pink neon tube. "
    "(7) one very large vintage wooden radio with a glowing dial standing on two big loudspeakers; orange light from a radio repair shop. "
    "(8) a small glass counter of mobile phones with dark blank screens, one large phone standing upright on top; violet light. "
    "(9) one empty blue and yellow Thai tuk-tuk parked facing the camera, headlamps on, with a lit blank street map panel on the wall behind it; blue light. "
    "No people, no animals, no reflections of people, no pictures of people. No writing of any kind anywhere: no letters, no numerals, no labels, no brand names, no number plate text. "
    "Neon only in thin tubes, in simple shapes. Everything sharp, real materials, real wear, real light: a photograph, not an illustration and not a 3D render."
)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--go", action="store_true")
    ap.add_argument("--take", default="b")
    a = ap.parse_args()
    plan = layout()
    plan.save(OUT / "layout-b.png")
    print(PROMPT, f"\n\n{MODEL}, 4K 21:9, about ${PRICE} a take")
    if not a.go:
        return
    out = OUT / f"take-{a.take}.png"
    log = ROOT / "pipeline" / "work" / "ledger.jsonl"
    spent = sum(r["usd"] for r in map(json.loads, log.read_text(encoding="utf-8").splitlines()) if r["stage"] == "street-two")
    if out.exists() or spent + PRICE > CAP:
        raise SystemExit(f"that take exists, or it would pass the ${CAP:.2f} agreed (spent ${spent:.2f})")
    from phi_pipeline.ledger import Ledger
    from phi_pipeline.providers.media import VertexMedia

    refs = []
    for p in (Image.open(REF), Image.open(OUT / "take-a.png"), plan):
        buf = io.BytesIO()
        p.convert("RGB").resize((W, H), Image.LANCZOS).save(buf, "PNG")
        refs.append(buf.getvalue())
    im = VertexMedia(Ledger(dry=False)).image(stage="street-two", prompt=PROMPT, refs=refs, model=MODEL, aspect="21:9", size="4K", price=PRICE)
    got = Image.open(io.BytesIO(im.data)).convert("RGB")
    got.save(out, "PNG")
    print("saved", out, got.size)


if __name__ == "__main__":
    main()
