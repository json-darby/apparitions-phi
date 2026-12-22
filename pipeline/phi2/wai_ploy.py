"""Ploy's wai: one 4K sheet of eight moments (owner, 22 Dec 2026: white temple outfit with a sabai, one image and one retry at most).

    python -m phi2.wai_ploy            # what would be asked, no call
    python -m phi2.wai_ploy a --go     # take a -> generated/keys/wai/sheet-a.png
"""

from __future__ import annotations

import io
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
GEN, OUT = ROOT / "generated", ROOT / "generated/keys/wai"
MODEL, PRICE, TAKES = "gemini-nano-banana-3", 0.12, 2
REFS = [GEN / "refs/ploy.png", GEN / "portraits/ploy/neutral.png", GEN / "bodies/ploy/greet.png"]

PROMPT = (
    "A photographic movement sheet of one woman doing a Thai wai. Picture 1 and picture 2 show who she is: an original fictional adult Thai woman; keep her face, her age, "
    "her black hair in a smooth centre parting and low bun, and her small pearl earrings exactly. Picture 3 shows the same woman's hands in a wai: use it only for the hands. "
    "She does not wear the navy uniform. In every photograph she wears the same modest traditional Thai temple outfit in white: a high-necked, long-sleeved white lace blouse, "
    "fully covering shoulders and arms, and over it a pleated ivory silk sabai sash that goes over her LEFT shoulder (on the right side of the picture) and across her chest "
    "to the opposite hip, with a narrow embroidered edge, and the top of a long ivory Thai silk skirt with a slim belt at the waist. No name badge, no other jewellery. "
    "Eight photographs in a grid of four columns and two rows, all exactly the same size, reading left to right, top row then bottom row, with no borders, gaps or lines "
    "between them. The camera, lens, framing, light and background are identical in all eight, as if locked on a tripod: she faces the camera squarely, seen from the hips up, "
    "centred, her hips at the same place and her body the same size in every cell, with clear empty space above her head and on both sides, so no part of her crosses into another cell. "
    "The eight are consecutive moments of one slow, graceful movement: "
    "1: standing relaxed, looking into the lens, neutral friendly face, hands loosely folded in front of her waist. "
    "2: hands just parted and starting to rise in front of her stomach, palms beginning to turn towards each other. "
    "3: hands at the height of her ribs, a hand's width apart, palms facing each other, fingers together pointing up and forward. "
    "4: hands in front of her chest, palms almost touching, fingers straight up. "
    "5: palms pressed together in front of her upper chest, fingertips just below her chin, elbows close to her body, looking into the lens. "
    "6: the same hands, her head starting to bow forward, eyes lowering. "
    "7: the full small bow, her head bent so that her fingertips are level with the tip of her nose, eyes lowered. "
    "8: head raised again, palms still pressed together below her chin, looking into the lens with a warm, gentle smile. "
    "Her hands are seen from the front with natural anatomy: exactly two hands, five fingers on each, straight and close together. "
    "Dark and moody: a plain, even, near-black background (#0a0a0a) with nothing behind her, one large soft key light from the front left that models the face, the folds of the "
    "sash and the sleeves clearly without burning out the white, a faint cool blue rim light from behind. Photorealistic, real skin and fabric texture, 85 mm lens, everything sharp. "
    "No text, no numbers, no labels, no logos, no watermark."
)


def main() -> None:
    print(PROMPT, f"\n\n{MODEL}, 4K 16:9, ${PRICE} a take, {TAKES} takes at most")
    if "--go" not in sys.argv:
        return
    from phi_pipeline import config
    from phi_pipeline.ledger import LEDGER, Ledger
    from phi_pipeline.providers.media import VertexMedia

    ledger = Ledger(dry=False)
    done = [r for r in map(json.loads, LEDGER.read_text(encoding="utf-8").splitlines()) if r["stage"] == "wai-ploy"]
    out = OUT / f"sheet-{sys.argv[1]}.png"
    if len(done) >= TAKES or out.exists() or config.budget_usd() != 62:
        raise SystemExit(f"not allowed: {len(done)} takes made, {out.name} exists: {out.exists()}, cap {config.budget_usd()}")
    refs = []
    for p in REFS:
        b = io.BytesIO()
        Image.open(p).convert("RGB").save(b, "PNG")
        refs.append(b.getvalue())
    im = VertexMedia(ledger).image(stage="wai-ploy", prompt=PROMPT, refs=refs, model=MODEL, aspect="16:9", size="4K", price=PRICE)
    OUT.mkdir(parents=True, exist_ok=True)
    got = Image.open(io.BytesIO(im.data)).convert("RGB")
    got.save(out)
    print("saved", out, got.size, ledger.summary())


if __name__ == "__main__":
    main()
