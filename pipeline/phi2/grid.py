"""Phi 2: the course grid. The single source of truth for levels, themes and topics.

Every topic id is permanent once it ships (users' progress is stored against it). Every existing item, pattern and
conversation in course.json belongs to exactly one topic; `check()` proves it.

    python -m phi2.grid          # check the grid against the course and print the report
"""

from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

LEVELS = [
    (1, "Survive", "Get through a simple exchange with key words and politeness."),
    (2, "Get by", "Handle the everyday transactions on your own."),
    (3, "Handle it", "Deal with things going wrong."),
    (4, "Chat", "Have a short real conversation."),
    (5, "Connect", "Hold a longer, warmer conversation."),
]

THEMES = [
    ("sounds", "Sounds & manners"),
    ("numbers", "Numbers & time"),
    ("stay", "Stay"),
    ("eat", "Eat & drink"),
    ("move", "Get around"),
    ("buy", "Buy"),
    ("people", "People"),
]

# Tools used in every place, not places on the trail: always open, never needed for a level scene, shown on their own above
# the path with how far you can go (app/src/phi2/fundamentals.ts holds the ladders).
FUNDAMENTALS = {"numbers.count", "numbers.prices", "numbers.clock", "numbers.days"}

# (id, theme, level, title, side, adult, needs)  -- "needs" are other topic ids that must reach 60% first.
# The topic directly below in the same theme is always needed too (added automatically).
TOPICS = [
    ("sounds.tones", "sounds", 1, "Tones by ear", False, False, []),
    ("sounds.polite", "sounds", 1, "Polite words", False, False, []),
    ("sounds.questions", "sounds", 2, "Questions, yes and no", False, False, []),
    ("sounds.tone-pairs", "sounds", 3, "Tone pairs", False, False, []),
    ("sounds.softeners", "sounds", 4, "Softeners", False, False, []),
    ("sounds.natural", "sounds", 5, "Sounding natural", False, False, []),

    ("numbers.count", "numbers", 1, "Counting", False, False, []),
    ("numbers.prices", "numbers", 2, "Money", False, False, []),
    ("numbers.clock", "numbers", 2, "Telling the time", False, False, []),
    ("numbers.days", "numbers", 3, "Days", False, False, ["numbers.clock"]),
    ("numbers.when", "numbers", 4, "When? Plans and times", False, False, []),
    ("numbers.past-future", "numbers", 5, "Past and future", False, False, []),

    ("stay.airport", "stay", 1, "Airport, SIM and phone", False, False, ["numbers.count"]),
    ("stay.check-in", "stay", 2, "Hotel check-in", False, False, ["numbers.prices"]),
    ("stay.problems", "stay", 3, "Something's wrong", False, False, []),
    ("stay.tips", "stay", 4, "Signs and local tips", False, False, []),
    ("stay.longer", "stay", 5, "Staying longer", False, False, []),

    ("eat.point-order", "eat", 1, "Point and order", False, False, []),
    ("eat.your-way", "eat", 2, "Food your way", False, False, []),
    ("eat.seven-eleven", "eat", 2, "7-Eleven", True, False, ["numbers.count"]),
    ("eat.allergies", "eat", 3, "Allergies and complaints", False, False, []),
    ("eat.bar", "eat", 3, "Bar", True, False, []),
    ("eat.food-talk", "eat", 4, "Talking about food", False, False, []),
    ("eat.friends", "eat", 5, "Eating with Thai friends", False, False, []),

    ("move.taxi", "move", 1, "Taxi basics", False, False, []),
    ("move.meter-grab", "move", 2, "Meter and Grab", False, False, ["numbers.prices"]),
    ("move.directions", "move", 3, "Directions", False, False, ["sounds.questions"]),
    ("move.fares", "move", 3, "Tuk-tuk and baht-bus fares", True, False, ["numbers.prices"]),
    ("move.travel", "move", 4, "Boats, trains and scooters", False, False, ["numbers.clock"]),
    ("move.day-trips", "move", 5, "Day trips", False, False, []),

    ("buy.how-much", "buy", 1, "How much?", False, False, ["numbers.count"]),
    ("buy.how-many", "buy", 2, "How many", False, False, []),
    ("buy.pharmacy", "buy", 2, "Pharmacy", True, False, ["sounds.questions"]),
    ("buy.bargain", "buy", 3, "Bargaining", False, False, []),
    ("buy.symptoms", "buy", 3, "Describing symptoms", True, False, ["buy.pharmacy"]),
    ("buy.clothes", "buy", 4, "Clothes, sizes, colours", False, False, []),
    ("buy.cannabis", "buy", 4, "Cannabis shop (18+)", True, True, []),
    ("buy.services", "buy", 5, "Massage and services", False, False, []),

    ("people.name", "people", 1, "Name and where from", False, False, []),
    ("people.small-talk", "people", 2, "Small talk", False, False, []),
    ("people.family", "people", 3, "Family", False, False, []),
    ("people.compliments", "people", 3, "Compliments", True, False, []),
    ("people.temples", "people", 4, "Temples and manners", False, False, []),
    ("people.opinions", "people", 5, "Opinions and jokes", False, False, []),
    ("people.dating", "people", 5, "Dating (18+)", True, True, ["people.compliments"]),
]

LEVEL_SCENES = {
    1: ("level-1", "Your first evening", ["taxi-stop-here", "hotel-hello", "food-water", "bar-small-talk"]),
    2: ("level-2", "A day on your own", ["d2d-hotel", "d2d-taxi", "d2d-food", "d2d-market", "d2d-pharmacy", "d2d-bar"]),
    3: ("level-3", "When it goes wrong", ["hotel-lost-passport", "help-someone", "station-lost-property"]),
    4: ("level-4", "A night out talking", ["night-out-plan", "meters-running-1", "meters-running-2"]),
    5: ("level-5", "A day with Thai friends", ["cafe-chat", "taxi-day-trip", "dinner-for-six", "second-meeting", "after-hours-1", "after-hours-2"]),
}

# Existing conversations that become a topic's own scene (step 5). Several can serve one topic.
TASKS = {
    "sounds.polite": ["hotel-hello"],
    "stay.airport": ["sim-seven-days", "taxi-meter"],
    "eat.point-order": ["food-water"],
    "buy.how-much": ["market-mango"],
    "move.taxi": ["taxi-stop-here"],
    "people.name": ["bar-small-talk"],
    "numbers.clock": ["taxi-tomorrow"],
    "stay.check-in": ["hotel-checkin", "hotel-wifi"],
    "eat.your-way": ["food-fried-rice", "food-take-away", "food-papaya"],
    "buy.how-many": ["market-count"],
    "buy.pharmacy": ["pharmacy-headache"],
    "move.directions": ["hotel-toilet"],
    "eat.bar": ["bar-beer"],
    "eat.allergies": ["pharmacy-allergy", "wrong-order"],
    "buy.bargain": ["market-shirt"],
    "stay.problems": ["hotel-complaint", "hotel-problems", "hotel-lost-passport"],
    "buy.symptoms": ["clinic-visit"],
    "numbers.when": ["bar-closing-time"],
    "eat.food-talk": ["market-sweet", "cafe-chat"],
    "buy.clothes": ["clothes-shop"],
    "buy.cannabis": ["shop-talk"],
    "move.travel": ["book-a-boat", "book-train", "scooter-hire"],
    "move.day-trips": ["taxi-day-trip", "airline-desk"],
    "stay.longer": ["change-money"],
    "numbers.past-future": ["food-my-day"],
    "eat.seven-eleven": ["seven-eleven-toastie"],
    "buy.services": ["massage-one-hour"],
    "move.fares": ["baht-bus"],
    "people.temples": ["temple-visit"],
    "numbers.days": ["which-day"],
}

# Items (words and phrases) by topic.
ITEMS = {
    # words you will use this week, each one a tone away from another you know: near/far, white/rice/news, new/not, fee, face
    "sounds.tones": "near far shirt white mai-new value-or-fee face dog",
    "sounds.polite": "hello goodbye i-female i-male kha-question kha-statement khrap nice-to-meet-you sorry thank-you you never-mind "
                     "please excuse-me-to-get-attention yes no noi dont-understand speak-slowly-please how-do-you-say say-it-again "
                     "what-does-it-mean understand speak",
    "sounds.questions": "what isnt-it mai-q or-not how where yet who why which or-not-yet dai cannot know mai-not",
    "sounds.tone-pairs": "mai-wood tiger horse",
    "sounds.softeners": "softening-particle-na particle-for-so-jang urging-particle-si emphasis-particle-loei really-checking seriously "
                        "go-ahead of-course sure-why-not it-cant-be-helped",
    "sounds.natural": "i-formal-female please-formal thank-you-very-much congratulations well-done hello-on-the-phone whos-calling "
                      "can-you-hear-me may-i-ask hear practise it-seems really-truly completely speak-louder",

    "numbers.count": "n0 n1 n2 n3 n4 n5 n6 n7 n8 n9 n10 n11 n15 n20 n21 n30 n40 n50 n80 the-pattern-for-12-to-99 n100 half first",
    "numbers.prices": "baht the-pattern-for-prices n1000 n10000 n100000 a-million banknote coin dollar pound-money",
    "numbers.clock": "morning afternoon evening night clock-word-for-1-to-5-a-m clock-word-for-afternoon-hours clock-word-for-evening-hours "
                     "clock-word-for-morning-hours day-24-hours hour minute what-time early late now",
    "numbers.days": "today tomorrow yesterday week month every-day public-holiday new-year",
    "numbers.when": "when later always sometimes ago just-now still will before since in-progress go-out-for-fun meet cancel "
                    "change-plans are-you-free shall-we-go would-you-like-to what-time-shall-we-meet where-shall-we-meet invite "
                    "count-me-in id-love-to maybe-next-time ill-be-a-bit-late are-you-coming maybe probably if",
    "numbers.past-future": "already last-night last-week this-morning next-time never-have-done have-ever-done first-of-all finally "
                           "in-the-end next-in-a-story suddenly and-then so-then after-that remember",

    "stay.airport": "airport passport mobile-phone the-pattern-for-phone-numbers my-phone-battery-is-dead send-a-message call-back phone "
                    "toilet where-is-the-toilet",
    "stay.check-in": "hotel booking check-in key name night-counting-nights-of-a-stay room breakfast wifi-password floor luggage towel sleep",
    "stay.problems": "air-conditioning broken clean dirty hot-water blanket change-rooms doesnt-work light-lamp noisy send-someone-up "
                     "shower fix lost-something lost-property-office thief police compensation refund forget leave-behind quiet",
    "stay.tips": "restaurant men-on-a-sign women-on-a-sign danger no-entry no-smoking wet-floor cashier free-no-charge-on-a-sign "
                 "sale-on-a-sign tickets-on-a-sign entrance exit pull push please-be-quiet map",
    "stay.longer": "bank cash-machine exchange-money exchange-rate fee the-machine-kept-my-card withdraw insurance",

    "eat.point-order": "khaw ill-take-this-one water rice coffee iced hot ice no-ice no-sugar sugar tea milk the-bill-please the-bill "
                       "one-more egg chicken pork fried-rice pad-thai gin drink ao",
    "eat.your-way": "spicy not-spicy little-spicy very-spicy less-spicy is-this-spicy less-sweet not-too-strong not-too-salty eat-here "
                    "take-away without vegetarian noodles curry soup papaya-salad sticky-rice grilled-chicken fish shrimp beef "
                    "vegetables iced-black-coffee iced-thai-tea how-much-altogether keep-the-change menu hungry full sit with",
    "eat.seven-eleven": "bag-carrier-bag receipt",
    "eat.allergies": "allergic-to peanuts seafood instead",
    "eat.bar": "bar beer cheers one-more-round what-are-you-drinking music drunk club dance live-music rooftop-bar",
    "eat.food-talk": "delicious its-delicious salty sour sweet what-do-you-recommend cafe north-eastern-food northern-food southern-food like",
    "eat.friends": "my-treat share-dishes split-the-bill one-each another-plate-of-rice table-for-six",

    "move.taxi": "taxi go-to use-the-meter-please stop-here here there straight left right slow-down fast side-street bpai come stop "
                 "lets-go use",
    "move.meter-grab": "turn corner traffic-light traffic-jam motorbike-taxi how-long arrive depart wait wait-a-moment",
    "move.directions": "where-is behind between bridge downstairs in-front-of inside lift next-to opposite outside upstairs lost-my-way "
                       "walk look-for find be-at at to from keep-going",
    "move.fares": "tuk-tuk bus ticket one-way return-ticket",
    "move.travel": "boat speedboat pier island life-jacket when-does-the-last-boat-leave skytrain station train platform seat timetable "
                   "lower-berth upper-berth",
    "move.day-trips": "beach big-waves sea mountain river city countryside go-snorkelling swim trip flight boarding-pass gate next-flight "
                      "delayed cancelled overweight-luggage miss-a-flight-or-train sunscreen crowded photo",

    "buy.how-much": "market how-much how-much-this expensive cheap ill-take-it i-dont-want-it just-looking cash card buy pay mango banana "
                    "coconut watermelon orange have-or-there-is look take this that",
    "buy.how-many": "how-many cl-bottle cl-glass cl-plate cl-thing cl-vehicle cl-animal cl-person cl-room cl-box cl-time cl-bag cl-set "
                    "more less a-little too-much very big small give",
    "buy.pharmacy": "pharmacy medicine headache it-hurts sick stomach-ache fever after-meals twice-a-day",
    "buy.bargain": "reduce too-expensive last-price youre-good-at-bargaining prices-are-going-up change-money-back shop closed souvenir "
                   "open close",
    "buy.symptoms": "doctor clinic hospital cough diarrhoea dizzy feel-sick-nauseous sore-throat emergency help-calling-for-help ambulance "
                    "call-an-ambulance accident bleeding injured someone-fainted are-you-okay dont-move fire ill-get-help be-careful help",
    "buy.clothes": "clothes another-colour bigger smaller try-on fits-well fitting-room shoes size too-big too-small trousers backpack "
                   "wallet black long short-length more-than less-than the-most equally-as-as",
    "buy.cannabis": "cannabis cannabis-shop do-i-need-a-prescription how-strong-is-it i-dont-want-any is-it-legal-here "
                    "not-allowed-it-is-forbidden where-can-i-smoke",
    "buy.services": "",

    "people.name": "whats-your-name where-are-you-from come-from country england i-speak-a-little-thai first-time on-holiday "
                   "been-here-before i-like-thailand work-job be",
    "people.small-talk": "how-are-you im-fine see-you-again friend weather rain busy tired cold good okay fun happy do see come-back "
                         "want-to-do see-you im-going-now no-thank-you go-home and or also but only",
    "people.family": "family married single age how-old he-or-she they everyone aunt-older-woman-bpaa older-person-phii "
                     "uncle-older-man-lung younger-person-nawng boyfriend-or-girlfriend home-town neighbour kind",
    "people.compliments": "beautiful cute you-have-a-nice-smile funny tall short-height lucky smile laugh",
    "people.temples": "temple monk take-off-shoes pray festival lantern",
    "people.opinions": "i-feel i-think-so-too in-my-opinion i-dont-think-so agree it-depends thats-right true not-true no-way joke "
                       "just-kidding dont-tease-me news i-dont-know-much-about-that lets-change-the-subject secret surprised worried "
                       "angry annoyed nervous relaxed stressed excited bored sad bad unforgettable miss-someone different same say-that "
                       "tell because interesting",
    "people.dating": "can-i-buy-you-a-drink can-i-sit-here i-had-a-good-time im-not-interested im-with-someone "
                     "no-problem-accepting-a-no can-i-have-your-number i-like-talking-to-you is-that-okay can-i-hold-your-hand "
                     "can-i-walk-you-home date-a-romantic-evening-out id-like-to-take-it-slowly im-comfortable im-not-comfortable "
                     "is-this-okay-for-you message-me-when-you-get-home not-tonight please-stop respect",
}

# Recorded 22 Dec 2026 (new_script.json, words_into_course.py): what each topic still lacked, taught after the words above.
NEW_ITEMS = {
    "eat.seven-eleven": "heat-up want-a-bag no-bag anything-else are-you-a-member plain-water bread straw spoon chopsticks scan-to-pay pay-by-card "
        "top-up mosquito-spray",
    "buy.services": "massage thai-massage foot-massage oil-massage per-hour softer harder just-right laundry wash-and-iron per-kilo ready-when "
        "pick-up-laundry haircut shorter-than-this not-too-short wash-hair tip",
    "numbers.days": "monday tuesday wednesday thursday friday saturday sunday weekend which-day date-of-month next-week next-month "
        "day-after-tomorrow birthday year january february march april may june july august september october november december",
    "stay.airport": "sim-card mobile-data unlimited-data phone-number how-many-days where-staying bag-missing call-a-car pickup-point "
        "gate-or-door arrivals departures queue-up immigration",
    "move.fares": "songthaew do-you-pass per-person hire-the-whole-car press-the-bell get-off-here get-on-where deal its-full bus-stop "
        "two-people",
    "move.travel": "rent-a-scooter per-day deposit not-leaving-passport helmet driving-licence scratch photo-to-keep fill-the-tank petrol "
        "flat-tyre broken-down return-the-bike drive-slowly",
    "people.temples": "the-wai dress-politely cover-shoulders shorts wrap-cloth may-i-go-in photos-okay no-photos do-not-touch buddha-image "
        "make-merit donate incense candle flowers",
    "sounds.softeners": "im-off-then hang-on friendly-yes and-you not-really this-is-the-one thatll-do maybe-so",
    "eat.allergies": "didnt-order-this not-pork-chicken gone-cold not-cooked too-salty hair-in-it not-here-yet waited-long can-you-change-it "
        "make-it-again bill-is-wrong",
    "sounds.tone-pairs": "unlucky mat forest younger-aunt thick trade leg galangal rice-field",
    "numbers.prices": "n200 n500 n2000 n5000",
}
for _t, _ids in NEW_ITEMS.items():
    ITEMS[_t] = f"{ITEMS[_t]} {_ids}".strip()

PATTERNS = {
    "eat.point-order": "p-i-have-x p-khaw p-i-want-x p-this-one-that-one",
    "sounds.questions": "p-x-is-description p-mai-not p-not-description p-x-is-not-y p-mai-q p-x-or-not p-what-is-x p-who",
    "buy.how-much": "p-there-is-x p-there-is-no-x p-how-much p-do-you-have-x",
    "eat.your-way": "p-i-dont-want-x p-a-little-more-x-or-less-x p-x-is-very-description",
    "people.small-talk": "p-i-want-to-do-x p-x-is-y",
    "sounds.polite": "p-can-i-do-x p-please-do-x",
    "move.taxi": "p-go-to-x",
    "move.meter-grab": "p-turn-at-x p-cannot-verb",
    "buy.how-many": "p-how-many-x p-number-classifier p-count p-how-many-classifier",
    "move.directions": "p-x-is-at-y p-where-is-x p-x-is-near-or-far-from-y p-x-is-next-to-y",
    "numbers.when": "p-when p-will-do-x p-am-doing-x p-shall-we-do-x p-would-you-like-to-come-and-x-with-me p-if-x-then-y",
    "numbers.past-future": "p-did-x-yesterday p-havent-done-x-yet p-did-x-already p-have-you-ever-done-x p-first-x-then-y-finally-z "
                           "p-next-time-i-will-x",
    "stay.check-in": "p-can-you-do-x-for-me",
    "numbers.clock": "p-at-time",
    "eat.food-talk": "p-i-like-x p-i-like-to-do-x p-would-you-like-x",
    "people.name": "p-come-from-x",
    "people.opinions": "p-because-x p-i-feel-x p-i-think-that-x p-i-dont-think-that-x p-he-said-that-x",
    "buy.clothes": "p-x-more-than-y p-the-most-x p-the-same-as-x p-x-is-a-bit-more-y-than-z",
    "stay.problems": "p-please-do-x-and-then-y p-i-left-x-at-y",
    "move.travel": "p-what-time-does-x-leave p-how-long-does-it-take-to-get-to-x-by-y",
    "eat.friends": "p-x-for-n-people p-x-is-a-and-b",
    "buy.symptoms": "p-i-have-had-x-since-y p-quick-x p-please-dont-do-x",
    "sounds.softeners": "p-x-na-softened p-x-really-checking p-so-x-jang",
    "sounds.natural": "p-done-x-yet p-may-i-ask-x",
    "stay.longer": "p-i-want-to-change-x-into-y",
    "move.day-trips": "p-x-is-delayed-by-n-hours",
    "people.dating": "p-is-it-okay-if-x",
}

# What a topic still lacks. Empty since 22 Dec 2026: the first set of gaps is written, recorded and in.
GAPS: dict[str, str] = {}


def topic_ids() -> list[str]:
    return [t[0] for t in TOPICS]


def check(course: dict) -> list[str]:
    """Every course item, pattern and task is in exactly one place; every id named here exists."""
    problems: list[str] = []
    ids = set(topic_ids())
    if len(ids) != len(TOPICS):
        problems.append("duplicate topic ids")
    for t in TOPICS:
        if t[1] not in dict(THEMES):
            problems.append(f"{t[0]}: unknown theme {t[1]}")
        for need in t[6]:
            if need not in ids:
                problems.append(f"{t[0]}: needs unknown topic {need}")
    for table, name in ((ITEMS, "items"), (PATTERNS, "patterns"), (TASKS, "tasks"), (GAPS, "gaps")):
        for k in table:
            if k not in ids:
                problems.append(f"{name}: unknown topic {k}")

    def flat(table: dict) -> list[str]:
        out: list[str] = []
        for v in table.values():
            out += v.split() if isinstance(v, str) else list(v)
        return out

    for kind, table, src in (("item", ITEMS, course["items"]), ("pattern", PATTERNS, course["patterns"])):
        placed = flat(table)
        have = {x["id"] for x in src}
        dup = [k for k, n in Counter(placed).items() if n > 1]
        problems += [f"{kind} placed twice: {k}" for k in dup]
        problems += [f"{kind} not in course: {k}" for k in sorted(set(placed) - have)]
        problems += [f"{kind} not placed: {k}" for k in sorted(have - set(placed))]
    # a level scene may play a topic's conversation again (Level 1's does), but nothing is used twice as either one
    level_tasks = [x for v in LEVEL_SCENES.values() for x in v[2]]
    tasks = flat(TASKS) + level_tasks
    have_t = {x["id"] for x in course["tasks"]}
    problems += [f"task placed twice: {k}" for used in (flat(TASKS), level_tasks) for k, n in Counter(used).items() if n > 1]
    problems += [f"task not in course: {k}" for k in sorted(set(tasks) - have_t)]
    problems += [f"task not placed: {k}" for k in sorted(have_t - set(tasks))]
    return problems


def report(course: dict) -> str:
    rows = []
    for (tid, theme, lvl, title, side, adult, needs) in TOPICS:
        n_items = len(ITEMS.get(tid, "").split())
        n_pat = len(PATTERNS.get(tid, "").split())
        scenes = len(TASKS.get(tid, []))
        flag = ("side" if side else "core") + (", 18+" if adult else "")
        gap = " · GAP: " + GAPS[tid] if tid in GAPS else ""
        rows.append(f"L{lvl} {theme:8} {tid:22} {title:30} {flag:10} words {n_items:3}  patterns {n_pat:2}  scenes {scenes}{gap}")
    lv = Counter(t[2] for t in TOPICS)
    core = Counter(t[2] for t in TOPICS if not t[4])
    head = f"{len(TOPICS)} topics · per level {dict(sorted(lv.items()))} · core per level {dict(sorted(core.items()))}"
    return head + "\n" + "\n".join(sorted(rows))


def main() -> int:
    root = Path(__file__).resolve().parents[2]
    course = json.loads((root / "app/public/content/course.json").read_text(encoding="utf-8"))
    problems = check(course)
    print(report(course))
    print(f"\n{len(problems)} problems")
    for p in problems:
        print("  -", p)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
