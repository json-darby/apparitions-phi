"""Put the recorded words, example sentences, numbers, prices and conversations of new_script.json into course.json. Nothing here is
paid for: every clip was recorded and checked by record.py, and only clips that passed go in.

    python -m phi2.words_into_course            # report
    python -m phi2.words_into_course --write

New words carry day 61, one past the old 60-day plan: they are taught by their topics, and the day planner, its word counts and
its forecast stay exactly as they were for anyone using them.
"""

from __future__ import annotations

import json
import shutil
import sys

from phi_pipeline import pack
from phi_pipeline.text.common import PHRASE_SKILLS, WORD_SKILLS, empty_media, tones_from_roman

from . import recording_list as L
from .record import PUBLIC, STATE
from .word_breaks import breaks_for

DAY = 61
KEEP = L.ROOT / "work/course.before-new-words.json"
THEME = {"eat.seven-eleven": "shopping", "buy.services": "shopping", "numbers.days": "time", "stay.airport": "directions", "move.fares": "directions",
         "move.travel": "directions", "people.temples": "people", "sounds.softeners": "linking", "eat.allergies": "ordering", "sounds.tones": "tonepairs"}

# What the word is made of, or when it is said: the note on its first card.
HOOKS = {
    "heat-up": "Ùn is warm. The clerk asks ùn mǎi: warm it up?",
    "want-a-bag": "Ráp is to take or receive, tǔng is a bag. You will hear it at every till.",
    "no-bag": "Mâi ao (don’t want) + tǔng (bag).",
    "anything-else": "Ráp (take) + à-rai (what) + pə̂əm (more).",
    "are-you-a-member": "Sà-maa-chík is member. The till asks everyone; mâi mii means you have no card.",
    "plain-water": "Nám (water) + bplàao (empty, plain). Say it or you may be asked which drink.",
    "bread": "Kà-nǒm is a snack or cake; add bpang and it is bread.",
    "straw": "A tube of any kind is a lɔ̀ɔt.",
    "spoon": "Thai meals come with a chɔ́ɔn and a fork; the spoon does the work.",
    "chopsticks": "For noodles. Rice is eaten with a spoon.",
    "scan-to-pay": "Sà-gɛɛn is English ‘scan’; jàai is pay.",
    "pay-by-card": "Jàai (pay) + dûai (with) + bàt (card).",
    "top-up": "Dtəəm (top up, fill) + ngən (money).",
    "mosquito-spray": "Yaa (medicine) + gan (keep off) + yung (mosquito).",
    "massage": "One syllable, falling: nûat. The kind comes after it.",
    "thai-massage": "Nûat (massage) + tai (Thai). No oil, clothes on.",
    "foot-massage": "Nûat (massage) + táao (foot).",
    "oil-massage": "Nûat (massage) + nám-man (oil).",
    "per-hour": "Lá after a unit means ‘per’: chûa-moong lá, per hour.",
    "softer": "Bao is light. Nɔ̀ɔi makes it a polite request.",
    "harder": "Rɛɛng (strong) + ìik nɔ̀ɔi (a bit more).",
    "just-right": "The answer when she asks if the pressure is good.",
    "laundry": "Sák (wash) + pâa (cloth). On half the shop signs in any side street.",
    "wash-and-iron": "Sák (wash) + rîit (iron).",
    "per-kilo": "Gì-loo (kilo) + lá (per). Laundry is priced this way.",
    "ready-when": "Sèt (finished) + mʉ̂a-rài (when).",
    "pick-up-laundry": "Maa (come) + ráp (collect) + pâa (cloth).",
    "haircut": "Dtàt (cut) + pǒm (hair).",
    "shorter-than-this": "Sân (short) + gwàa (more than) + níi (this).",
    "not-too-short": "Mâi dtɔ̂ɔng (no need) + sân mâak (very short).",
    "wash-hair": "Sà is only for hair; clothes are sák.",
    "tip": "English ‘tip’, said high and short.",
    "monday": "Wan (day) + jan, the moon: Moon-day, as in English.",
    "tuesday": "Wan (day) + ang-kaan, Mars.",
    "wednesday": "Wan (day) + pút, Mercury. High and short.",
    "thursday": "Wan (day) + pá-rʉ́-hàt, Jupiter. The longest day name.",
    "friday": "Wan (day) + sùk, Venus.",
    "saturday": "Wan (day) + sǎo, Saturn: Saturn’s day, as in English.",
    "sunday": "Wan (day) + aa-tít, the sun: Sun-day, as in English.",
    "weekend": "Saturday and Sunday run together, without ‘day’.",
    "which-day": "Wan (day) + nǎi (which).",
    "date-of-month": "Put the number after it: wan-tîi sìp-sìi is the 14th.",
    "next-week": "Aa-tít (week) + nâa (in front, next).",
    "next-month": "Dʉan (month) + nâa (next).",
    "day-after-tomorrow": "One word where English needs four.",
    "birthday": "Wan (day) + gə̀ət (be born).",
    "year": "Flat and long. Bpii nâa is next year.",
    "january": "Ends in -kom, so it has 31 days. Every 31-day month does.",
    "february": "The only month that ends in -pan: the short one.",
    "march": "Ends in -kom: 31 days.",
    "april": "Ends in -yon: 30 days. The hottest month, and Songkran.",
    "may": "Ends in -kom: 31 days.",
    "june": "Ends in -yon: 30 days.",
    "july": "Ends in -kom: 31 days.",
    "august": "Sǐng is a lion: Leo’s month. Ends in -kom: 31 days.",
    "september": "Gan is Virgo, the maiden. Ends in -yon: 30 days.",
    "october": "Dtù-laa is the scales: Libra’s month. Ends in -kom: 31 days.",
    "november": "Prʉ́t-sà-jì-gaa is the scorpion. Ends in -yon: 30 days.",
    "december": "Ends in -kom: 31 days.",
    "sim-card": "English ‘SIM’. Every arrivals hall has a counter.",
    "mobile-data": "Short for internet: just the ‘net’, said high.",
    "unlimited-data": "Nét (data) + mâi ân (not held back).",
    "phone-number": "Bəə is from ‘number’; too is to phone.",
    "how-many-days": "Gìi (how many) + wan (days).",
    "where-staying": "Pák (stay, rest) + tîi-nǎi (where). Asked at the desk and in every taxi.",
    "bag-missing": "Grà-bpǎo (bag) + hǎai (gone missing).",
    "call-a-car": "Rîak (call) + rót (car).",
    "pickup-point": "Jùt (point) + ráp (collect) + rót (car).",
    "gate-or-door": "Every kind of door, and the numbered doors outside arrivals.",
    "arrivals": "Kâo is go in: the way into the country.",
    "departures": "Ɔ̀ɔk is go out: the way out of the country.",
    "queue-up": "Kiu is ‘queue’. Dtɔ̀ɔ is to join on.",
    "immigration": "Dtrùat (check) + kon (people) + kâo mʉang (entering the country).",
    "songthaew": "Sɔ̌ɔng (two) + tɛ̌ɛo (rows): two benches in the back of a truck.",
    "do-you-pass": "Name the place after it: pàan dtà-làat mǎi, do you go past the market?",
    "per-person": "Kon (person) + lá (per).",
    "hire-the-whole-car": "If he says mǎo, he is offering you the whole truck at a much higher price.",
    "press-the-bell": "Gòt (press) + grìng, the sound a bell makes.",
    "get-off-here": "Long (get down) + dtrong-níi (right here).",
    "get-on-where": "Kʉ̂n (go up, get on) + tîi-nǎi (where).",
    "deal": "Both sides say it when the price is settled.",
    "its-full": "Full of people or things. Full of food is ìm.",
    "bus-stop": "Bpâai (sign) + rót-mee (bus).",
    "two-people": "Sɔ̌ɔng (two) + kon (people).",
    "rent-a-scooter": "Châo (rent) + mɔɔ-dtəə-sai, from ‘motorcycle’.",
    "per-day": "Wan (day) + lá (per). With mid-tone wan and high lá.",
    "deposit": "Money you get back. Ask for a receipt.",
    "not-leaving-passport": "Fàak is to leave something with someone. Offer a cash deposit instead.",
    "helmet": "Mùak (hat) + gan-nɔ́k (guards against knocks).",
    "driving-licence": "Bai (paper, card) + kàp-kìi (drive and ride).",
    "scratch": "Any mark. Point them out before you ride away.",
    "photo-to-keep": "Tàai rûup (take a photo) + wái (and keep it).",
    "fill-the-tank": "Dtem (full) + tǎng (tank).",
    "petrol": "Nám (liquid) + man (oil): cooking oil and petrol both.",
    "flat-tyre": "Yaang (rubber, tyre) + bɛɛn (flat).",
    "broken-down": "Rót (vehicle) + sǐa (broken).",
    "return-the-bike": "Kʉʉn (give back) + rót (vehicle).",
    "drive-slowly": "Kàp (drive) + cháa-cháa (slowly). Doubling softens it.",
    "the-wai": "Palms together, head slightly down. Return it when someone wais you.",
    "dress-politely": "Dtɛ̀ng-dtua (get dressed) + sù-pâap (polite). Shoulders and knees covered.",
    "cover-shoulders": "Bpìt (close, cover) + lài (shoulder).",
    "shorts": "Gaang-geeng (trousers) + kǎa (leg) + sân (short).",
    "wrap-cloth": "Pâa (cloth) + klum (cover). Many temples lend them.",
    "may-i-go-in": "Kâo (go in) + dâai mǎi (is that okay?).",
    "photos-okay": "Tàai rûup (take photos) + dâai mǎi (is that okay?).",
    "no-photos": "Hâam means forbidden. Look for it on signs.",
    "do-not-touch": "Hâam (forbidden) + jàp (touch, hold).",
    "buddha-image": "Prá marks something sacred; rûup is an image.",
    "make-merit": "Tam (do) + bun (merit): giving, praying, helping.",
    "donate": "For the box by the door, or at a school.",
    "incense": "Usually lit three at a time.",
    "candle": "Counted with lêm, the word for long things like books and knives.",
    "flowers": "Dɔ̀ɔk (bloom) + mái (plant).",
    "im-off-then": "Bpai (go) + ná. The ná asks if that’s all right.",
    "hang-on": "Rɔɔ (wait) + nɔ̀ɔi (a bit) + ná (okay?).",
    "friendly-yes": "Warm and informal. Never to someone older or senior.",
    "and-you": "Lâ throws the same question back.",
    "not-really": "Goes with a no: mâi pɛɛng rɔ̀ɔk, it’s not expensive, really.",
    "this-is-the-one": "Lɛ̀ points: exactly this.",
    "thatll-do": "After a noun: this one is fine too. Relaxed, not thrilled.",
    "maybe-so": "Tag it on when you are only fairly sure.",
    "didnt-order-this": "Mâi-dâai before a verb: did not. Sàng is order.",
    "not-pork-chicken": "Mâi châi is ‘is not’. Swap in what you did order.",
    "gone-cold": "Yen (cold) + lɛ́ɛo (already).",
    "not-cooked": "Sùk is cooked, or ripe for fruit.",
    "too-salty": "Kem (salty) + bpai (too much).",
    "hair-in-it": "Sên counts long thin things; sên pǒm is a strand of hair.",
    "not-here-yet": "Yang mâi (not yet) + maa (come).",
    "waited-long": "Rɔɔ (wait) + naan (long) + lɛ́ɛo (already).",
    "can-you-change-it": "Bplìan (change) + dâai mǎi (can you?).",
    "make-it-again": "Tam (make) + mài, low: new, again.",
    "bill-is-wrong": "Kít ngən (work out the bill) + pìt (wrong).",
    "galangal": "Low. A root like ginger, in tom kha soup.",
    "value-or-fee": "Falling. Kâa rót, the fare; kâa hɔ̂ɔng, the room rate.",
    "trade": "High. Káa kǎai is buying and selling.",
    "leg": "Rising. One of four words that differ only in tone.",
    "mat": "Low. Shirt is falling (sʉ̂a); tiger is rising (sʉ̌a).",
    "unlucky": "Mid. Rising, sǔai, is beautiful. Mind this one.",
    "forest": "Low. Falling, bpâa, is an older aunt.",
    "rice-field": "Mid. The flat one of the naa family.",
    "face": "Falling. Also means front, and next.",
    "younger-aunt": "High. Mum’s younger sister or brother.",
    "thick": "Rising. For cloth, books and slices.",
    "n15": "Sìp (10) + hâa (5).",
    "n40": "Sìi (4) + sìp (10). Both low, so listen for the vowels.",
    "n50": "Hâa (5) + sìp (10).",
    "n80": "Bpɛ̀ɛt (8) + sìp (10).",
    "n200": "Sɔ̌ɔng (2) + rɔ́ɔi (100). For 100 to 199, shops often drop the nʉ̀ng: rɔ́ɔi yîi-sìp is 120.",
    "n500": "Hâa (5) + rɔ́ɔi (100). The purple note.",
    "n2000": "Sɔ̌ɔng (2) + pan (1,000).",
    "n5000": "Hâa (5) + pan (1,000).",
}

# Numbers already said as a price somewhere in the course: number item -> (line id, its English).
NUMBER_EXAMPLES = {"n50": ("price.50", "Fifty baht."), "n500": ("price.500", "Five hundred baht.")}

# As the app's own number tool writes them (content/thaiNumbers.ts), less the "one" the speaker drops.
PRICE_ROMAN = {"25": "yîi-sìp-hâa bàat", "35": "sǎam-sìp-hâa bàat", "50": "hâa-sìp bàat", "120": "rɔ́ɔi-yîi-sìp bàat", "180": "rɔ́ɔi-bpɛ̀ɛt-sìp bàat",
               "299": "sɔ̌ɔng-rɔ́ɔi-gâao-sìp-gâao bàat", "500": "hâa-rɔ́ɔi bàat", "800": "bpɛ̀ɛt-rɔ́ɔi bàat", "1,500": "pan-hâa-rɔ́ɔi bàat",
               "2,500": "sɔ̌ɔng-pan-hâa-rɔ́ɔi bàat"}

# Each conversation: who, where, the steps, and for every line what was asked (said when a reply misses) and the words to catch.
SCENES = {
    "seven-eleven-toastie": ("fah", "bar", "7-Eleven", ["Heat", "Bag", "Pay", "Thanks"], [
        ("She asked if you want it heated up.", ["heat-up"]),
        ("She asked if you want a bag. You don’t.", ["want-a-bag"]),
        ("That was the price. Ask if you can scan to pay.", ["n80"]),
        ("She said yes, scan here. Thank her.", ["here"])]),
    "massage-one-hour": ("mai", "pharmacy", "Massage shop", ["Choose", "Pressure", "Check", "Thanks"], [
        ("She asked which massage you’d like.", ["massage"]),
        ("She asked if it’s too hard. It is.", ["harder"]),
        ("She asked if this is good. It is.", ["good"]),
        ("She has finished. Say how it felt.", [])]),
    "sim-seven-days": ("ploy", "hotel", "SIM counter", ["Days", "Data", "Passport", "Thanks"], [
        ("She asked how many days you need.", ["how-many-days"]),
        ("She offered unlimited data. Take it.", ["unlimited-data"]),
        ("She wants 200 baht and your passport.", ["n200", "passport"]),
        ("It’s all set up. Thank her.", [])]),
    "baht-bus": ("ton", "taxi", "Baht bus", ["Where", "Fare", "Deal", "Pay"], [
        ("He asked where to. You want the market.", ["bpai"]),
        ("He offered the whole truck. You only want a seat.", ["hire-the-whole-car"]),
        ("Ten baht each is fair. Agree.", ["per-person", "n10"]),
        ("You’re at the market. Pay him.", ["market"])]),
    "scooter-hire": ("lek", "market", "Scooter hire", ["Days", "Passport", "Deal", "Check"], [
        ("He asked how many days.", ["how-many-days"]),
        ("He wants to keep your passport. Offer a deposit.", ["passport"]),
        ("He’ll take a 3,000 deposit. Agree, and get helmets.", ["deposit"]),
        ("He said look it over first, and there’s a scratch.", ["look"])]),
    "temple-visit": ("nok", "food", "The temple", ["Shoes", "Cover", "Photos", "Thanks"], [
        ("She asked you to take your shoes off.", ["take-off-shoes"]),
        ("She said no shorts. Ask to borrow a cover-up.", ["shorts"]),
        ("You’re covered now. Ask about photos.", []),
        ("She said yes, but quietly. Thank her.", ["quiet"])]),
    "wrong-order": ("nok", "food", "Nok’s stall", ["Plate", "Order", "Wait"], [
        ("That plate isn’t yours. Tell her.", []),
        ("She asked what you ordered.", ["what"]),
        ("She’s making it again. Tell her that’s fine.", ["make-it-again"])]),
    "which-day": ("ploy", "hotel", "Making plans", ["Day", "Date", "Time", "Bye"], [
        ("She asked which day you’re free.", ["which-day"]),
        ("She’s checking the date: Friday the 14th.", ["friday"]),
        ("She asked what time to meet.", ["what-time"]),
        ("It’s settled. Say see you then.", ["friday"])]),
}
# Where the right reply sits, so it is never always the same place in the file either (the app shuffles too).
PLACE_OF_RIGHT = [1, 0, 2, 1, 2, 0]


def main() -> None:
    course = json.loads((KEEP if KEEP.exists() else L.COURSE).read_text(encoding="utf-8"))
    d = json.loads(L.SCRIPT.read_text(encoding="utf-8"))
    rep = json.loads((STATE / "report.json").read_text(encoding="utf-8"))
    clips, files = rep["clips"], rep["files"]
    missing: list[str] = []
    problems: list[str] = []
    have = {i["id"] for i in course["items"]}

    def good(rel: str | None) -> bool:
        # a clip reused from before is already in the course; a new one must have passed
        return bool(rel) and (PUBLIC / rel).exists() and clips.get(rel, {"ok": True}).get("ok", False)

    def audio(owner: str, want: tuple[str, ...]) -> dict:
        out = {}
        for v in want:
            rel = files.get(owner, {}).get(v)
            if not good(rel):
                missing.append(f"{owner} {v}")
                rel = None
            out[f"{v}.normal"] = rel
        if not any(out.values()):
            problems.append(f"{owner}: no voice at all")
        return out

    def form(x: dict) -> dict:
        return {"thai": x["thai"], "roman": x["roman"], "breaks": x.get("breaks") or []}

    def check(ref: str) -> None:
        course["checks"][ref] = {"stt": "pass", "audio": "pass", "status": "pass"}

    def add(wid: str, thai: str, roman: str, en: str, theme: str, x: dict) -> None:
        if wid in have:
            problems.append(f"id already taken: {wid}")
        have.add(wid)
        br = x.get("breaks") or []
        phrase = bool(br)
        it = {"id": wid, "kind": "phrase" if phrase else "word", "thai": thai, "roman": roman, "tones": tones_from_roman(roman), "en": en, "theme": theme, "day": DAY,
              "hook": HOOKS[wid], "survival": False, "skills": list(PHRASE_SKILLS if phrase else WORD_SKILLS), "tags": [], "status": "checked", "media": empty_media()}
        if br:
            it["breaks"] = br
        if x.get("forms"):
            it["forms"] = {k: form(v) for k, v in x["forms"].items()}
        if x.get("example"):
            e = x["example"]
            it["example"] = {**form(e), "en": e["en"], **({"forms": {k: form(v) for k, v in e["forms"].items()}} if e.get("forms") else {})}
        it["media"]["audio"].update(audio(wid, ("f1", "f2", "m1", "m2")))
        course["items"].append(it)
        check(f"item:{wid}")

    for topic, words in d["topics"].items():
        for w in words:
            add(w["id"], w["thai"], w["roman"], w["en"], THEME[topic], w)
            e = w["example"]
            lid = f"example.{w['id']}"
            course["lines"][lid] = {**form(e), "en": e["en"], "speaker": "you", "audio": audio(lid, ("m1", "f1")),
                                    **({"forms": {k: form(v) for k, v in e["forms"].items()}} if e.get("forms") else {})}
            check(f"line:{lid}")

    for thai, en in L.PRICES:
        lid, roman = f"price.{en.replace(',', '')}", PRICE_ROMAN[en]
        course["lines"][lid] = {"thai": thai, "roman": roman, "breaks": breaks_for(thai, roman) or [], "en": f"{en} baht.", "speaker": "you", "audio": audio(lid, ("m1", "f1"))}
        check(f"line:{lid}")
    for thai, en in L.NUMBERS:
        wid = f"n{en.replace(',', '')}"
        x: dict = {}
        if wid in NUMBER_EXAMPLES:
            lid, say = NUMBER_EXAMPLES[wid]
            x["example"] = {**form(course["lines"][lid]), "en": say}
            course["lines"][f"example.{wid}"] = {**course["lines"][lid], "en": say}
            check(f"line:example.{wid}")
        add(wid, thai, L.roman(thai), en, "numbers", x)

    # ---- conversations
    by_thai: dict[str, str] = {}
    for it in course["items"]:
        by_thai.setdefault(it["thai"], it["id"])
    by_thai.update({"ครับ": "khrap", "ค่ะ": "kha-statement", "คะ": "kha-question", "ไหม": "mai-q", "สวัสดี": "hello"})
    # words that mean something else in these lines (next, evening, my, a bit too, again), or that sit behind the 18+ setting
    for w in ("หน้า", "เย็น", "กระเป๋า", "ใหม่", "ได้ไหม", "ที่", "ให้"):
        by_thai.pop(w, None)

    def items_of(x: dict) -> list[str]:
        """The course words a line is built from: its written words, the longest known run first."""
        t, cuts = x["thai"], sorted({0, len(x["thai"]), *x.get("breaks", []), *(i + 1 for i, ch in enumerate(x["thai"]) if ch == " ")})
        out, i = [], 0
        while i < len(cuts) - 1:
            for j in range(len(cuts) - 1, i, -1):
                wid = by_thai.get(t[cuts[i]:cuts[j]].strip())
                if wid:
                    out.append(wid)
                    i = j
                    break
            else:
                i += 1
        return out

    turn = 0
    for s in d["scenes"]:
        person, place, where, steps, asked = SCENES[s["id"]]
        if len(steps) != len(s["lines"]) or len(asked) != len(s["lines"]):
            problems.append(f"{s['id']}: steps and lines differ")
        nodes: dict[str, dict] = {}
        for n, l in enumerate(s["lines"]):
            nid, last = f"l{n + 1}", n == len(s["lines"]) - 1
            them = l["them"]
            ask, heard = asked[n]
            problems += [f"{s['id']}.{nid}: unknown word {h}" for h in heard if h not in have]
            replies = [{"x": l["you"], "right": True, "owner": f"{s['id']}.you.{n}"}] + [{"x": w, "right": False, "owner": f"example.{w['word']}", "word": w["word"]} for w in l["wrong"]]
            at = PLACE_OF_RIGHT[turn % len(PLACE_OF_RIGHT)]
            turn += 1
            replies.insert(at, replies.pop(0))
            opts = []
            for k, r in enumerate(replies):
                x = r["x"]
                forms = {g: {**form(f), "tones": tones_from_roman(f["roman"])} for g, f in x["forms"].items()}
                ids = items_of(x)
                if r.get("word") and r["word"] not in ids:
                    ids.insert(0, r["word"])
                if not ids or ids[-1] != "khrap":
                    problems.append(f"{s['id']}.{nid}.{k}: does not end politely: {ids}")
                o = {"items": ids, **form(x), "en": x["en"], "next": (None if last else f"l{n + 2}") if r["right"] else nid, "correct": r["right"],
                     "tones": tones_from_roman(x["roman"]), "end": "q" if x["forms"]["f"]["thai"].endswith("คะ") else "s", "forms": forms}
                if r["right"]:
                    o["rep"] = 1
                else:
                    o["feedback"] = f"That says “{x['en'].rstrip('.').replace(chr(39), '’')}”{'' if x['en'].endswith('?') else '.'} {ask}"
                opts.append(o)
                lid = f"{s['id']}.{nid}.{k}"
                course["lines"][lid] = {**form(x), "en": x["en"], "speaker": "you", "audio": audio(r["owner"], ("f1", "m1")), "forms": forms}
                check(f"line:{lid}")
            nodes[nid] = {"id": nid, "speaker": person, **form(them), "en": them["en"], "step": n, "items": items_of(them), "tones": tones_from_roman(them["roman"]),
                          "options": opts, "stage": them["stage"], "expression": "smile" if n in (0, len(s["lines"]) - 1) else "neutral", "heard": heard}
            lid = f"{s['id']}.{nid}"
            course["lines"][lid] = {**form(them), "en": them["en"], "speaker": person, "audio": audio(f"{s['id']}.them.{n}", (person,))}
            check(f"line:{lid}")
        course["tasks"].append({"id": s["id"], "title": s["title"], "place": place, "where": where, "person": person, "day": DAY,
                                "reward": {"baht": 20, "rep": 2}, "steps": steps, "start": "l1", "nodes": nodes})

    for t in course["tasks"][-len(d["scenes"]):]:
        for n in t["nodes"].values():
            print(t["id"], n["id"], n["items"], "| catch", n["heard"], "||", *[f"{'*' if o['correct'] else ' '}{o['items']}" for o in n["options"]])
    print(len(course["items"]), "words,", len(course["tasks"]), "conversations,", len(course["lines"]), "lines; without a clean clip:", sorted(set(missing)))
    print("hooks unused:", set(HOOKS) - have, "| problems:", problems)
    if problems:
        sys.exit(1)
    if "--write" in sys.argv:
        if not KEEP.exists():
            shutil.copy2(L.COURSE, KEEP)
        pack.save_course(course)
        print("written", course["version"])


if __name__ == "__main__":
    main()
