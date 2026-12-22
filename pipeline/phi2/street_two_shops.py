"""The second street, third take, to the owner's note on take b: "each shop front should have life and be fitting". Take b,
straightened and evened by street_two_clean, goes in as the base, so the layout holds; what changes is the shops.

    python -m phi2.street_two_shops                 prints the brief, free
    python -m phi2.street_two_shops --go --take c   one take, about $0.12
"""
import argparse
import io
import json

from PIL import Image

from phi2.street_two import CAP, MODEL, OUT, PRICE, REF, ROOT

PROMPT = (
    "Edit picture 1, a photograph of a street of nine shophouses at night. Picture 2 is the neighbouring street, for reference only: match how alive, "
    "open and well-lit its shopfronts are, and its camera. Return one single photorealistic photograph with the same framing as picture 1. "
    "KEEP exactly from picture 1: the camera, the square-on flat view, the nine shophouses of identical width and where their dividing walls stand, the kerb line, the wet road, "
    "the darkness of the upper floors and sky, the tangled cables, the temple spire, the street lamp, and the position and size of the things on the pavement. "
    "CHANGE the shops: every one of the nine must be an OPEN, lit, working Thai shop, its folding shutters pushed back, its whole interior on view and full of fitting goods, "
    "each plainly the right shop for the thing standing in front of it, each in its own colour of light spilling over the pavement and the wet road. No closed shutter anywhere. From left to right: "
    "(1) behind the spirit house: a temple-goods shop in amber light, shelves of brass bowls, candles, incense bundles, lotus buds, folded saffron cloth and hanging marigold garlands. "
    "(2) behind the street clock: a clock-repair shop in warm ivory light, its walls covered in old wooden wall clocks and pendulum clocks with plain blank faces, a workbench with a lamp. "
    "The street clock itself is a little shorter, so all of it stands below the concrete ledge, and its round white face looks straight at the camera as a perfect circle with twelve plain ticks and no hands. "
    "(3) behind the calendar on its easel: a small photo studio in soft white light, a painted backdrop, two studio lamps with umbrellas, an old camera on a tripod and empty frames on the walls. "
    "(4) behind the money kiosk: a money-changer's shop in teal and gold light, a red and gold counter with brass grilles, a big old safe, stacked trays of coins. "
    "(5) behind the fruit cart and its hanging scale: a deep market stall under warm bulbs, crates, hanging bananas and coconuts to the ceiling. "
    "(6) behind the mirror: a tailor's and clothes shop in pink light, rails of shirts, rolls of patterned Thai silk, a sewing machine, a dress form. "
    "(7) behind the big radio on its speakers: a radio-repair shop in orange light, shelves of glowing vintage radios and valves. "
    "(8) behind the phone counter: a phone shop in violet light, walls of phone cases and glowing blank screens. "
    "(9) at the right: a tuk-tuk garage in blue light, tyres on the wall, a tool board, a workbench and a very large lit street map with no words on the back wall; "
    "one complete blue and yellow tuk-tuk, seen from the front, headlamps on, stands on the pavement in the middle of this ninth shop, not cut by the edge of the picture. "
    "LIFE: steam and incense smoke, warm lamps, potted plants, plastic stools, a fan, a ladder, one or two upstairs windows glowing softly behind curtains, washing on a balcony. "
    "Above each of the nine shops, at the same height and all the same size, one plain dark blank sign board. "
    "The pavement stays clear between the things. No people, no animals, no pictures or reflections of people, no mannequin faces. "
    "No writing of any kind anywhere: no letters, no numerals, no labels, no brand names. "
    "Still dark, moody and late, the night around the lit shops deep and quiet. Real materials, real wear: a photograph, not an illustration and not a 3D render."
)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--go", action="store_true")
    ap.add_argument("--take", default="c")
    a = ap.parse_args()
    if not a.go:
        print(PROMPT, f"\n\n{MODEL}, 4K 21:9, about ${PRICE} a take")
        return
    out = OUT / f"take-{a.take}.png"
    log = ROOT / "pipeline" / "work" / "ledger.jsonl"
    spent = sum(r["usd"] for r in map(json.loads, log.read_text(encoding="utf-8").splitlines()) if r["stage"] == "street-two")
    if out.exists() or spent + PRICE > CAP:
        raise SystemExit(f"that take exists, or it would pass the ${CAP:.2f} agreed (spent ${spent:.2f})")
    from phi_pipeline.ledger import Ledger
    from phi_pipeline.providers.media import VertexMedia

    refs = []
    for p, size in ((OUT / "take-b-even.png", (3072, 1317)), (REF, (2048, 869))):
        buf = io.BytesIO()
        Image.open(p).convert("RGB").resize(size, Image.LANCZOS).save(buf, "PNG")
        refs.append(buf.getvalue())
    im = VertexMedia(Ledger(dry=False)).image(stage="street-two", prompt=PROMPT, refs=refs, model=MODEL, aspect="21:9", size="4K", price=PRICE)
    got = Image.open(io.BytesIO(im.data)).convert("RGB")
    got.save(out, "PNG")
    print("saved", out, got.size, f"street total ${spent + PRICE:.2f}")


if __name__ == "__main__":
    main()
