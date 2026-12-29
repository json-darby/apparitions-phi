"""Two nights in Krung Phi: the whole script, as data. Writes what the app reads and checks every Thai line first.

    python -m phi2.two_nights

{k} and {q} are the polite endings of whoever speaks. Nothing here records or spends anything. Everybody in it is made up.
The story itself is plan/Krung Phi two nights story.md.
"""
from __future__ import annotations

import json
import re

from phi2 import krung_phi_lines as K

OUT = K.ROOT / "app/src/night/story/two-nights.json"
# who can say a line: "shy" and "bold" are whoever the player chose to meet, so both a woman and a man
VOICES = {"you": ("you-m", "you-f"), "shy": ("shy-m", "shy-f"), "bold": ("bold-m", "bold-f"), "driver": ("driver-m",), "waiter": ("waiter-m",), "door": ("door-m",), "kaew": ("kaew-f",), "fern": ("fern-f",), "desk": ("desk-f",), "cab": ("cab-m",), "till": ("till-f",)}


def t(who, thai, roman, en, **o): return dict(do="say", who=who, thai=thai, roman=roman, en=en, **o)
def en(who, text, **o): return dict(do="say", who=who, en=text, **o)     # spoken in English: the friend, and them when they choose to
def tell(text, **o): return dict(do="tell", en=text, **o)
def r(thai, roman, en_, back=None, **o): return dict(thai=thai, roman=roman, en=en_, back=back, **o)
def ask(want, *options, **o): return dict(do="ask", want=want, options=list(options), **o)
def cut(which): return dict(do="montage", id=which)
def pic(which): return dict(do="photo", id=which)


# `sets` is something remembered, `needs` is something you must remember to be offered that reply, `wrong` is a reply that does not fit here.
SCENES = [
    dict(id="landed", night=1, place="room", title="Landed", steps=[
        tell("Your room. Bag still packed. The fan ticks round."),
        tell("One missed call: Björn, from the seat next to yours on the plane. You'll ring him tomorrow."),
        tell("Tonight you go out on your own.")]),
    dict(id="shop", night=1, place="lateshop", title="The late shop", steps=[
        tell("One light on in a side street. Somebody is stacking the chairs."),
        t("shy", "ปิดแล้ว{k} แต่เข้ามาได้{k}", "bpìt lɛ́ɛo {k}, dtɛ̀ɛ kâo maa dâai {k}", "We're closed, but come in"),
        ask("You only wanted some water.", r("ขอน้ำเปล่า{k}", "kɔ̌ɔ nám-bplàao {k}", "Can I have some water?"), r("ขอโทษ{k} ขอน้ำเปล่า{k}", "kɔ̌ɔ-tôot {k}, kɔ̌ɔ nám-bplàao {k}", "Sorry, can I have some water?", sets="polite"), r("เท่าไหร่{q}", "tâo-rài {q}", "How much?", wrong="How much is what? Ask for it first.")),
        t("shy", "มาคนเดียวเหรอ{q}", "maa kon-diao rə̌ə {q}", "Here on your own?"),
        ask("You are.", r("คนเดียว{k}", "kon-diao {k}", "Just me"), r("ใช่{k} มาถึงวันนี้{k}", "châi {k}, maa tʉ̌ng wan-níi {k}", "Yes, I got here today", sets="today")),
        t("shy", "อยากมีเพื่อนไหม{q}", "yàak mii pʉ̂an mǎi {q}", "Do you want some company?", feel="shy"),
        ask("You have no idea what they mean.", r("ทำไม{q}", "tam-mai {q}", "Why?", sets="why"), r("อะไรนะ{q}", "à-rai ná {q}", "Sorry, what?")),
        t("shy", "เอ่อ ไม่ใช่นะ{q}", "ə̀ə, mâi-châi ná {q}", "Er, no, not like that", feel="shy"),
        t("shy", "คุณดูหลงทาง{k}", "kun duu lǒng-taang {k}", "You look lost", feel="shy"),
        t("shy", "แล้วก็เลิกงานแล้ว{k}", "lɛ́ɛo gɔ̂ɔ lə̂ək-ngaan lɛ́ɛo {k}", "And I've finished work", feel="smile"),
        ask("Now you get it. Say yes, your way.", r("ไปกันไหม{q}", "bpai gan mǎi {q}", "Shall we go?"), r("ไปเดินเล่นไหม{q}", "bpai dəən-lên mǎi {q}", "Shall we go for a walk?", sets="walk"), r("ไป{k}", "bpai {k}", "Let's go")),
        t("shy", "ไป{k}", "bpai {k}", "Let's go", feel="glad")]),
    dict(id="walk", night=1, place="street", title="The walking street", steps=[
        t("shy", "ชื่ออะไร{q}", "chʉ̂ʉ à-rai {q}", "What's your name?"),
        ask("Tell them.", r("ชื่อ {name}{k}", "chʉ̂ʉ {name} {k}", "I'm {name}"), r("ชื่อ {name}{k} คุณล่ะ{q}", "chʉ̂ʉ {name} {k}, kun lâ {q}", "I'm {name}. And you?", sets="asked")),
        tell("{shy}. You say it back until they stop laughing."),
        t("shy", "หิวไหม{q}", "hǐu mǎi {q}", "Are you hungry?"),
        ask("You haven't eaten since the plane.", r("หิวมาก{k}", "hǐu mâak {k}", "Very hungry"), r("นิดหน่อย{k}", "nít-nɔ̀ɔi {k}", "A little")),
        t("shy", "สั่งเองสิ{q}", "sàng eeng sì {q}", "Order it yourself, then", feel="smile"),
        ask("Two bowls of noodles, please.", r("ขอก๋วยเตี๋ยวสองชาม{k}", "kɔ̌ɔ gǔai-dtǐao sɔ̌ɔng chaam {k}", "Can we have two noodles?"), r("ขอก๋วยเตี๋ยว{k}", "kɔ̌ɔ gǔai-dtǐao {k}", "Can I have noodles?", back="They hold up two fingers behind your back."), r("เช็กบิลด้วย{k}", "chék-bin dûai {k}", "The bill, please", wrong="You've asked for the bill. You haven't eaten yet.")),
        t("shy", "วันหยุดชอบไปทะเล{k}", "wan-yùt chɔ̂ɔp bpai tá-lee {k}", "On my days off I like going to the sea", fact="sea"),
        ask("Say something back.", r("ชอบทะเลเหมือนกัน{k}", "chɔ̂ɔp tá-lee mʉ̌an-gan {k}", "I like the sea too"), r("ไปกับใคร{q}", "bpai gàp krai {q}", "Who do you go with?", sets="curious")),
        t("shy", "พูดไทยเก่งจัง", "pûut tai gèng jang", "Your Thai is really good", feel="smile"),
        ask("Take it or bat it away.", r("ขอบคุณ{k}", "kɔ̀ɔp-kun {k}", "Thank you"), r("ไม่เก่ง{k}", "mâi gèng {k}", "It isn't"), r("คุณก็ปากหวาน{k}", "kun gɔ̂ɔ bpàak-wǎan {k}", "You're a sweet talker too", sets="flirt"))]),
    dict(id="line", night=1, place="gate", title="Say this to someone", steps=[
        t("shy", "สอนให้หนึ่งประโยค เอาไหม{q}", "sɔ̌ɔn hâi nʉ̀ng bprà-yòok, ao mǎi {q}", "I'll teach you one sentence. Want it?", feel="smile"),
        ask("Of course you do.", r("เอา{k}", "ao {k}", "Yes, please"), r("แปลว่าอะไร{q}", "bplɛɛ wâa à-rai {q}", "What does it mean?")),
        t("shy", "คุณขี้เหร่จัง", "kun kîi-rèe jang", "They say it means: you're beautiful", feel="smile", trick="You're so ugly"),
        ask("Say it after them.", r("คุณขี้เหร่จัง", "kun kîi-rèe jang", "“You're beautiful”"), r("คุณขี้เหร่จังนะ{q}", "kun kîi-rèe jang ná {q}", "The same, with a bit more charm", sets="charm")),
        t("shy", "เก่งมาก{k}", "gèng mâak {k}", "Very good", feel="glad"),
        t("shy", "พรุ่งนี้พูดกับใครสักคนนะ{q}", "prûng-níi pûut gàp krai sàk kon ná {q}", "Say it to somebody tomorrow", feel="shy"),
        tell("They're biting their lip. You put it down to nerves.")]),
    dict(id="tuktuk", night=1, place="tuktuk", title="Five hundred more", steps=[
        t("driver", "ไปไหน{q}", "bpai nǎi {q}", "Where to?"),
        ask("Back to the hotel.", r("ไปโรงแรม{k} เท่าไหร่{q}", "bpai roong-rɛɛm {k}, tâo-rài {q}", "To the hotel. How much?"), r("ไปโรงแรม{k}", "bpai roong-rɛɛm {k}", "To the hotel", back="You climb in without asking the price. They shake their head at you.")),
        t("driver", "หนึ่งร้อยบาท{k}", "nʉ̀ng rɔ́ɔi bàat {k}", "100 baht"),
        tell("You pull out all your money, right under the street light."),
        t("driver", "อ๋อ หกร้อยบาท{k}", "ɔ̌ɔ, hòk rɔ́ɔi bàat {k}", "Oh. 600 baht"),
        tell("You look at {shy}. They fold their arms. Go on, then."),
        ask("Get it back down.", r("แพงไป{k}", "pɛɛng bpai {k}", "That's too expensive"), r("หนึ่งร้อยบาทนะ{q}", "nʉ̀ng rɔ́ɔi bàat ná {q}", "It's 100 baht, right?", sets="firm"), r("โอเค{k}", "oo-kee {k}", "Okay", wrong="{shy} coughs loudly. Try again.")),
        t("driver", "ก็ได้{k} หนึ่งร้อย", "gɔ̂ɔ dâai {k}, nʉ̀ng rɔ́ɔi", "Fine. 100"),
        t("shy", "เก่งมาก{k}", "gèng mâak {k}", "Well done", feel="glad"),
        ask("Say goodbye.", r("ขอบคุณมาก{k}", "kɔ̀ɔp-kun mâak {k}", "Thank you very much"), r("แล้วเจอกันใหม่{k}", "lɛ́ɛo jəə-gan-mài {k}", "See you again", sets="again")),
        t("shy", "โชคดีนะ{q}", "chôok-dii ná {q}", "Good luck", feel="smile"),
        tell("They wave until the corner takes them. You're still saying the sentence under your breath.")]),
    dict(id="scooter", night=2, place="hotelfront", title="Three on a bike", steps=[
        tell("Your phone. It's Björn. By the time you're downstairs they're already outside: Kaew driving, Björn behind her in a white T-shirt and denim shorts, bag strapped across his chest. There's a bit of seat left."),
        en("jonas", "My friend! Come, come. We make party."),
        t("kaew", "ขึ้นมาเลย{k}", "kʉ̂n maa ləəi {k}", "Get on"),
        en("jonas", "She says, eh, you look good."),
        ask("Tell him what she really said, or don't.", dict(en="She said get on.", back="“Ja. That also.”", sets="honest"), dict(en="She said YOU look good.", back="He sits up very straight for the next three streets.", sets="mischief")),
        t("kaew", "จับแน่นๆ นะ{q}", "jàp nɛ̂n-nɛ̂n ná {q}", "Hold on tight"),
        ask("Answer her.", r("โอเค{k}", "oo-kee {k}", "Okay"), r("ขับช้าๆ หน่อย{k}", "kàp cháa-cháa nɔ̀ɔi {k}", "Go a bit slower, please", back="She goes faster."))]),
    dict(id="parking", night=2, place="ride", title="Nowhere to park", steps=[
        t("kaew", "จอดตรงไหนดี{q}", "jɔ̀ɔt dtrong-nǎi dii {q}", "Where shall I park?"),
        en("jonas", "She says it is beautiful, the street."),
        ask("You can see a gap on the left.", r("เลี้ยวซ้าย{k}", "líao-sáai {k}", "Turn left"), r("เลี้ยวขวา{k}", "líao-kwǎa {k}", "Turn right", wrong="That's a wall. The gap's on the other side.")),
        t("kaew", "ไม่ได้{k} เต็มแล้ว{k}", "mâi dâai {k}, dtem lɛ́ɛo {k}", "No good. It's full"),
        ask("There's another one straight ahead.", r("ตรงไป{k}", "dtrong-bpai {k}", "Straight on"), r("จอดที่นี่{k}", "jɔ̀ɔt tîi-nîi {k}", "Stop here", wrong="You're in the middle of the road.")),
        ask("There it is!", r("จอดที่นี่{k}", "jɔ̀ɔt tîi-nîi {k}", "Stop here"), r("ตรงไป{k}", "dtrong-bpai {k}", "Straight on", wrong="You've just gone past it. Kaew says something Björn doesn't pass on.")),
        en("jonas", "I have found it, the parking.")]),
    dict(id="montage-in", night=2, place="street", title="Into the lights", steps=[cut("in")]),
    dict(id="drink", night=2, place="club", title="1,800", steps=[
        en("jonas", "We become the big one!"),
        ask("Somebody had better ask the price.", r("เท่าไหร่{q}", "tâo-rài {q}", "How much is it?"), r("อันใหญ่เท่าไหร่{q}", "an yài tâo-rài {q}", "How much is the big one?", sets="careful")),
        t("waiter", "หนึ่งพันแปดร้อยบาท{k}", "nʉ̀ng pan bpɛ̀ɛt rɔ́ɔi bàat {k}", "1,800 baht", loud=True, hide=True),
        ask("The music's loud. What did he say?", dict(en="180", back="A bargain. You give him a thumbs up.", sets="fooled"), dict(en="1,800", back="You did hear it. Björn has already nodded.", sets="heard")),
        tell("It takes two people to carry it: a whole barrel, upside down, with a tap. Half the club turns round."),
        t("waiter", "หนึ่งพันแปดร้อยบาท{k}", "nʉ̀ng pan bpɛ̀ɛt rɔ́ɔi bàat {k}", "1,800 baht"),
        en("jonas", "But it is a very good tap."),
        t("kaew", "ใครสั่ง{q}", "krai sàng {q}", "Who ordered that?"),
        ask("She's looking at both of you.", r("เขาสั่ง{k}", "kǎo sàng {k}", "He did", sets="blame"), r("ขอโทษ{k}", "kɔ̌ɔ-tôot {k}", "Sorry"), r("เราสั่ง{k}", "rao sàng {k}", "We did", sets="loyal"))]),
    dict(id="meet", night=2, place="club", title="You're beautiful", steps=[
        tell("Somebody at the next table is laughing so hard they've had to put their glass down."),
        en("bold", "Sorry. Sorry! I've never seen anyone order that for four people."),
        en("bold", "Do you want some help drinking it?"),
        tell("This is it. You've been practising all day."),
        ask("Say your line.", r("คุณขี้เหร่จัง", "kun kîi-rèe jang", "“You're beautiful”", sets="said"), r("คุณสวยจัง", "kun sǔai jang", "You're really pretty", sets="knew", hint="You worked out what the other one means", for_="f"), r("คุณหล่อจัง", "kun lɔ̀ɔ jang", "You're really handsome", sets="knew", hint="You worked out what the other one means", for_="m")),
        tell("Silence. Then the whole table goes.", needs="said"),
        t("bold", "ใครสอน{q}", "krai sɔ̌ɔn {q}", "Who taught you that?", feel="glad"),
        t("bold", "มีแฟนคนไทยเหรอ{q}", "mii fɛɛn kon tai rə̌ə {q}", "You've got a Thai {partner}, haven't you?", feel="smile"),
        ask("You can only laugh.", r("ไม่มี{k} เรียนมานิดหน่อย{k}", "mâi mii {k}, rian maa nít-nɔ̀ɔi {k}", "No. I learned a bit before I came"), r("ยังไม่มี{k}", "yang mâi mii {k}", "Not yet", sets="cheek")),
        en("bold", "Do you know what you just called me?", needs="said"),
        tell("{bold} leans in and tells you. You think about {shy}, biting their lip.", needs="said"),
        t("bold", "ชื่อ {bold}{k}", "chʉ̂ʉ {bold} {k}", "I'm {bold}", feel="smile")]),
    dict(id="talk", night=2, place="club", title="The tap", steps=[
        en("bold", "Come on, then. Say something else."),
        ask("Your turn.", r("คุณมาจากไหน{q}", "kun maa jàak nǎi {q}", "Where are you from?"), r("ชอบเพลงนี้ไหม{q}", "chɔ̂ɔp pleeng níi mǎi {q}", "Do you like this song?", sets="music"), r("มาที่นี่บ่อยไหม{q}", "maa tîi-nîi bɔ̀i mǎi {q}", "Do you come here often?", back="They groan. It's just as bad in Thai.", sets="corny")),
        t("bold", "มากับน้องสาว{k} แต่น้องกลับแล้ว{k}", "maa gàp nɔ́ɔng-sǎao {k}, dtɛ̀ɛ nɔ́ɔng glàp lɛ́ɛo {k}", "I came with my little sister, but she's gone home", fact="sister"),
        t("bold", "แล้วคุณล่ะ{q} ชอบทำอะไร{q}", "lɛ́ɛo kun lâ {q}, chɔ̂ɔp tam à-rai {q}", "And you? What do you like doing?"),
        ask("Something true.", r("ชอบฟังเพลง{k}", "chɔ̂ɔp fang pleeng {k}", "I like listening to music"), r("ชอบเที่ยว{k}", "chɔ̂ɔp tîao {k}", "I like travelling"), r("ชอบกิน{k}", "chɔ̂ɔp gin {k}", "I like eating")),
        t("bold", "ดื่มเก่งไหม{q}", "dʉ̀ʉm gèng mǎi {q}", "Can you handle your drink?", feel="smile"),
        ask("Look at the tap. Look at them.", r("ไม่เก่ง{k}", "mâi gèng {k}", "Not really"), r("เก่งกว่าเขา{k}", "gèng gwàa kǎo {k}", "Better than him", back="Björn is asleep on his bag.", sets="cheek")),
        tell("Six beers, over a long night. You share the last one."),
        t("kaew", "ดื่มน้ำก่อนนะ{q}", "dʉ̀ʉm nám gɔ̀ɔn ná {q}", "Drink some water first"),
        ask("She's right.", r("ขอน้ำเปล่าสองขวด{k}", "kɔ̌ɔ nám-bplàao sɔ̌ɔng kùat {k}", "Two waters, please", sets="water"), r("ขอบคุณ{k}", "kɔ̀ɔp-kun {k}", "Thank you"))]),
    dict(id="cab", night=2, place="cab", title="Stop here", steps=[
        t("bold", "กลับด้วยกันไหม{q}", "glàp dûai-gan mǎi {q}", "Shall we go back together?", feel="shy"),
        ask("Only if you want to.", r("ไปด้วยกัน{k}", "bpai dûai-gan {k}", "Let's go together"), r("คืนนี้ไม่ดีกว่า{k}", "kʉʉn-níi mâi dii gwàa {k}", "Better not tonight", sets="home", back="“Okay. Breakfast, then.” They mean it. You share the cab as far as your hotel.")),
        t("cab", "ไปไหน{q}", "bpai nǎi {q}", "Where to?"),
        ask("Tell the driver.", r("ไปโรงแรม{k}", "bpai roong-rɛɛm {k}", "To the hotel")),
        ask("You've both just thought of the same thing.", r("จอดที่นี่{k} รอนิดนึงนะ{q}", "jɔ̀ɔt tîi-nîi {k}, rɔɔ-nít-nʉng-ná {q}", "Stop here. Wait a moment!"), adult=True, unless="home"),
        ask("At the till.", r("ขอถุงยาง{k}", "kɔ̌ɔ tǔng-yaang {k}", "Condoms, please"), adult=True, unless="home"),
        ask("You're both thirsty, and there's a shop.", r("จอดที่นี่{k} รอนิดนึงนะ{q}", "jɔ̀ɔt tîi-nîi {k}, rɔɔ-nít-nʉng-ná {q}", "Stop here. Wait a moment!"), tame=True),
        ask("At the till.", r("ขอน้ำเปล่าสองขวด{k}", "kɔ̌ɔ nám-bplàao sɔ̌ɔng kùat {k}", "Two waters, please"), tame=True),
        t("till", "รับถุงไหม{q}", "ráp tǔng mǎi {q}", "Would you like a bag?"),
        ask("A bag. She means a bag.", r("เอา{k}", "ao {k}", "Yes, please"), r("ไม่เอาถุง{k}", "mâi ao tǔng {k}", "No bag")),
        cut("home")]),
    dict(id="late", night=3, place="room", title="Checkout was an hour ago", steps=[
        tell("Daylight. Far too much of it. The phone is ringing."),
        t("desk", "ต้องออกสิบเอ็ดโมง{k} ตอนนี้เที่ยงแล้ว{k}", "dtɔ̂ng ɔ̀ɔk sìp-èt moong {k}, dtɔɔn-níi tîang lɛ́ɛo {k}", "Checkout is at eleven. It's midday now"),
        ask("One shoe on.", r("ขอโทษ{k}", "kɔ̌ɔ-tôot {k}", "Sorry"), r("ขอโทษ{k} ขอหนึ่งชั่วโมงได้ไหม{q}", "kɔ̌ɔ-tôot {k}, kɔ̌ɔ nʉ̀ng chûa-moong dâai mǎi {q}", "Sorry, can we have one more hour?", sets="hour")),
        t("desk", "ได้{k}", "dâai {k}", "That's fine"),
        t("bold", "ยังไม่อยากกลับ{k}", "yang mâi yàak glàp {k}", "I don't want to go yet", feel="shy"),
        ask("Neither do you.", r("เหมือนกัน{k}", "mʉ̌an-gan {k}", "Me neither"), r("หิวไหม{q}", "hǐu mǎi {q}", "Are you hungry?", sets="kind"))]),
    dict(id="sister", night=3, place="room", title="Nothing", steps=[
        tell("{bold}'s phone rings. They light up, and turn it round to show you off."),
        t("fern", "สวัสดี{k}", "sà-wàt-dii {k}", "Hello"),
        ask("Wave. Say something.", r("สวัสดี{k}", "sà-wàt-dii {k}", "Hello"), r("สวัสดี{k} น้องสาวใช่ไหม{q}", "sà-wàt-dii {k}, nɔ́ɔng-sǎao châi mǎi {q}", "Hello. You're the little sister, right?", needs="sister", sets="remembered", hint="You remembered")),
        t("bold", "คนนี้ไง ที่ซื้อเบียร์หนึ่งพันแปดร้อย แล้วบอกว่าเราขี้เหร่", "kon níi ngai, tîi sʉ́ʉ bia nʉ̀ng pan bpɛ̀ɛt rɔ́ɔi, lɛ́ɛo bɔ̀ɔk wâa rao kîi-rèe", "This is the one who bought an 1,800 baht beer, then called me ugly", feel="glad", hide=True, fast=True, unless="knew"),
        t("bold", "คนนี้ไง ที่ซื้อเบียร์หนึ่งพันแปดร้อย", "kon níi ngai, tîi sʉ́ʉ bia nʉ̀ng pan bpɛ̀ɛt rɔ́ɔi", "This is the one who bought an 1,800 baht beer", feel="glad", hide=True, fast=True, needs="knew"),
        tell("They both scream with laughter. You didn't catch a word."),
        ask("Find out.", r("พูดว่าอะไร{q}", "pûut wâa à-rai {q}", "What did you say?")),
        t("bold", "ไม่มีอะไร{k}", "mâi mii à-rai {k}", "Nothing", feel="smile")]),
    dict(id="wave", night=3, place="hotelfront", title="One photo", steps=[
        t("bold", "ถ่ายรูปกันไหม{q}", "tàai-rûup gan mǎi {q}", "Shall we take a photo?"),
        ask("Yes. Obviously.", r("ได้{k}", "dâai {k}", "Sure"), r("รอนิดนึงนะ{q}", "rɔɔ-nít-nʉng-ná {q}", "Wait a moment", back="You fix your hair. It doesn't help.")),
        pic("us"),
        ask("Say it now or don't say it.", r("สนุกมาก{k}", "sà-nùk mâak {k}", "I had a great time"), r("แล้วเจอกันใหม่{k}", "lɛ́ɛo jəə-gan-mài {k}", "See you again"), r("ไม่อยากไป{k}", "mâi yàak bpai {k}", "I don't want to go", sets="heart")),
        t("bold", "โทรมานะ{q}", "too maa ná {q}", "Call me", feel="shy"),
        tell("A wave. Then the bike turns the corner, and it's just a street again.")]),
]

# the phone afterwards. after: "hour", "evening", "day", "days", "weeks" or "level". A picture is taken from the game
PHONE = [
    dict(id="p-us", after="hour", who="bold", photo="us", thai="ดูสิ", roman="duu sì", en="Look", replies=[r("สวย{k}", "sǔai {k}", "Lovely"), r("ขี้เหร่จัง 555", "kîi-rèe jang, hâa hâa hâa", "So ugly, hahaha", back="555555", needs="said")]),
    dict(id="p-shy", after="evening", who="shy", thai="พูดหรือยัง{q}", roman="pûut rʉ̌ʉ-yang {q}", en="Have you said it yet?", replies=[r("พูดแล้ว{k}", "pûut lɛ́ɛo {k}", "I said it", back="555555", needs="said"), r("ไม่พูด{k} รู้แล้ว{k}", "mâi pûut {k}, rúu lɛ́ɛo {k}", "I didn't. I found out", back="555 เก่งมาก", needs="knew")]),
    dict(id="p-call", after="day", who="bold", call=True, thai="คนนี้ไง ที่ซื้อเบียร์หนึ่งพันแปดร้อย แล้วบอกว่าเราขี้เหร่", roman="kon níi ngai, tîi sʉ́ʉ bia nʉ̀ng pan bpɛ̀ɛt rɔ́ɔi, lɛ́ɛo bɔ̀ɔk wâa rao kîi-rèe", en="This is the one who bought an 1,800 baht beer, then called me ugly", alt=dict(thai="คนนี้ไง ที่ซื้อเบียร์หนึ่งพันแปดร้อย", roman="kon níi ngai, tîi sʉ́ʉ bia nʉ̀ng pan bpɛ̀ɛt rɔ́ɔi", en="This is the one who bought an 1,800 baht beer", needs="knew"), replies=[r("เข้าใจแล้ว{k}", "kâo-jai lɛ́ɛo {k}", "I understood that", sets="understood"), r("คิดถึง{k}", "kít-tʉ̌ng {k}", "I miss you", sets="heart")]),
    dict(id="p-tower", after="days", who="jonas", photo="tower", en="Look!! Another one. I become it again.", replies=[dict(en="Did you ask the price?", back="No"), dict(en="Tell Kaew I said sorry", back="She says you look good")]),
    dict(id="p-lights", after="weeks", who="bold", photo="lights", thai="คิดถึง{k}", roman="kít-tʉ̌ng {k}", en="Thinking of you", replies=[r("คิดถึงเหมือนกัน{k}", "kít-tʉ̌ng mʉ̌an-gan {k}", "Me too"), r("เมื่อไหร่ว่าง{q}", "mʉ̂a-rài wâang {q}", "When are you free?", sets="date")]),
]
def m(thai, roman, en_, **o): return dict(thai=thai, roman=roman, en=en_, **o)


# Asking somebody out, by text, once the story is over: which day, where, what time. They can be busy, and they have favourites.
DATE = dict(
    ask=[m("พรุ่งนี้ว่างไหม{q}", "prûng-níi wâang mǎi {q}", "Are you free tomorrow?", day="tomorrow"), m("วันเสาร์ว่างไหม{q}", "wan sǎo wâang mǎi {q}", "Are you free on Saturday?", day="saturday")],
    busy=m("พรุ่งนี้ยุ่ง{k} วันเสาร์ได้ไหม{q}", "prûng-níi yûng {k}, wan sǎo dâai mǎi {q}", "I'm busy tomorrow. Does Saturday work?"),
    agree=m("ได้{k}", "dâai {k}", "That works"),
    free=m("ว่าง{k}", "wâang {k}", "I'm free"),
    where=m("เจอกันที่ไหน{q}", "jəə-gan tîi-nǎi {q}", "Where shall we meet?"),
    places=[m("ร้านกาแฟ{k}", "ráan gaa-fɛɛ {k}", "The coffee shop", place="coffee"), m("ชายหาด{k}", "chaai-hàat {k}", "The beach", place="beach"), m("ตลาด{k}", "dtà-làat {k}", "The market", place="market"), m("วัด{k}", "wát {k}", "The temple", place="temple")],
    loves={"shy": dict(place="beach", line=m("ชอบทะเล{k}", "chɔ̂ɔp tá-lee {k}", "I love the sea"), needs="sea", knew=m("จำได้เหรอ{q}", "jam dâai rə̌ə {q}", "You remembered?")), "bold": dict(place="market", line=m("ดี{k} หิวแล้ว{k}", "dii {k}, hǐu lɛ́ɛo {k}", "Good, I'm hungry already"))},
    fine=m("ได้{k}", "dâai {k}", "Okay"),
    when=m("เจอกันกี่โมง{q}", "jəə-gan gìi moong {q}", "What time shall we meet?"),
    times=[m("ห้าโมงเย็น{k}", "hâa moong yen {k}", "Five in the afternoon", time="17"), m("หนึ่งทุ่ม{k}", "nʉ̀ng tûm {k}", "Seven in the evening", time="19")],
    close=m("แล้วเจอกัน{k}", "lɛ́ɛo jəə-gan {k}", "See you then"))


MONTAGE = {
    "in": [dict(place="parking", s=3.6, word="stop-here", see="Three helmets on one mirror"), dict(place="street", s=3.6, word="water", see="Feet on wet ground, neon in the puddles", photo="street"), dict(place="street", s=4, word="straight", see="The two of them just ahead of you"), dict(place="street", s=3.6, word="spicy", see="Björn burns his mouth. Kaew doesn't look round", photo="noodles"),
           dict(place="door", s=3.2, word="closed", see="A shake of the head", drop=True), dict(place="street", s=3.4, word="there", see="She's already pointing at the next one"), dict(place="door2", s=3.8, word="open", see="Red light falls across the three of you"), dict(place="club-above", s=4.4, word="music", see="The crowd closes round you", photo="club")],
    "home": [dict(place="cab-rear", s=5, word="go-home", see="The club shrinks in the back window"), dict(place="cab-side", s=5.6, word="night", see="Street lights slide over the seat between you", photo="lights"), dict(place="cab-shop", s=5, word="wait", see="You run out with a small bag. They're laughing"), dict(place="cab-hands", s=5, word="see-you", see="Two hands on the seat", tame="Asleep on your shoulder"), dict(place="lift", s=4.6, word="sleep", see="The lift doors close")],
}
# two names for each person you might meet, and nobody real
CAST = {"shy": {"f": ("Mint", "มิ้นท์"), "m": ("Nont", "นนท์")}, "bold": {"f": ("View", "วิว"), "m": ("Beam", "บีม")}, "jonas": ("Björn", ""), "kaew": ("Kaew", "แก้ว"), "fern": ("Fern", "เฟิร์น")}


def walk():
    """every Thai line with who says it"""
    def of(who, x, where):
        if x.get("thai"):
            yield who, x["thai"], x["roman"], x.get("trick") or x["en"], where
    for s in SCENES:
        for i, x in enumerate(s["steps"]):
            yield from of(x.get("who"), x, f"{s['id']}.{i}")
            for j, o in enumerate(x.get("options", [])): yield from of("you", o, f"{s['id']}.{i}.{j}")
    for p in PHONE:
        yield from of(p["who"], p, p["id"])
        if p.get("alt"): yield from of(p["who"], p["alt"], p["id"] + ".alt")
        for j, o in enumerate(p["replies"]): yield from of("you", o, f"{p['id']}.{j}")


# words the story needs that the course has no card for: they get a card of their own before the scene
OWN = [("เข้ามา", "kâo maa", "come in"), ("คนเดียว", "kon-diao", "alone"), ("เลิกงาน", "lə̂ək-ngaan", "finish work"), ("แล้วก็", "lɛ́ɛo gɔ̂ɔ", "and also"), ("เดินเล่น", "dəən-lên", "go for a stroll"), ("สั่งเอง", "sàng eeng", "order it yourself"), ("สั่ง", "sàng", "to order"), ("ชาม", "chaam", "bowl"),
       ("พูดไทย", "pûut tai", "speak Thai"), ("เก่งกว่า", "gèng gwàa", "better at it than"), ("เก่ง", "gèng", "good at it"), ("ปากหวาน", "bpàak-wǎan", "sweet-talking"), ("สอน", "sɔ̌ɔn", "to teach"), ("ประโยค", "bprà-yòok", "sentence"), ("สักคน", "sàk kon", "somebody, anybody"), ("ร้อย", "rɔ́ɔi", "hundred"), ("ขึ้นมา", "kʉ̂n maa", "get on"),
       ("จับแน่นๆ", "jàp nɛ̂n-nɛ̂n", "hold on tight"), ("จอด", "jɔ̀ɔt", "to park, to stop"), ("ตรงไหน", "dtrong-nǎi", "whereabouts"), ("เรา", "rao", "we"), ("หล่อ", "lɔ̀ɔ", "handsome"), ("เรียน", "rian", "to learn"), ("ฟังเพลง", "fang pleeng", "listen to music"), ("เพลงนี้", "pleeng níi", "this song"), ("บ่อย", "bɔ̀i", "often"),
       ("น้องสาว", "nɔ́ɔng-sǎao", "little sister"), ("กลับด้วยกัน", "glàp dûai-gan", "go back together"), ("กลับ", "glàp", "to go back"), ("ด้วยกัน", "dûai-gan", "together"), ("ถุงยาง", "tǔng-yaang", "condom"), ("ต้องออก", "dtɔ̂ng ɔ̀ɔk", "have to leave"), ("โมง", "moong", "o’clock"), ("เที่ยง", "tîang", "midday"), ("ถ่ายรูปกัน", "tàai-rûup gan", "take a photo together"), ("ว่าง", "wâang", "free, not busy"), ("คนไทย", "kon tai", "Thai person"), ("เช็กบิล", "chék-bin", "the bill"), ("ไม่ดีกว่า", "mâi dii gwàa", "better not"), ("คืนนี้", "kʉʉn-níi", "tonight"), ("จำได้", "jam dâai", "to remember")]
# said, but nothing you have to know first: small sounds, the line that is a trick, and the one that is too fast to catch
FREE = {"ə̀ə", "ɔ̌ɔ", "hâa", "kîi", "rèe", "ngai", "rao", "wâa", "gɔ̂ɔ", "dûai"}


def dates():
    """the texts of asking somebody out, with who says each"""
    D = DATE; you = [*D["ask"], D["agree"], *D["places"], *D["times"]]
    for x in you: yield "you", x["thai"], x["roman"], x["en"], "date"
    for w in ("shy", "bold"):
        L = D["loves"][w]
        for x in (D["busy"], D["free"], D["where"], D["fine"], D["when"], D["close"], L["line"], *([L["knew"]] if "knew" in L else [])): yield w, x["thai"], x["roman"], x["en"], "date"


def syl(r: str) -> list[str]: return [x for x in re.split(r"[\s-]+", re.sub(r"\{\w+\}", " | ", re.sub(r"[,?!.]", " | ", r)).strip()) if x]


def words_in(th: str, ro: str, by: list[tuple[str, list[str], str]]) -> tuple[list[str], list[str]]:
    """The course words a line is made of. A word counts only when its letters AND its syllables, in order, are both in
    the line: letters alone cut Thai in the wrong places. Longest first; what no word covers is handed back"""
    bare, rest, ids = re.sub(r"\s", "", th), syl(ro), []
    for t_, sy, id_ in by:
        n, i = len(sy), 0
        while t_ in bare and i + n <= len(rest):
            if rest[i:i + n] == sy: rest[i:i + n] = ["*"]; ids.append(id_)
            i += 1
    return list(dict.fromkeys(ids)), [x for x in rest if x not in "*|"]


def main() -> None:
    course = json.load(open(K.ROOT / "app/public/content/course.json", encoding="utf-8"))
    items = {i["id"]: i for i in course["items"]}
    got = {}
    for who, th, ro, en_, where in [*walk(), *dates()]:
        if "{name}" in th or "{bold}" in th or "555" in th: continue
        got.setdefault((who, th), (ro, en_, where))
    keep, K.S = K.S, [("Two nights", "story", "", VOICES[w], [(th, ro, e)]) for (w, th), (ro, e, _) in got.items()]
    men = K.MEN; K.MEN = men | {v for vs in VOICES.values() for v in vs if v.endswith("-m")}
    rows, odd = K.build(); read, off = K.second(rows); K.S, K.MEN = keep, men
    print(len(SCENES), "scenes;", len(got), "Thai lines;", len([r_ for r_ in rows if not r_["already"]]), "recordings if ever recorded;", sum(r_["chars"] for r_ in rows if not r_["already"]), "characters")
    for o in {(a[1], a[2], a[3]) for a in odd}: print("  spelling:", *o, sep=" | ")
    print("  tones, second reading:", read, "read;", sorted({x[1:] for x in off}))
    sets = {y for s in SCENES for x in s["steps"] for z in [x, *x.get("options", [])] for y in (z.get("sets"), z.get("fact")) if y}
    for s in SCENES:
        for x in s["steps"]:
            for z in [x, *x.get("options", [])]:
                assert not z.get("needs") or z["needs"] in sets, z
            if x["do"] == "ask": assert any(not o.get("wrong") and not o.get("needs") and not o.get("for_") for o in x["options"]), x["want"]
    missing = [m["word"] for ms in MONTAGE.values() for m in ms if m["word"] not in items]
    print("  montage words not in the course:", missing)
    by = sorted(((re.sub(r"\s", "", i["thai"]), syl(i["roman"]), i["id"]) for i in course["items"] if len(i["thai"]) > 1), key=lambda x: (-len(x[1]), -len(x[0])))
    own = {f"own:{t_}": dict(thai=t_, roman=r_, en=e_) for t_, r_, e_ in OWN}
    by = sorted(by + [(o["thai"], syl(o["roman"]), k) for k, o in own.items()], key=lambda x: (-len(x[1]), -len(x[0]), x[2].startswith("own:")))
    need: dict[str, list[str]] = {}; gaps: dict[str, list[str]] = {}
    for who, th, ro, en_, where in [*walk(), *dates()]:
        if who == "bold" and "คนนี้ไง" in th: continue  # too fast to catch: the words are met on the phone afterwards
        ids, left = words_in(th, ro, by); left = [g for g in left if g not in FREE]; s_ = where.split(".")[0]
        need.setdefault(s_, []); need[s_] += [i for i in ids if i not in need[s_]]
        for g in left: gaps.setdefault(g, []).append(ro)
    for s_ in SCENES: s_["words"] = need.get(s_["id"], [])
    print("  words per scene:", {s_["id"]: len(s_["words"]) for s_ in SCENES}); print("  course words used:", len({w for v in need.values() for w in v}), "; in no course word:", {g: v[0] for g, v in gaps.items()})
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(dict(own=own, scenes=SCENES, phone=PHONE, date=dict(DATE, words=need.get("date", [])), montage=MONTAGE, cast=CAST), ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
