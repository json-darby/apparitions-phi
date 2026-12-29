"""Every line of Thai the city still needs a recording for. The one place it is written down.

    python -m phi2.krung_phi_lines            check every line, then write the list for people (md) and for recording (csv)

{k} is krap / kha at the end of a statement, {q} krap / kha at the end of a question or after na.
Nothing here records anything or spends anything.
"""
from __future__ import annotations

import csv
import json
import re
from pathlib import Path

from phi2 import new_script_check as C, roman_style as R
from phi_pipeline.thai import tones as T

ROOT = Path(__file__).resolve().parents[2]
YOU, STAFF, WORD = ("you-f", "you-m"), ("staff-f", "staff-m"), ("voice-f", "voice-m")
WHO = {"you-f": "you, a woman", "you-m": "you, a man", "staff-f": "shop staff, a woman", "staff-m": "shop staff, a man", "voice-f": "the course's woman", "voice-m": "the course's man",
       "host-f": "a second host, a woman", "seller-m": "the ticket seller, a man", "nok": "Nok", "ploy": "Ploy", "mai": "Mai", "fah": "Fah", "lek": "Lek", "ton": "Ton", "bank": "Bank"}
MEN = {"you-m", "staff-m", "voice-m", "seller-m", "lek", "ton", "bank"}
HOSTS, CAST = ("fah", "host-f", "bank"), ("nok", "ploy", "mai", "fah", "lek", "ton", "bank")

# now: shown on screen today with no sound. next: for what is being built. ask: the owner has not said yes to the words yet
S: list[tuple[str, str, str, tuple[str, ...], list[tuple[str, str, str]]]] = [
    ("Names on the shop doors", "now", "Shown over the door and inside, silent today.", WORD, [
        ("ร้านสะดวกซื้อ", "ráan-sà-dùak-sʉ́ʉ", "convenience store"), ("ผลไม้", "pǒn-lá-mái", "fruit"), ("ตัดสูท", "dtàt-sùut", "suits made to measure"),
        ("สำนักงาน", "sǎm-nák-ngaan", "offices"), ("ห้างสรรพสินค้า", "hâang-sàp-pá-sǐn-káa", "department store"), ("อพาร์ตเมนต์", "à-páat-mén", "apartments")]),
    ("Names of the drinks", "now", "Shown close up in the coffee shop, silent today. Iced Thai tea is recorded.", WORD, [
        ("ลาเต้", "laa-dtêe", "latte"), ("แฟลตไวท์", "flɛ̂ɛt-wai", "flat white"), ("คาปูชิโน่", "kaa-bpuu-chí-nôo", "cappuccino"), ("เอสเพรสโซ่", "èet-prêet-sôo", "espresso"),
        ("มอคค่า", "mɔ̂ɔk-kâa", "mocha"), ("ลาเต้เย็น", "laa-dtêe yen", "iced latte"), ("อเมริกาโน่เย็น", "à-mee-rí-gaa-nôo yen", "iced americano"), ("กาแฟเย็น", "gaa-fɛɛ yen", "Thai iced coffee")]),
    ("Ordering each drink", "now", "The sentence at the bottom of the screen, silent today. What you add (less sweet, no sugar, not too strong) is recorded.", YOU, [
        ("ขอลาเต้{k}", "kɔ̌ɔ laa-dtêe {k}", "Can I have a latte?"), ("ขอลาเต้ร้อน{k}", "kɔ̌ɔ laa-dtêe rɔ́ɔn {k}", "Can I have a hot latte?"),
        ("ขอแฟลตไวท์{k}", "kɔ̌ɔ flɛ̂ɛt-wai {k}", "Can I have a flat white?"), ("ขอแฟลตไวท์ร้อน{k}", "kɔ̌ɔ flɛ̂ɛt-wai rɔ́ɔn {k}", "Can I have a hot flat white?"),
        ("ขอคาปูชิโน่{k}", "kɔ̌ɔ kaa-bpuu-chí-nôo {k}", "Can I have a cappuccino?"), ("ขอคาปูชิโน่ร้อน{k}", "kɔ̌ɔ kaa-bpuu-chí-nôo rɔ́ɔn {k}", "Can I have a hot cappuccino?"),
        ("ขอเอสเพรสโซ่{k}", "kɔ̌ɔ èet-prêet-sôo {k}", "Can I have an espresso?"), 
        ("ขอมอคค่า{k}", "kɔ̌ɔ mɔ̂ɔk-kâa {k}", "Can I have a mocha?"), ("ขอมอคค่าร้อน{k}", "kɔ̌ɔ mɔ̂ɔk-kâa rɔ́ɔn {k}", "Can I have a hot mocha?"),
        ("ขอลาเต้เย็น{k}", "kɔ̌ɔ laa-dtêe yen {k}", "Can I have an iced latte?"), ("ขออเมริกาโน่เย็น{k}", "kɔ̌ɔ à-mee-rí-gaa-nôo yen {k}", "Can I have an iced americano?"),
        ("ขอกาแฟเย็น{k}", "kɔ̌ɔ gaa-fɛɛ yen {k}", "Can I have a Thai iced coffee?"), ("ขอชาไทยเย็น{k}", "kɔ̌ɔ chaa-tai-yen {k}", "Can I have an iced Thai tea?")]),
    ("The ride and the city", "now", "The ride's own title is silent today. The city's name isn't in the app yet.", WORD, [
        ("ขี่รถกลางคืน", "kìi rót glaang-kʉʉn", "Night ride"), ("กรุงผี", "grung pǐi", "Krung Phi, City of Spirits"), ("ยินดีต้อนรับสู่กรุงผี", "yin-dii dtɔ̂ɔn-ráp sùu grung pǐi", "Welcome to Krung Phi")]),
    ("City lines not agreed yet", "ask", "Only if you say yes to the names.", WORD, [
        ("เหมือนเคยมา", "mʉ̌an kəəi maa", "As if you've been here before"), ("ซอยนิมิต", "sɔɔi ní-mít", "Soi Nimit, the walking street"), ("นิมิต", "ní-mít", "Nimit, the club")]),
    ("Shop staff: lines for every shop", "next", "Two staff voices share all the shops. Mai's own shop already has recorded conversations.", STAFF, [
        ("สวัสดี{k} เชิญ{k}", "sà-wàt-dii {k}, chəən {k}", "Hello, come in"), ("ดูก่อนได้{k}", "duu gɔ̀ɔn dâai {k}", "Have a look first, no rush"), ("เอาอะไรดี{q}", "ao à-rai dii {q}", "What would you like?"),
        ("เงินสดหรือสแกน{q}", "ngən-sòt rʉ̌ʉ sà-gɛɛn {q}", "Cash, or scan to pay?"), ("รอสักครู่นะ{q}", "rɔɔ sàk-krûu ná {q}", "Just a moment"), ("ได้แล้ว{k}", "dâai lɛ́ɛo {k}", "It's ready"),
        ("หมดแล้ว{k} ขอโทษ{k}", "mòt lɛ́ɛo {k}, kɔ̌ɔ-tôot {k}", "It's sold out, sorry"), ("ขอบคุณ{k} แล้วเจอกันใหม่นะ{q}", "kɔ̀ɔp-kun {k}, lɛ́ɛo jəə-gan-mài ná {q}", "Thank you, see you again"),
        ("พูดอีกทีได้ไหม{q}", "pûut-ìik-tii dâai mǎi {q}", "Can you say that again?")]),
    ("Shop staff: each shop's own lines", "next", "One or two real questions a shop, and a price that matches the sign.", STAFF, [
        ("เส้นเล็กหรือเส้นใหญ่{q}", "sên lék rʉ̌ʉ sên yài {q}", "Noodles: thin or wide noodles?"), ("ห้าสิบบาท{k}", "hâa-sìp bàat {k}", "Noodles: 50 baht"),
        ("ใส่กุ้งหรือไก่{q}", "sài gûng rʉ̌ʉ gài {q}", "Pad thai: with prawns or chicken?"), ("หกสิบบาท{k}", "hòk-sìp bàat {k}", "Pad thai: 60 baht"),
        ("กี่คน{q}", "gìi kon {q}", "Restaurant: how many people?"), ("กินเผ็ดได้ไหม{q}", "gin pèt dâai mǎi {q}", "Restaurant: can you eat spicy food?"),
        ("ร้อนหรือเย็น{q}", "rɔ́ɔn rʉ̌ʉ yen {q}", "Coffee: hot or iced?"), ("กินที่นี่หรือกลับบ้าน{q}", "gin tîi-nîi rʉ̌ʉ glàp-bâan {q}", "Coffee: here or to take away?"), ("เจ็ดสิบบาท{k}", "jèt-sìp bàat {k}", "Coffee: 70 baht"),
        ("รับถุงไหม{q}", "ráp tǔng mǎi {q}", "24-hour shop: would you like a bag?"), ("อุ่นไหม{q}", "ùn mǎi {q}", "24-hour shop: heat it up?"), ("สี่สิบบาท{k}", "sìi-sìp bàat {k}", "24-hour shop and fruit: 40 baht"),
        ("ลองชิมไหม{q}", "lɔɔng chim mǎi {q}", "Fruit: want to try some?"), ("เอากี่กิโล{q}", "ao gìi gì-loo {q}", "Fruit: how many kilos?"),
        ("ดื่มอะไรดี{q}", "dʉ̀ʉm à-rai dii {q}", "Bars: what will you drink?"), ("ขวดเล็กหรือขวดใหญ่{q}", "kùat lék rʉ̌ʉ kùat yài {q}", "Bars: small bottle or large?"), ("หนึ่งร้อยบาท{k}", "nʉ̀ng rɔ́ɔi bàat {k}", "Bars: 100 baht"),
        ("นวดกี่ชั่วโมง{q}", "nûat gìi chûa-moong {q}", "Thai massage: how many hours?"), ("เจ็บไหม{q}", "jèp mǎi {q}", "Both massages: does it hurt?"), ("ล้างเท้าก่อนนะ{q}", "láang táao gɔ̀ɔn ná {q}", "Foot massage: let's wash your feet first"),
        ("สามร้อยบาท{k}", "sǎam rɔ́ɔi bàat {k}", "Both massages: 300 baht"),
        ("เอาสูทสีอะไร{q}", "ao sùut sǐi à-rai {q}", "Tailor: what colour suit?"), ("ขอวัดตัวหน่อย{k}", "kɔ̌ɔ wát dtua nɔ̀ɔi {k}", "Tailor: let me measure you"), ("เสร็จพรุ่งนี้{k}", "sèt prûng-níi {k}", "Tailor: it'll be ready tomorrow"),
        ("เช่ากี่วัน{q}", "châo gìi wan {q}", "Bike rental: for how many days?"), ("ขอดูใบขับขี่หน่อย{k}", "kɔ̌ɔ duu bai-kàp-kìi nɔ̀ɔi {k}", "Bike rental: can I see your licence?"), ("ขี่ดีๆ นะ{q}", "kìi dii-dii ná {q}", "Bike rental: ride safely"),
        ("จองห้องไว้ไหม{q}", "jɔɔng hɔ̂ɔng wái mǎi {q}", "Hotel: have you booked a room?"), ("นี่กุญแจ{k}", "nîi gun-jɛɛ {k}", "Hotel: here's your key"),
        ("มาหาใคร{q}", "maa hǎa krai {q}", "Offices: who are you here to see?"), ("ปิดแล้ว{k}", "bpìt lɛ́ɛo {k}", "Offices: we're closed"),
        ("ลองได้นะ{q}", "lɔɔng dâai ná {q}", "Department store: you can try it on"), ("วันนี้ลดราคา{k}", "wan-níi lót-raa-kaa {k}", "Department store: it's on sale today"),
        ("กลับดึกนะ{q}", "glàp dʉ̀k ná {q}", "Apartments: you're back late"), ("ฝันดีนะ{q}", "fǎn dii ná {q}", "Apartments: sweet dreams"),
        ("เจ็บตรงไหน{q}", "jèp dtrong-nǎi {q}", "Hospital: where does it hurt?"), ("นั่งรอตรงนี้นะ{q}", "nâng rɔɔ dtrong-níi ná {q}", "Hospital: please wait here")]),
    ("Your answers in the shops", "next", "What you say back. Man's and woman's voice.", YOU, [
        ("ดูเฉยๆ {k}", "duu chə̌əi-chə̌əi {k}", "Just looking"), ("เงินสด{k}", "ngən-sòt {k}", "Cash"), ("สแกน{k}", "sà-gɛɛn {k}", "Scan"), ("เส้นเล็ก{k}", "sên lék {k}", "Thin noodles"), ("เส้นใหญ่{k}", "sên yài {k}", "Wide noodles"),
        ("สองคน{k}", "sɔ̌ɔng kon {k}", "Two people"), ("กินได้{k}", "gin dâai {k}", "Yes, I can (eat it)"), ("ไม่ค่อยได้{k}", "mâi-kɔ̂i dâai {k}", "Not really"),
        ("กินที่นี่{k}", "gin tîi-nîi {k}", "To eat or drink here"), ("กลับบ้าน{k}", "glàp-bâan {k}", "To take away"), ("อุ่น{k}", "ùn {k}", "Yes, heat it up"), ("ไม่เอาถุง{k}", "mâi ao tǔng {k}", "No bag"), ("เอาหนึ่งกิโล{k}", "ao nʉ̀ng gì-loo {k}", "One kilo"),
        ("เอาขวดเล็ก{k}", "ao kùat lék {k}", "A small bottle"), ("เอาขวดใหญ่{k}", "ao kùat yài {k}", "A large bottle"), ("หนึ่งชั่วโมง{k}", "nʉ̀ng chûa-moong {k}", "One hour"), ("ไม่เจ็บ{k}", "mâi jèp {k}", "It doesn't hurt"), ("เจ็บนิดหน่อย{k}", "jèp nít-nɔ̀ɔi {k}", "It hurts a little"),
        ("เอาสีดำ{k}", "ao sǐi-dam {k}", "Black, please"), ("สามวัน{k}", "sǎam wan {k}", "Three days"), ("จองแล้ว{k}", "jɔɔng lɛ́ɛo {k}", "Yes, I've booked"), ("ยังไม่ได้จอง{k}", "yang mâi-dâai jɔɔng {k}", "I haven't booked"), ("เจ็บตรงนี้{k}", "jèp dtrong-níi {k}", "It hurts here")]),
    ("A whole order, start to finish: the staff", "next", "What makes it a real exchange: they check your order, ask if that's all, and help when you're stuck.", STAFF, [
        ("หวานปกติไหม{q}", "wǎan bpà-gà-dtì mǎi {q}", "Normal sweetness?"), ("เอาอะไรเพิ่มไหม{q}", "ao à-rai pə̂əm mǎi {q}", "Anything else?"), ("ขอโทษ{k} เอาอะไรนะ{q}", "kɔ̌ɔ-tôot {k}, ao à-rai ná {q}", "Sorry, what did you want? (when they didn't catch it)"),
        ("ลาเต้ร้อนนะ{q}", "laa-dtêe rɔ́ɔn ná {q}", "A hot latte, right?"), ("แฟลตไวท์ร้อนนะ{q}", "flɛ̂ɛt-wai rɔ́ɔn ná {q}", "A hot flat white, right?"), ("คาปูชิโน่ร้อนนะ{q}", "kaa-bpuu-chí-nôo rɔ́ɔn ná {q}", "A hot cappuccino, right?"),
        ("เอสเพรสโซ่นะ{q}", "èet-prêet-sôo ná {q}", "An espresso, right?"), ("มอคค่าร้อนนะ{q}", "mɔ̂ɔk-kâa rɔ́ɔn ná {q}", "A hot mocha, right?"), ("ลาเต้เย็นนะ{q}", "laa-dtêe yen ná {q}", "An iced latte, right?"),
        ("อเมริกาโน่เย็นนะ{q}", "à-mee-rí-gaa-nôo yen ná {q}", "An iced americano, right?"), ("กาแฟเย็นนะ{q}", "gaa-fɛɛ yen ná {q}", "A Thai iced coffee, right?"), ("ชาไทยเย็นนะ{q}", "chaa-tai-yen ná {q}", "An iced Thai tea, right?")]),
    ("A whole order, start to finish: you", "next", "Hello, yes, no, how much, thank you and goodbye, so you can carry the whole thing.", YOU, [
        ("สวัสดี{k}", "sà-wàt-dii {k}", "Hello"), ("ขอบคุณ{k}", "kɔ̀ɔp-kun {k}", "Thank you"), ("ขอบคุณมาก{k}", "kɔ̀ɔp-kun mâak {k}", "Thank you very much"), ("ใช่{k}", "châi {k}", "Yes, that's right"), ("ไม่ใช่{k}", "mâi-châi {k}", "No, that's not it"),
        ("ร้อน{k}", "rɔ́ɔn {k}", "Hot"), ("เย็น{k}", "yen {k}", "Iced"), ("ปกติ{k}", "bpà-gà-dtì {k}", "Normal"), ("หวานน้อย{k}", "wǎan nɔ́ɔi {k}", "Less sweet"), ("ไม่ใส่น้ำตาล{k}", "mâi sài nám-dtaan {k}", "No sugar"), ("ไม่เข้มมาก{k}", "mâi kêm mâak {k}", "Not too strong"),
        ("แค่นี้{k}", "kɛ̂ɛ níi {k}", "That's all"), ("เท่าไหร่{q}", "tâo-rài {q}", "How much?"), ("นี่{k}", "nîi {k}", "Here you are"), ("พูดอีกทีได้ไหม{q}", "pûut-ìik-tii dâai mǎi {q}", "Can you say that again?"),
        ("พูดช้าๆ หน่อย{k}", "pûut cháa-cháa nɔ̀ɔi {k}", "A bit slower, please"), ("ไม่เข้าใจ{k}", "mâi kâo-jai {k}", "I don't understand"), ("แล้วเจอกันใหม่{k}", "lɛ́ɛo jəə-gan-mài {k}", "See you again")]),
    ("Found by the map: the staff", "next", "Questions and answers the conversations needed and nobody had written.", STAFF, [
        ("ใส่หมูหรือไก่{q}", "sài mǔu rʉ̌ʉ gài {q}", "Noodles: with pork or chicken?"), ("เอาเผ็ดไหม{q}", "ao pèt mǎi {q}", "Noodles and pad thai: do you want it spicy?"), ("ทั้งหมดสองร้อยบาท{k}", "táng-mòt sɔ̌ɔng rɔ́ɔi bàat {k}", "Restaurant: 200 baht altogether"),
        ("อยู่ตรงนั้น{k}", "yùu dtrong-nán {k}", "24-hour shop: it's over there"), ("หวานมาก{k}", "wǎan mâak {k}", "Fruit: very sweet"), ("เอาอีกขวดไหม{q}", "ao ìik kùat mǎi {q}", "Bars: another bottle?"), ("นวดอะไรดี{q}", "nûat à-rai dii {q}", "Massage: which massage would you like?"),
        ("เป็นอะไรมา{q}", "bpen à-rai maa {q}", "Pharmacy: what's wrong?"), ("แพ้ยาไหม{q}", "pɛ́ɛ yaa mǎi {q}", "Pharmacy: are you allergic to any medicine?"), ("กินหลังอาหารนะ{q}", "gin lǎng aa-hǎan ná {q}", "Pharmacy: take it after food"), ("วันละสามครั้ง{k}", "wan lá sǎam kráng {k}", "Pharmacy: three times a day"),
        ("ตัดอะไรดี{q}", "dtàt à-rai dii {q}", "Tailor: what would you like made?"), ("สามพันบาท{k}", "sǎam pan bàat {k}", "Tailor: 3,000 baht"), ("สองพันห้าร้อยบาท{k}", "sɔ̌ɔng pan hâa rɔ́ɔi bàat {k}", "Tailor: 2,500 baht"), ("ลดไม่ได้{k}", "lót mâi dâai {k}", "Tailor: I can't go lower"),
        ("เอาคันไหนดี{q}", "ao kan nǎi dii {q}", "Bike rental: which one would you like?"), ("วันละสองร้อยบาท{k}", "wan lá sɔ̌ɔng rɔ́ɔi bàat {k}", "Bike rental: 200 baht a day"), ("ขอดูพาสปอร์ตหน่อย{k}", "kɔ̌ɔ duu pâat-bpɔ̀ɔt nɔ̀ɔi {k}", "Hotel: can I see your passport?"), ("กี่คืน{q}", "gìi kʉʉn {q}", "Hotel: how many nights?"),
        ("เจ็ดโมงเช้า{k}", "jèt moong-cháao {k}", "Hotel: seven in the morning"), ("เก้าโมงเช้า{k}", "gâao moong-cháao {k}", "Offices: nine in the morning"), ("เจ็บตั้งแต่เมื่อไหร่{q}", "jèp dtâng-dtɛ̀ɛ mʉ̂a-rài {q}", "Hospital: how long has it hurt?"), ("ไม่นาน{k}", "mâi naan {k}", "Hospital: not long")]),
    ("Found by the map: you", "next", "Your side of the same steps.", YOU, [
        ("ขอก๋วยเตี๋ยว{k}", "kɔ̌ɔ gǔai-dtǐao {k}", "Can I have noodles?"), ("ขอน้ำเปล่า{k}", "kɔ̌ɔ nám-bplàao {k}", "Can I have some water?"), ("ใส่หมู{k}", "sài mǔu {k}", "With pork"), ("ใส่ไก่{k}", "sài gài {k}", "With chicken"), ("ใส่กุ้ง{k}", "sài gûng {k}", "With prawns"),
        ("คนเดียว{k}", "kon-diao {k}", "Just me"), ("ขอดูเมนูหน่อย{k}", "kɔ̌ɔ duu mee-nuu nɔ̀ɔi {k}", "Can I see the menu?"), ("ขอข้าวผัด{k}", "kɔ̌ɔ kâao-pàt {k}", "Can I have fried rice?"), ("ขอต้มยำกุ้ง{k}", "kɔ̌ɔ dtôm-yam-gûng {k}", "Can I have tom yam with prawns?"), ("เช็กบิลด้วย{k}", "chék-bin dûai {k}", "The bill, please"),
        ("น้ำเปล่าอยู่ที่ไหน{q}", "nám-bplàao yùu tîi-nǎi {q}", "Where's the water?"), ("ไม่ต้อง{k}", "mâi dtɔ̂ng {k}", "No need"), ("เอาถุง{k}", "ao tǔng {k}", "A bag, please"), ("ขอมะม่วง{k}", "kɔ̌ɔ má-mûang {k}", "Can I have mangoes?"), ("ขอแตงโม{k}", "kɔ̌ɔ dtɛɛng-moo {k}", "Can I have watermelon?"),
        ("หวานไหม{q}", "wǎan mǎi {q}", "Is it sweet?"), ("เอาสองกิโล{k}", "ao sɔ̌ɔng gì-loo {k}", "Two kilos"), ("เอาอีกขวด{k}", "ao ìik kùat {k}", "Another bottle, please"), ("อยากนวดไทย{k}", "yàak nûat tai {k}", "I'd like a Thai massage"), ("สองชั่วโมง{k}", "sɔ̌ɔng chûa-moong {k}", "Two hours"), ("แรงหน่อย{k}", "rɛɛng nɔ̀ɔi {k}", "A bit harder"),
        ("ปวดหัว{k}", "bpùat hǔa {k}", "I have a headache"), ("ไม่แพ้{k}", "mâi pɛ́ɛ {k}", "No allergies"), ("กินวันละกี่ครั้ง{q}", "gin wan lá gìi kráng {q}", "How many times a day?"), ("อยากตัดสูท{k}", "yàak dtàt-sùut {k}", "I'd like a suit made"), ("เอาสีน้ำเงิน{k}", "ao sǐi-nám-ngən {k}", "Blue, please"),
        ("เอาคันนี้{k}", "ao kan níi {k}", "This one, please"), ("วันเดียว{k}", "wan diao {k}", "Just one day"), ("คืนเดียว{k}", "kʉʉn diao {k}", "Just one night"), ("สองคืน{k}", "sɔ̌ɔng kʉʉn {k}", "Two nights"), ("ลองได้ไหม{q}", "lɔɔng dâai mǎi {q}", "Can I try it on?"), ("เล็กไป{k}", "lék bpai {k}", "It's too small"),
        ("มาหาเพื่อน{k}", "maa hǎa pʉ̂an {k}", "I'm here to see a friend"), ("เปิดกี่โมง{q}", "bpə̀ət gìi moong {q}", "What time do you open?"), ("เหนื่อยมาก{k}", "nʉ̀ai mâak {k}", "Very tired"), ("ฝันดี{k}", "fǎn dii {k}", "Sweet dreams"), ("ตั้งแต่เมื่อวาน{k}", "dtâng-dtɛ̀ɛ mʉ̂a-waan {k}", "Since yesterday"), ("ตั้งแต่วันนี้{k}", "dtâng-dtɛ̀ɛ wan-níi {k}", "Since today"), ("รอนานไหม{q}", "rɔɔ naan mǎi {q}", "Is it a long wait?")]),
    ("What follows your answer: the staff", "next", "Replies and prices for the answers that change what happens next.", STAFF, [
        ("แปดสิบบาท{k}", "bpɛ̀ɛt-sìp bàat {k}", "80 baht"), ("หนึ่งร้อยยี่สิบบาท{k}", "nʉ̀ng rɔ́ɔi yîi-sìp bàat {k}", "120 baht"), ("หนึ่งร้อยห้าสิบบาท{k}", "nʉ̀ng rɔ́ɔi hâa-sìp bàat {k}", "150 baht"), ("สองร้อยบาท{k}", "sɔ̌ɔng rɔ́ɔi bàat {k}", "200 baht"), ("หกร้อยบาท{k}", "hòk rɔ́ɔi bàat {k}", "600 baht"),
        ("มีห้องว่าง{k} คืนละแปดร้อยบาท{k}", "mii hɔ̂ɔng wâang {k}, kʉʉn lá bpɛ̀ɛt rɔ́ɔi bàat {k}", "Hotel: we have a room, 800 baht a night"), ("แพ้ยาอะไร{q}", "pɛ́ɛ yaa à-rai {q}", "Pharmacy: which medicine are you allergic to?"), ("งั้นเอาตัวนี้นะ{q}", "ngán ao dtua níi ná {q}", "Pharmacy: take this one, then"),
        ("แบบนี้ดีไหม{q}", "bɛ̀ɛp níi dii mǎi {q}", "Massage: is this better?"), ("มีอีกขนาด{k}", "mii ìik kà-nàat {k}", "Department store: we have another size"), ("พอดีไหม{q}", "pɔɔ-dii mǎi {q}", "Department store: does it fit?"), ("ไม่เผ็ดนะ{q}", "mâi-pèt ná {q}", "Restaurant: not spicy, right?")]),
    ("What follows your answer: you", "next", "Your side of the same routes.", YOU, [("แพ้ยาเพนิซิลลิน{k}", "pɛ́ɛ yaa pee-ní-sin-lin {k}", "I'm allergic to penicillin"), ("กำลังดี{k}", "gam-lang dii {k}", "Just right"), ("พอดี{k}", "pɔɔ-dii {k}", "It fits")]),
    ("The pier: other prices", "next", "One person or two, one way or return.", ("seller-m",), [("ทั้งหมดหนึ่งร้อยห้าสิบบาท{k}", "táng-mòt nʉ̀ng rɔ́ɔi hâa-sìp bàat {k}", "150 baht altogether"), ("ทั้งหมดหกร้อยบาท{k}", "táng-mòt hòk rɔ́ɔi bàat {k}", "600 baht altogether")]),
    ("The walking street: when you say yes", "next", "Then the bar's own conversation starts.", HOSTS, [("เชิญเลย{k}", "chəən ləəi {k}", "Come on in")]),
    ("The pier: the ticket seller", "next", "The only one of the 12 places with no conversation.", ("seller-m",), [
        ("สวัสดี{k} ไปเกาะไหม{q}", "sà-wàt-dii {k}, bpai gɔ̀ mǎi {q}", "Hello, are you going to the island?"), ("กี่คน{q}", "gìi kon {q}", "How many people?"), ("เอาตั๋วเที่ยวเดียวหรือตั๋วไปกลับ{q}", "ao dtǔa tîao-diao rʉ̌ʉ dtǔa bpai-glàp {q}", "One way or return?"),
        ("ทั้งหมดสามร้อยบาท{k}", "táng-mòt sǎam rɔ́ɔi bàat {k}", "300 baht altogether"), ("ขึ้นเรือได้เลย{k}", "kʉ̂n rʉa dâai ləəi {k}", "You can get on the boat now"), ("เดินทางปลอดภัยนะ{q}", "dəən-taang bplɔ̀ɔt-pai ná {q}", "Have a safe trip")]),
    ("The pier: your reply", "next", "The rest of your side is recorded, or is in the shop answers.", YOU, [("ไป{k}", "bpai {k}", "Yes, I am"), ("เที่ยวเดียว{k}", "tîao-diao {k}", "One way"), ("ไปกลับ{k}", "bpai-glàp {k}", "Return")]),
    ("The walking street: the hosts", "ask", "Light and playful, never explicit. Three people, each in their own voice.", HOSTS, [
        ("แวะก่อนไหม{q}", "wɛ́ gɔ̀ɔn mǎi {q}", "Want to stop by first?"), ("มาจากไหน{q}", "maa jàak nǎi {q}", "Where are you from?"), ("มาคนเดียวเหรอ{q}", "maa kon-diao rə̌ə {q}", "Here on your own?"), ("พูดไทยเก่งจัง", "pûut tai gèng jang", "Your Thai is really good"),
        ("ปากหวานนะ{q}", "bpàak-wǎan ná {q}", "You're a sweet talker"), ("เหมือนเคยเจอกันมาก่อน", "mʉ̌an kəəi jəə-gan maa-gɔ̀ɔn", "It feels like we've met before"), ("ล้อเล่นนะ{q}", "lɔ́ɔ-lên ná {q}", "Just teasing"),
        ("ไม่เป็นไร{k} ไว้เจอกันใหม่นะ{q}", "mâi-bpen-rai {k}, wái jəə-gan-mài ná {q}", "No problem, see you another time"), ("หล่อจัง", "lɔ̀ɔ jang", "So handsome! (to a man)"), ("สวยจัง", "sǔai jang", "So pretty! (to a woman)")]),
    ("The walking street: your replies", "ask", "Man's and woman's voice.", YOU, [
        ("แค่เดินเล่น{k}", "kɛ̂ɛ dəən-lên {k}", "Just having a stroll"), ("ไว้คราวหน้านะ{q}", "wái kraao-nâa ná {q}", "Maybe next time"), ("คุณก็ปากหวาน{k}", "kun gɔ̂ɔ bpàak-wǎan {k}", "You're a sweet talker too"), ("มาจากอังกฤษ{k}", "maa jàak ang-grìt {k}", "I'm from England"), ("มากับเพื่อน{k}", "maa gàp pʉ̂an {k}", "I'm here with a friend"), ("จริงเหรอ{q}", "jing rə̌ə {q}", "Really?")]),
    ("People you know, answering you", "next", "Each in their own voice, so a person answers you and not just the screen.", CAST, [
        ("อะไรนะ{q}", "à-rai ná {q}", "Sorry, what was that?"), ("พูดอีกทีได้ไหม{q}", "pûut-ìik-tii dâai mǎi {q}", "Can you say that again?"), ("เก่งมาก{k}", "gèng mâak {k}", "Very good!"), ("นี่{k}", "nîi {k}", "Here you are"), ("กลับมาแล้วเหรอ{q}", "glàp-maa lɛ́ɛo rə̌ə {q}", "You're back! (when you've met before)")]),
    ("Getting home", "next", "A neighbour outside your apartment.", ("nok",), [("วันนี้สนุกไหม{q}", "wan-níi sà-nùk mǎi {q}", "Did you have fun today?"), ("ฝันดีนะ{q}", "fǎn dii ná {q}", "Sweet dreams")]),
    ("New words, for their own cards", "next", "A word is always shown and played on its own card before anyone uses it on you.", WORD, [
        ("หล่อ", "lɔ̀ɔ", "handsome"), ("ปากหวาน", "bpàak-wǎan", "sweet talker"), ("เดินเล่น", "dəən-lên", "to go for a stroll"), ("แวะ", "wɛ́", "to stop by"), ("คนเดียว", "kon-diao", "alone"), ("ปลอดภัย", "bplɔ̀ɔt-pai", "safe"), ("ผี", "pǐi", "ghost, spirit"), ("ฝัน", "fǎn", "dream"),
        ("เชิญ", "chəən", "please, go ahead"), ("เส้นเล็ก", "sên lék", "thin noodles"), ("เส้นใหญ่", "sên yài", "wide noodles"), ("ชิม", "chim", "to taste"), ("กิโล", "gì-loo", "kilo"), ("สูท", "sùut", "suit"), ("วัดตัว", "wát dtua", "to measure (someone)"), ("ดึก", "dʉ̀k", "late at night"), ("เฉยๆ", "chə̌əi-chə̌əi", "just, nothing special"), ("ล้าง", "láang", "to wash")]),
]


# the rule route cannot read these: how people say them, from the dictionary, and the course's own spelling where it has one
KEEP = {"แปลว่าอะไร": "bplɛɛ-wâa à-rai", "โทรมา": "too maa", "บอกว่า": "bɔ̀ɔk-wâa", "เพนิซิลลิน": "pee-ní-sin-lin", "อังกฤษ": "ang-grìt", "พาสปอร์ต": "pâat-bpɔ̀ɔt", "ผลไม้": "pǒn-lá-mái", "ห้างสรรพสินค้า": "hâang-sàp-pá-sǐn-káa", "อพาร์ตเมนต์": "à-páat-mén", "ปกติ": "bpà-gà-dtì", "เข้มมาก": "kêm mâak"}


def flat(r: str) -> str:
    """sounds and tones only: where a word is broken with a space or a hyphen does not matter here"""
    return re.sub(r"[ -]", "", C.bare(re.sub(r"\s+", "-", r.strip())))


def forms(t: str, r: str, v: str) -> tuple[str, str]:
    f = C.FORM["m" if v in MEN else "f"]
    for k, (a, b) in f.items():
        t, r = t.replace(k, a), r.replace(k, b)
    return t, r


def build() -> tuple[list[dict], list[tuple[str, str, str, str]]]:
    course = json.load(open(ROOT / "app/public/content/course.json", encoding="utf-8"))
    norm = lambda s: re.sub(r"\s", "", s)
    have: dict[tuple[str, str], str] = {}
    words = {norm(i["thai"]): i["id"] for i in course["items"]}
    for k, l in course["lines"].items():
        for a in (l.get("audio") or {}):
            f = (l.get("forms") or {}).get("m" if a[0] == "m" or a[:2] == "x2" else "f") or l
            have.setdefault((norm(f["thai"]), a.split(".")[0]), k)
    # a course word marked polite is spoken with its ending, in a man's voice and a woman's
    for i in course["items"]:
        if i.get("polite"):
            for v, tails in (("m1", ("ครับ",)), ("f1", ("ค่ะ", "คะ"))):
                if i["media"]["audio"].get(v + ".normal"):
                    for t in tails:
                        have.setdefault((norm(i["thai"] + t), v), "word: " + i["id"])
    rows, odd, seen = [], [], set()
    for title, when, _, who, lines in S:
        for t, r, en in lines:
            for v in who:
                th, ro = forms(t, r, v)
                said = re.sub(r"[,?!.]", "", ro)
                rule = R.from_thai(re.sub(r"(\S+)\s*ๆ", lambda m: m[1] + m[1], th) if "ๆ" not in th else th)
                if "ๆ" not in th and flat(said) != flat(rule) and not any(w in th for w in KEEP):
                    odd.append((title, th, said, rule))
                old = {"you-f": "f1", "you-m": "m1", "voice-f": "f1", "voice-m": "m1"}.get(v, v)
                got = have.get((norm(th), old))
                if (th, v) in seen:
                    odd.append((title, th, "TWICE", v)); continue
                seen.add((th, v))
                rows.append(dict(group=title, when=when, voice=v, thai=th, roman=ro, english=en, chars=len(th), already=got or "", card=words.get(norm(t)) or ""))
    return rows, odd


def second(rows: list[dict]) -> tuple[int, list[tuple[str, str, str, str]]]:
    """a second, independent reading of every tone, wherever it can read the syllable at all"""
    read, off = 0, []
    for th in dict.fromkeys(r["thai"] for r in rows):
        for chunk in re.sub(r"(\S+)\s*ๆ", r"\1 \1", th).split():
            for syl in T.syllables_of(chunk):
                two = T.second_opinion(syl)
                if two:
                    read += 1
                    if two != syl.tone:
                        off.append((th, syl.text, syl.tone, two))
    return read, off


# characters to record. The course's own were counted on 27 December 2026 from course.json, normal speed only
COURSE, NEXT, STORY = (7929, 79551), (1000, 11000), (560, 6000)


def write_md(rows: list[dict]) -> None:
    new, k = [r for r in rows if not r["already"]], lambda n: f"{n:,}"
    chars = sum(r["chars"] for r in new); total = COURSE[1] + NEXT[1] + STORY[1] + chars
    say = lambda t: t.replace("{k}", "(ครับ/ค่ะ)").replace("{q}", "(ครับ/คะ)")
    sr = lambda t: t.replace("{k}", "(kráp/kâ)").replace("{q}", "(kráp/ká)")
    o = ["# Krung Phi: the audio we need", "",
         "Updated 27 December 2026, checked against the app itself. **A list only. Nothing gets recorded: the owner said so on 27 December 2026. Every conversation is mapped and agreed first (see `Krung Phi conversation map.md`).**", "",
         f"**The city needs {k(len(new))} new clips, {k(chars)} characters.** The same list, one row per clip, is in `Krung Phi audio needed.csv`, for when the time comes.", "",
         "## Everything, if all the voices change to ElevenLabs", "", "| | Clips | Characters | Is the Thai written? |", "|---|---|---|---|",
         f"| The whole course as it is now, normal speed | {k(COURSE[0])} | {k(COURSE[1])} | Yes |", f"| The city (this list) | {k(len(new))} | {k(chars)} | Yes, as a draft |",
         f"| New words and ten conversations (master plan, step 6) | about {k(NEXT[0])} | about {k(NEXT[1])} | **No** |", f"| The club and the two-night dating story | about {k(STORY[0])} | about {k(STORY[1])} | **No, a guess at the size** |",
         f"| **One take of everything** | **about {k(round(sum((COURSE[0], NEXT[0], STORY[0], len(new))), -2))}** | **about {k(round(total, -3))}** | |",
         f"| **Two takes, plus the test and spares** | | **about {k(int(round(total * 2 + 8000 + total * 0.1, -4)))}** | |", "",
         "Slow versions aren't counted: the app would slow the normal ones down, if that sounds good. The voice in Night Ride that you love keeps its own copies.", "",
         "## Before buying ElevenLabs", "", "Read on their pages on 27 December 2026. **None of this starts until you say so.**", "",
         "1. **Start with Starter: $1 the first month, then $6 (offer shown as ending 12 January).** It has 30,000 credits and a commercial licence, enough for the whole voice test (about 8,000 characters).",
         "2. **Don't buy Creator until the test has won and the words are agreed** ($11 the first month, then $22). A month's worth would run while the dating story and ten conversations are still unwritten.",
         "3. **Their pages disagree on how much Creator gives you.** The plans page says 121,000 credits at 1 credit a character. The API page says 275,000 characters. We need about 220,000. If it's 121,000, Creator falls short and we'd need extra credits or a second month. The test will show which is right: we see what 8,000 characters really take off.",
         "4. **Using the $1 offer might use up the $11 one.** Then Creator costs $22.", "5. Starter lists 10 custom voices and Creator 30. We need 17 or 18, so the full job needs Creator.", "6. Record with **v4 or v3**. The other main models don't list Thai.", "",
         "## Voices to choose", "",
         "- **6** course voices, 3 women and 3 men. Two of them are you: one woman, one man.", "- **8** people: Nok, Ploy, Mai, Fah, Pim, Lek, Ton and Bank. Pim has no recordings yet.",
         "- **3 or 4** for the city: the ticket seller, a second host, and the person in the dating story (maybe a woman and a man to choose from).", "- Shop staff share two of the course voices, one woman and one man.", "- **That's 17 or 18 voices in all.**", "",
         "## How the Thai was checked", "", "- Each spelling matches the rules of the Thai script, sound and tone, apart from the exceptions below.", "- A second tone reading agrees on every syllable it can read but one: เจอ (*jəə*). There the reader is wrong; the script's rule gives a mid tone.",
         "- **No Thai person has read it.** The lines are a draft in natural, polite Thai. Ten minutes with a Thai speaker before recording is worth it.", "",
         "**Spelled as people say them, not by the rules:** ผลไม้ *pǒn-lá-mái*, ห้างสรรพสินค้า *hâang-sàp-pá-sǐn-káa*, อพาร์ตเมนต์ *à-páat-mén*, ปกติ *bpà-gà-dtì*, เข้มมาก *kêm mâak*, อังกฤษ *ang-grìt* and พาสปอร์ต *pâat-bpɔ̀ɔt* (both as the course has them), เพนิซิลลิน *pee-ní-sin-lin* (my reading, the least certain). "
         "The coffee names are loanwords too, and flat white, mocha and espresso are often said with other tones than they're written with. Listen first, then match the spelling to the recording.", "",
         "In the tables, a man says the first ending and a woman the second.", ""]
    for head, when in (("Silent in the app today", "now"), ("For what's being built", "next"), ("Needs your yes on the words first", "ask")):
        part = [g for g in S if g[1] == when]; o += [f"# {head}", ""]
        for title, _, note, who, lines in part:
            n = sum(r["group"] == title for r in new); done = {(r["thai"], r["voice"]) for r in rows if r["already"]}
            o += [f"## {title}", "", f"{note} Voices: {'; '.join(WHO[v] for v in who)}. **{n} clips.**", "", "| Thai | Say it | English |", "|---|---|---|"]
            o += [f"| {say(t)} | *{sr(r)}* | {en}{' (already recorded)' if all((forms(t, r, v)[0], v) in done for v in who) else ''} |" for t, r, en in lines] + [""]
    o += ["How each conversation goes, step by step, is in `Krung Phi conversation map.md`.", "", "# Not written yet", "", "These can't be recorded until you've agreed the words.", "",
          "- **The club and the two nights.** Only the outline exists, in the map plan. No story, Thai or scenes.", "- **New words and ten conversations.** The subjects are listed in the next-stage plan; the lines aren't written.",
          "- **Beach road, night market and errands.** Not planned in detail.", "",
          "# Doesn't need recording", "", "- The directions, the 12 places, 12 of the 18 shop names, iced Thai tea and everything you can add to a drink: all there, in a woman's and a man's voice. I checked that each file exists.",
          "- A conversation that fits at 11 of the 12 places, though only the coffee shop has one to walk up to so far. The pier is the gap.", "- Words printed on packets and posters inside the shops. They're only there to read.", "- Lip movement: the app works it out from each recording.", "",
          "# Sounds that aren't speech", "", "Made by our own code, so free. Each needs something you can see causing it.", "",
          "- Coffee shop: the machine, a cup put down", "- Market and shops: a bag, coins and notes", "- Pier: water against the posts, a boat engine starting", "- Walking street: glasses, chatter as you pass a group, muffled bass from a doorway", "- Parking the bike: the stand going down, the engine stopping", ""]
    (ROOT / "plan/Krung Phi audio needed.md").write_text("\n".join(o), encoding="utf-8")


if __name__ == "__main__":
    rows, odd = build()
    new = [r for r in rows if not r["already"]]
    print(len(new), "clips to record,", sum(r["chars"] for r in new), "characters;", len(rows) - len(new), "already recorded")
    print("spelling and rule disagree:", sorted({o[1] for o in odd}))
    print("second tone reading: %d syllables read, disagrees on %s" % second(rows))
    with open(ROOT / "plan/Krung Phi audio needed.csv", "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=[k for k in new[0] if k != "already"], extrasaction="ignore"); w.writeheader(); w.writerows(new)
    write_md(rows)
