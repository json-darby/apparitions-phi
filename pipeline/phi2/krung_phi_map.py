"""How every conversation in a Krung Phi shop goes: what they can say, what you can say back, and where it leads.

    python -m phi2.krung_phi_map       check that every line is in krung_phi_lines or already in the course, then write the map

Nothing here records anything or spends anything.
"""
from __future__ import annotations

import json
import re

from phi2 import krung_phi_lines as K

# (what this step is, what they say, [what you can say]). An empty first part of theirs means it is your move
Step = tuple[str, list[str], list[str]]
HELLO: Step = ("Hello", ["สวัสดี{k} เชิญ{k}"], ["สวัสดี{k}"])
STUCK = ["พูดอีกทีได้ไหม{q}", "พูดช้าๆ หน่อย{k}", "ไม่เข้าใจ{k}"]
MORE: Step = ("Anything else", ["เอาอะไรเพิ่มไหม{q}"], ["แค่นี้{k}"])
BYE: Step = ("Goodbye", ["ขอบคุณ{k} แล้วเจอกันใหม่นะ{q}"], ["ขอบคุณ{k}", "ขอบคุณมาก{k}", "แล้วเจอกันใหม่{k}"])


def pay(*price: str) -> list[Step]:
    return [("How much", list(price), ["เท่าไหร่{q}"]), ("Paying", ["เงินสดหรือสแกน{q}"], ["เงินสด{k}", "สแกน{k}", "นี่{k}"])]


READY: Step = ("Handing it over", ["รอสักครู่นะ{q}", "ได้แล้ว{k}"], ["ขอบคุณ{k}"])
JUST: Step = ("Only looking", ["ดูก่อนได้{k}"], ["ดูเฉยๆ {k}"])
HOT = ["ลาเต้", "แฟลตไวท์", "คาปูชิโน่", "มอคค่า"]
COLD = ["ลาเต้เย็น", "อเมริกาโน่เย็น", "กาแฟเย็น", "ชาไทยเย็น"]

MAP: list[tuple[str, str, list[Step]]] = [
    ("Coffee shop", "Order any of the nine drinks your way.", [HELLO, JUST,
        ("What you want", ["เอาอะไรดี{q}"], [f"ขอ{d}{{k}}" for d in HOT] + [f"ขอ{d}ร้อน{{k}}" for d in HOT] + ["ขอเอสเพรสโซ่{k}"] + [f"ขอ{d}{{k}}" for d in COLD]),
        ("Hot or iced (only if you didn't say, and it comes both ways)", ["ร้อนหรือเย็น{q}"], ["ร้อน{k}", "เย็น{k}"]),
        ("How sweet, how strong", ["หวานปกติไหม{q}"], ["ปกติ{k}", "หวานน้อย{k}", "ไม่ใส่น้ำตาล{k}", "ไม่เข้มมาก{k}"]),
        ("They check it", [f"{d}ร้อนนะ{{q}}" for d in HOT] + ["เอสเพรสโซ่นะ{q}"] + [f"{d}นะ{{q}}" for d in COLD], ["ใช่{k}", "ไม่ใช่{k}"]), MORE,
        ("Here or to take away", ["กินที่นี่หรือกลับบ้าน{q}"], ["กินที่นี่{k}", "กลับบ้าน{k}"]), *pay("เจ็ดสิบบาท{k}"), READY, BYE]),
    ("Noodle shop", "A bowl of noodles, the way you like it.", [HELLO, ("What you want", ["เอาอะไรดี{q}"], ["ขอก๋วยเตี๋ยว{k}", "ขอน้ำเปล่า{k}"]), ("Which noodles", ["เส้นเล็กหรือเส้นใหญ่{q}"], ["เส้นเล็ก{k}", "เส้นใหญ่{k}"]),
        ("Which meat", ["ใส่หมูหรือไก่{q}"], ["ใส่หมู{k}", "ใส่ไก่{k}"]), ("Spicy or not", ["เอาเผ็ดไหม{q}"], ["เผ็ดนิดหน่อย{k}", "ไม่เผ็ด{k}", "เผ็ดมาก{k}"]), MORE, READY, *pay("ห้าสิบบาท{k}"), BYE]),
    ("Pad thai", "Pad thai with prawns or chicken.", [HELLO, ("What you want", ["เอาอะไรดี{q}"], ["ขอผัดไทย{k}"]), ("Prawns or chicken", ["ใส่กุ้งหรือไก่{q}"], ["ใส่กุ้ง{k}", "ใส่ไก่{k}"]), ("Spicy or not", ["เอาเผ็ดไหม{q}"], ["เผ็ดนิดหน่อย{k}", "ไม่เผ็ด{k}", "เผ็ดมาก{k}"]),
        ("Here or to take away", ["กินที่นี่หรือกลับบ้าน{q}"], ["กินที่นี่{k}", "กลับบ้าน{k}"]), *pay("หกสิบบาท{k}"), READY, BYE]),
    ("Restaurant", "A table, dinner and the bill.", [HELLO, ("A table", ["กี่คน{q}"], ["คนเดียว{k}", "สองคน{k}"]), ("What you want", ["เอาอะไรดี{q}"], ["ขอดูเมนูหน่อย{k}", "ขอข้าวผัด{k}", "ขอต้มยำกุ้ง{k}", "ขอน้ำเปล่า{k}"]), ("Can you eat spicy food", ["กินเผ็ดได้ไหม{q}"], ["กินได้{k}", "ไม่ค่อยได้{k}"]), MORE,
        ("Handing it over", ["รอสักครู่นะ{q}", "ได้แล้ว{k}"], ["ขอบคุณ{k}", "อร่อยมาก{k}"]), ("The bill", ["ทั้งหมดสองร้อยบาท{k}"], ["เช็กบิลด้วย{k}"]), ("Paying", ["เงินสดหรือสแกน{q}"], ["เงินสด{k}", "สแกน{k}", "นี่{k}"]), BYE]),
    ("24-hour shop", "Water, a toastie, a bag.", [HELLO, ("Finding something", ["อยู่ตรงนั้น{k}", "หมดแล้ว{k} ขอโทษ{k}"], ["น้ำเปล่าอยู่ที่ไหน{q}", "มียากันยุงไหม{q}"]), ("Heat it up (the toastie only)", ["อุ่นไหม{q}"], ["อุ่น{k}", "ไม่ต้อง{k}"]), ("A bag", ["รับถุงไหม{q}"], ["เอาถุง{k}", "ไม่เอาถุง{k}"]), *pay("สี่สิบบาท{k}"), BYE]),
    ("Fruit shop", "Taste it, then buy a kilo.", [HELLO, JUST, ("What you want", ["เอาอะไรดี{q}"], ["ขอมะม่วง{k}", "ขอแตงโม{k}"]), ("A taste", ["ลองชิมไหม{q}"], ["หวานไหม{q}", "อร่อยมาก{k}"]), ("They answer", ["หวานมาก{k}"], ["เอาหนึ่งกิโล{k}"]), ("How many kilos (if you didn't say)", ["เอากี่กิโล{q}"], ["เอาหนึ่งกิโล{k}", "เอาสองกิโล{k}"]), *pay("สี่สิบบาท{k}"), BYE]),
    ("Red bar and blue bar", "A drink, and another one.", [HELLO, ("What you want", ["ดื่มอะไรดี{q}"], ["ขอเบียร์{k}", "ขอน้ำเปล่า{k}"]), ("Small or large (beer only)", ["ขวดเล็กหรือขวดใหญ่{q}"], ["เอาขวดเล็ก{k}", "เอาขวดใหญ่{k}"]), ("Handing it over", ["ได้แล้ว{k}"], ["ขอบคุณ{k}", "ชนแก้ว{k}"]), ("Another one (beer only)", ["เอาอีกขวดไหม{q}"], ["เอาอีกขวด{k}", "พอแล้ว{k}"]), *pay("หนึ่งร้อยบาท{k}"), BYE]),
    ("Thai massage and foot massage", "Choose, say how hard, and say if it hurts.", [HELLO, ("What you want", ["นวดอะไรดี{q}"], ["อยากนวดไทย{k}", "อยากนวดเท้า{k}"]), ("How long", ["นวดกี่ชั่วโมง{q}"], ["หนึ่งชั่วโมง{k}", "สองชั่วโมง{k}"]), ("Feet first (foot massage)", ["ล้างเท้าก่อนนะ{q}"], []),
        ("How hard", ["เจ็บไหม{q}"], ["ไม่เจ็บ{k}", "เจ็บนิดหน่อย{k}", "เบาหน่อย{k}", "แรงหน่อย{k}"]), *pay("สามร้อยบาท{k}"), BYE]),
    ("Pharmacy", "Say what's wrong, and get something for it. Mai's own recorded conversations stay as they are.", [HELLO, ("What's wrong", ["เป็นอะไรมา{q}"], ["ปวดหัว{k}", "ปวดท้อง{k}", "เจ็บคอ{k}", "เป็นไข้{k}"]), ("Allergies", ["แพ้ยาไหม{q}"], ["ไม่แพ้{k}", "แพ้{k}"]), ("How to take it", ["กินหลังอาหารนะ{q}"], ["กินวันละกี่ครั้ง{q}"]), ("They answer", ["วันละสามครั้ง{k}"], ["ขอบคุณ{k}"]), *pay("สี่สิบบาท{k}"), BYE]),
    ("Tailor", "Choose a colour, get measured, come back tomorrow.", [HELLO, JUST, ("What you want", ["ตัดอะไรดี{q}"], ["อยากตัดสูท{k}"]), ("Which colour", ["เอาสูทสีอะไร{q}"], ["เอาสีดำ{k}", "เอาสีน้ำเงิน{k}"]), ("Measuring", ["ขอวัดตัวหน่อย{k}"], ["ได้{k}"]), ("When it will be ready", ["เสร็จพรุ่งนี้{k}"], ["เสร็จเมื่อไหร่{q}"]), ("How much", ["สามพันบาท{k}"], ["เท่าไหร่{q}"]), ("Haggling", ["ลดไม่ได้{k}", "สองพันห้าร้อยบาท{k}"], ["ลดได้ไหม{q}", "โอเค{k}"]), ("Paying", ["เงินสดหรือสแกน{q}"], ["เงินสด{k}", "สแกน{k}", "นี่{k}"]), BYE]),
    ("Bike rental", "Rent a scooter for a few days.", [HELLO, ("What you want", ["เอาคันไหนดี{q}"], ["อยากเช่ามอเตอร์ไซค์{k}", "เอาคันนี้{k}"]), ("How long", ["เช่ากี่วัน{q}"], ["วันเดียว{k}", "สามวัน{k}"]), ("Licence", ["ขอดูใบขับขี่หน่อย{k}"], ["นี่{k}"]), ("How much", ["วันละสองร้อยบาท{k}"], ["วันละเท่าไหร่{q}"]), ("Paying", ["เงินสดหรือสแกน{q}"], ["เงินสด{k}", "สแกน{k}"]), ("Off you go", ["ขี่ดีๆ นะ{q}"], ["ขอบคุณ{k}"])]),
    ("Hotel", "Check in and find your room.", [HELLO, ("A booking", ["จองห้องไว้ไหม{q}"], ["จองแล้ว{k}", "ยังไม่ได้จอง{k}"]), ("Your passport", ["ขอดูพาสปอร์ตหน่อย{k}"], ["นี่{k}"]), ("How many nights", ["กี่คืน{q}"], ["คืนเดียว{k}", "สองคืน{k}"]), ("Your key", ["นี่กุญแจ{k}"], ["ขอบคุณ{k}", "อาหารเช้ากี่โมง{q}"]), ("They answer", ["เจ็ดโมงเช้า{k}"], ["ขอบคุณ{k}"])]),
    ("Department store", "Try it on, ask the size and the price.", [HELLO, JUST, ("On sale", ["วันนี้ลดราคา{k}"], ["เท่าไหร่{q}"]), ("Trying it on", ["ลองได้นะ{q}"], ["ลองได้ไหม{q}", "ใหญ่ไป{k}", "เล็กไป{k}"]), *pay("สามร้อยบาท{k}"), BYE]),
    ("Offices", "Short: they're closed, or you're visiting someone.", [HELLO, ("Who for (when they're open)", ["มาหาใคร{q}"], ["มาหาเพื่อน{k}"]), ("Closed (late at night)", ["ปิดแล้ว{k}"], ["เปิดกี่โมง{q}"]), ("They answer", ["เก้าโมงเช้า{k}"], ["ขอบคุณ{k}"])]),
    ("Apartments", "The doorman, when you come home.", [("You're late", ["กลับดึกนะ{q}"], ["สนุกมาก{k}", "เหนื่อยมาก{k}"]), ("Good night", ["ฝันดีนะ{q}"], ["ฝันดี{k}"])]),
    ("Hospital", "Say where it hurts, then wait.", [HELLO, ("Where it hurts", ["เจ็บตรงไหน{q}"], ["เจ็บตรงนี้{k}", "ปวดหัว{k}", "ปวดท้อง{k}"]), ("Since when", ["เจ็บตั้งแต่เมื่อไหร่{q}"], ["ตั้งแต่เมื่อวาน{k}", "ตั้งแต่วันนี้{k}"]), ("Waiting", ["นั่งรอตรงนี้นะ{q}"], ["ขอบคุณ{k}", "รอนานไหม{q}"]), ("They answer", ["ไม่นาน{k}"], ["ขอบคุณ{k}"])]),
    ("The pier", "Buy a ticket to the island.", [("Hello", ["สวัสดี{k} ไปเกาะไหม{q}"], ["สวัสดี{k}", "ไป{k}"]), ("How many", ["กี่คน{q}"], ["คนเดียว{k}", "สองคน{k}"]), ("Which ticket", ["เอาตั๋วเที่ยวเดียวหรือตั๋วไปกลับ{q}"], ["เที่ยวเดียว{k}", "ไปกลับ{k}"]), ("How much", ["ทั้งหมดสามร้อยบาท{k}"], ["เท่าไหร่{q}", "นี่{k}"]), ("Getting on", ["ขึ้นเรือได้เลย{k}", "เดินทางปลอดภัยนะ{q}"], ["ขอบคุณ{k}"])]),
    ("The walking street", "Someone outside a bar says hello. Flirty, never explicit, and a no is always fine. Needs your yes on the words.", [("They call you over", ["แวะก่อนไหม{q}"], ["ได้{k}", "แค่เดินเล่น{k}", "ไว้คราวหน้านะ{q}"]), ("Getting to know you", ["มาจากไหน{q}", "มาคนเดียวเหรอ{q}"], ["มาจากอังกฤษ{k}", "คนเดียว{k}", "มากับเพื่อน{k}"]),
        ("A compliment", ["พูดไทยเก่งจัง", "หล่อจัง", "สวยจัง"], ["ขอบคุณ{k}", "คุณก็ปากหวาน{k}"]), ("Teasing", ["ปากหวานนะ{q}", "เหมือนเคยเจอกันมาก่อน", "ล้อเล่นนะ{q}"], ["จริงเหรอ{q}"]), ("Moving on", ["ไม่เป็นไร{k} ไว้เจอกันใหม่นะ{q}"], ["ไว้คราวหน้านะ{q}", "แล้วเจอกันใหม่{k}"])]),
]
# what your answer changes: (shop, when, what happens, the lines it needs)
ROUTES: list[tuple[str, str, str, list[str]]] = [
    ("Coffee shop", "You say no when they check it", "Back to what you want. Only the part you change is asked again.", ["เอาอะไรดี{q}"]),
    ("Coffee shop", "The price", "Every drink is 70 baht.", ["เจ็ดสิบบาท{k}"]),
    ("Noodle shop", "The price", "50 baht. Water comes with it.", ["ห้าสิบบาท{k}"]),
    ("Pad thai", "The price", "60 baht, prawns or chicken.", ["หกสิบบาท{k}"]),
    ("Restaurant", "You can't eat spicy food", "The tom yam comes mild. They say it back to you.", ["ไม่เผ็ดนะ{q}"]),
    ("Restaurant", "The price", "Fried rice 80, tom yam 120, both 200. Water comes with it.", ["แปดสิบบาท{k}", "หนึ่งร้อยยี่สิบบาท{k}", "ทั้งหมดสองร้อยบาท{k}"]),
    ("24-hour shop", "You ask for something they've run out of", "They say sorry, and you can still buy the rest.", ["หมดแล้ว{k} ขอโทษ{k}"]),
    ("24-hour shop", "The price", "Water or a toastie is 40 baht, both 80.", ["สี่สิบบาท{k}", "แปดสิบบาท{k}"]),
    ("Fruit shop", "The price", "40 baht a kilo, so two kilos is 80.", ["สี่สิบบาท{k}", "แปดสิบบาท{k}"]),
    ("Red bar and blue bar", "You order water", "No question about size. 40 baht.", ["สี่สิบบาท{k}"]),
    ("Red bar and blue bar", "The price", "Small 100, large 150. Two of them: 200 or 300. After two they don't offer another.", ["หนึ่งร้อยบาท{k}", "หนึ่งร้อยห้าสิบบาท{k}", "สองร้อยบาท{k}", "สามร้อยบาท{k}"]),
    ("Thai massage and foot massage", "You say softer, harder or it hurts", "They change it, then ask if this is better. You can say just right, or ask again.", ["แบบนี้ดีไหม{q}", "กำลังดี{k}"]),
    ("Thai massage and foot massage", "The price", "300 baht an hour, so two hours is 600.", ["สามร้อยบาท{k}", "หกร้อยบาท{k}"]),
    ("Pharmacy", "You say you're allergic", "They ask which medicine, then give you a different one.", ["แพ้ยาอะไร{q}", "แพ้ยาเพนิซิลลิน{k}", "งั้นเอาตัวนี้นะ{q}"]),
    ("Tailor", "You haggle", "They say no once, then drop from 3,000 to 2,500. You can say okay, or thank them and leave.", ["ลดไม่ได้{k}", "สองพันห้าร้อยบาท{k}"]),
    ("Bike rental", "The price", "200 baht a day, so three days is 600.", ["วันละสองร้อยบาท{k}", "หกร้อยบาท{k}"]),
    ("Hotel", "You haven't booked", "They have a room, and tell you the price.", ["มีห้องว่าง{k} คืนละแปดร้อยบาท{k}"]),
    ("Department store", "It's too big or too small", "They bring another size and ask if it fits.", ["มีอีกขนาด{k}", "พอดีไหม{q}", "พอดี{k}"]),
    ("The pier", "The price", "150 baht each way for each person: 150, 300 or 600.", ["ทั้งหมดหนึ่งร้อยห้าสิบบาท{k}", "ทั้งหมดสามร้อยบาท{k}", "ทั้งหมดหกร้อยบาท{k}"]),
    ("The walking street", "You say yes", "They show you in, and the bar's own conversation starts.", ["เชิญเลย{k}"]),
    ("The walking street", "You say next time", "They say no problem, straight away, and it ends friendly. They don't ask twice.", ["ไม่เป็นไร{k} ไว้เจอกันใหม่นะ{q}"]),
]
# what a line means here, where the course's own English is for something else
HERE = {"พอแล้ว{k}": "That's enough, thanks", "ได้{k}": "Sure", "แพ้{k}": "Yes, I am", "ปวดท้อง{k}": "I have a stomach ache", "เจ็บคอ{k}": "I have a sore throat", "เป็นไข้{k}": "I have a fever", "ลดได้ไหม{q}": "Can you lower the price?", "ชนแก้ว{k}": "Cheers"}
YOU_START = ("How much", "Only looking", "Finding something", "When it will be ready", "Haggling", "The bill")
# who speaks where it isn't the shop staff
WHOSE = {"The pier": ("seller-m",), "The walking street": K.HOSTS}


def main() -> None:
    course = json.load(open(K.ROOT / "app/public/content/course.json", encoding="utf-8"))
    n = lambda s: re.sub(r"\s", "", s)
    mine, info = {v: set() for v in ("you-m", "you-f", "staff-m", "staff-f", "seller-m", *K.HOSTS)}, {}
    for _, _, _, who, lines in K.S:
        for t, r, en in lines:
            info.setdefault(n(t), (r, en))
            for v in who:
                if v in mine:
                    mine[v].add(n(t))
    for t in course["lines"].values():
        for a in t.get("audio") or {}:
            v = {"m1": "you-m", "f1": "you-f"}.get(a.split(".")[0])
            if v:
                f = (t.get("forms") or {}).get(v[-1]) or t
                for tail, tok in (("ครับ", "{k}"), ("ค่ะ", "{k}"), ("คะ", "{q}"), ("ครับ", "{q}")):
                    if f["thai"].endswith(tail):
                        mine[v].add(n(f["thai"][: -len(tail)] + tok))
    for i in course["items"]:
        if i.get("polite"):
            for v, a in (("you-m", "m1"), ("you-f", "f1")):
                if i["media"]["audio"].get(a + ".normal"):
                    mine[v] |= {n(i["thai"] + "{k}"), n(i["thai"] + "{q}")}
    gaps: dict[tuple[str, str], list[str]] = {}
    for shop, _, steps in MAP:
        for _, them, you in [*steps, ("Stuck", [], STUCK)]:
            for side, ls in (("staff", them), ("you", you)):
                for t in ls:
                    if not all(n(t) in mine[v] for v in (K.YOU if side == "you" else WHOSE.get(shop, K.STAFF))):
                        gaps.setdefault((side, t), []).append(shop)
    # a line for the shops that no conversation uses is a line nobody would hear
    used = {n(t) for _, _, steps in MAP for _, a, b in steps for t in [*a, *b]} | {n(t) for t in STUCK + ["พูดอีกทีได้ไหม{q}", "ขอโทษ{k} เอาอะไรนะ{q}"]} | {n(t) for r in ROUTES for t in r[3]}
    for g, _, _, who, lines in K.S:
        if who in (K.STAFF, K.YOU) and not g.startswith(("The pier", "The walking")):
            for t, _, _ in lines:
                if n(t) not in used:
                    print("  never used:", g, "|", t)
    for shop, _, _, ls in ROUTES:
        assert shop in {x[0] for x in MAP}, shop
        for t in ls:
            who = [K.YOU, WHOSE.get(shop, K.STAFF)]
            if not any(all(n(t) in mine[v] for v in w) for w in who):
                gaps.setdefault(("route", t), []).append(shop)
    print(len(MAP), "conversations;", sum(len(s) for *_, s in MAP), "steps;", len(gaps), "lines with nothing behind them")
    for (side, t), shops in gaps.items():
        print(" ", side, t, "|", ", ".join(dict.fromkeys(shops)))
    if not gaps:
        write_md(info, course)


def write_md(info: dict[str, tuple[str, str]], course: dict) -> None:
    n, say, sr = (lambda s: re.sub(r"\s", "", s)), (lambda t: t.replace("{k}", "(ครับ/ค่ะ)").replace("{q}", "(ครับ/คะ)")), (lambda t: re.sub(r" ?\{[kq]\}", "", t))
    for i in course["items"]:
        for tok in ("{k}", "{q}"):
            info.setdefault(n(i["thai"] + tok), (i["roman"], i["en"]))
    for l in course["lines"].values():
        f = (l.get("forms") or {}).get("m") or l
        if f["thai"].endswith("ครับ"):
            for tok in ("{k}", "{q}"):
                info.setdefault(n(f["thai"][:-4] + tok), (re.sub(r" kráp$", "", f.get("roman") or l.get("roman") or ""), l.get("en") or ""))

    def gloss(t: str) -> str:
        e = HERE.get(t) or re.sub(r"^[A-Z0-9][^:(]*: ", "", info[n(t)][1])
        return e[:1].upper() + e[1:]

    def cell(ls: list[str]) -> str:
        return "<br>".join(f"{say(t)} · *{sr(info[n(t)][0])}* · {gloss(t)}" for t in ls) or "(nothing to say)"
    o = ["# Krung Phi: every conversation, step by step", "", "27 December 2026. **A map to agree on. Nothing here is recorded or built, and nothing gets recorded until you say so.**", "",
         f"{len(MAP)} conversations, {sum(len(s) for *_, s in MAP)} steps. A check confirms that every line on both sides is written down, with none missing.", "",
         "## How it should follow you", "",
         "1. **It listens for the whole exchange**, not one word: hello, what you want, answers, how much, thank you and goodbye.", "2. **Any order.** Say *kɔ̌ɔ laa-dtêe rɔ́ɔn, wǎan nɔ́ɔi* in one go and it skips the questions you've already answered.",
         "3. **It checks before it acts.** They repeat your order back, and you can say no and change it.", "4. **Small slips don't stop you.** A missing *kráp* or *kâ*, or a wobbly tone, still gets through. It never marks your tones in the middle of a conversation.",
         "5. **When it isn't sure it asks**, in Thai, the way a person would. It never guesses. After two misses, your choices appear on screen.", "6. **You can always say** again, slower, or I don't understand. They say the line again, slower, with the English shown.",
         "7. **Saying nothing is fine.** They wait, then ask once more. Nobody walks off.", "8. **You can tap instead** at every step, and switch between talking and tapping.", "9. **You can leave politely** at any step with thank you or goodbye.", "10. **No surprise words.** Anything you haven't met gets its own card before they use it.", "11. **It listens on the phone.** Nothing you say is kept or sent anywhere.", "",
         "Whether a phone can follow whole sentences this way isn't proven yet. It gets tested on voices it has never heard before anything is promised.", "", "## At any step", "", "| You say | They |", "|---|---|",
         f"| {cell(STUCK)} | say their last line again, slower |", f"| (they didn't catch it) | {cell(['ขอโทษ{k} เอาอะไรนะ{q}'])} |", "", "In the tables, a man says the first ending and a woman the second. Several lines in one box are choices, or follow each other.", ""]
    for name, what, steps in MAP:
        o += [f"## {name}", "", what, "", "| Step | They say | You can say |", "|---|---|---|"] + [f"| {t}{' *(you speak first)*' if t in YOU_START else ''} | {cell(a)} | {cell(b)} |" for t, a, b in steps] + [""]
        r = [x for x in ROUTES if x[0] == name]
        if r:
            o += ["**What your answer changes**", "", "| When | What happens | Lines |", "|---|---|---|"] + [f"| {w} | {h} | {cell(ls)} |" for _, w, h, ls in r] + [""]
    o += ["## Still to map", "", "- **The dating story, two nights.** The story has to be agreed first.", "- **The club.** After that, because the story lives there.", "- **Where you're from.** The walking street only has England so far. It needs a short list of countries, or yours from Settings.",
          "- **The people at the 12 main places** already have recorded conversations. Each needs matching to where you stand, as the coffee shop's is.", "- **Prices** here are my suggestions. The signs in the shops will be made to match them.", ""]
    (K.ROOT / "plan/Krung Phi conversation map.md").write_text("\n".join(o), encoding="utf-8")


if __name__ == "__main__":
    main()
