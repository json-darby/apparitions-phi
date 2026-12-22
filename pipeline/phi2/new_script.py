"""The Thai still missing from Phi 2, written and ready to record. Nothing here is in the app: it goes in once it has a voice.

Thai is written with a space between words and the romanisation with the same words, so the word breaks come from the text.
{k} is the polite ending (kráp for a man, kâ for a woman), {q} the same in a question (kráp / ká), {I} is "I" (pǒm / chǎn).
A lone / is a pause between clauses: a space in the Thai, a comma in the romanisation.

    python -m phi2.new_script_check  # check every line against the script, then write work/phi2/new_script.json and the reading copy
"""

from __future__ import annotations

# id | Thai | romanisation | English | example Thai | example romanisation | example English
WORDS: dict[str, str] = {
    "eat.seven-eleven": """
heat-up | อุ่น | ùn | heat up | อุ่น ให้ หน่อย {k} | ùn hâi nɔ̀ɔi {k} | Could you heat it up for me?
want-a-bag | รับ ถุง ไหม | ráp tǔng mǎi | would you like a bag? | รับ ถุง ไหม {q} | ráp tǔng mǎi {q} | Would you like a bag?
no-bag | ไม่ เอา ถุง | mâi ao tǔng | no bag | ไม่ เอา ถุง {k} | mâi ao tǔng {k} | No bag, thanks.
anything-else | รับ อะไร เพิ่ม ไหม | ráp à-rai pə̂əm mǎi | anything else? | รับ อะไร เพิ่ม ไหม {q} | ráp à-rai pə̂əm mǎi {q} | Anything else?
are-you-a-member | มี สมาชิก ไหม | mii sà-maa-chík mǎi | are you a member? | ไม่มี สมาชิก {k} | mâi-mii sà-maa-chík {k} | I'm not a member.
plain-water | น้ำเปล่า | nám-bplàao | plain water | เอา น้ำเปล่า สอง ขวด {k} | ao nám-bplàao sɔ̌ɔng kùat {k} | Two bottles of water, please.
bread | ขนมปัง | kà-nǒm-bpang | bread | ขนมปัง อยู่ ที่ไหน {q} | kà-nǒm-bpang yùu tîi-nǎi {q} | Where is the bread?
straw | หลอด | lɔ̀ɔt | straw | ขอ หลอด ด้วย {k} | kɔ̌ɔ lɔ̀ɔt dûai {k} | A straw too, please.
spoon | ช้อน | chɔ́ɔn | spoon | ขอ ช้อน ด้วย {k} | kɔ̌ɔ chɔ́ɔn dûai {k} | A spoon too, please.
chopsticks | ตะเกียบ | dtà-gìap | chopsticks | มี ตะเกียบ ไหม {q} | mii dtà-gìap mǎi {q} | Do you have chopsticks?
scan-to-pay | สแกน จ่าย | sà-gɛɛn jàai | scan to pay | สแกน จ่าย ได้ ไหม {q} | sà-gɛɛn jàai dâai mǎi {q} | Can I scan to pay?
pay-by-card | จ่าย ด้วย บัตร | jàai dûai bàt | pay by card | จ่าย ด้วย บัตร ได้ ไหม {q} | jàai dûai bàt dâai mǎi {q} | Can I pay by card?
top-up | เติม เงิน | dtəəm ngən | top up (a phone or card) | เติม เงิน ร้อย บาท {k} | dtəəm ngən rɔ́ɔi bàat {k} | Top up 100 baht, please.
mosquito-spray | ยา กัน ยุง | yaa gan yung | mosquito repellent | มี ยา กัน ยุง ไหม {q} | mii yaa gan yung mǎi {q} | Do you have mosquito repellent?
""",
    "buy.services": """
massage | นวด | nûat | massage | นวด หนึ่ง ชั่วโมง {k} | nûat nʉ̀ng chûa-moong {k} | One hour of massage, please.
thai-massage | นวด ไทย | nûat tai | Thai massage | นวด ไทย เท่าไหร่ {q} | nûat tai tâo-rài {q} | How much is a Thai massage?
foot-massage | นวด เท้า | nûat táao | foot massage | อยาก นวด เท้า {k} | yàak nûat táao {k} | I'd like a foot massage.
oil-massage | นวด น้ำมัน | nûat nám-man | oil massage | นวด น้ำมัน สอง คน {k} | nûat nám-man sɔ̌ɔng kon {k} | An oil massage for two, please.
per-hour | ชั่วโมง ละ | chûa-moong lá | per hour | ชั่วโมง ละ เท่าไหร่ {q} | chûa-moong lá tâo-rài {q} | How much per hour?
softer | เบา หน่อย | bao nɔ̀ɔi | softer, please | เบา หน่อย ได้ ไหม {q} | bao nɔ̀ɔi dâai mǎi {q} | Could you go softer?
harder | แรง อีก หน่อย | rɛɛng ìik nɔ̀ɔi | a bit harder | แรง อีก หน่อย {k} | rɛɛng ìik nɔ̀ɔi {k} | A bit harder, please.
just-right | กำลัง ดี | gam-lang dii | just right | แบบนี้ กำลัง ดี {k} | bɛ̀ɛp-níi gam-lang dii {k} | Like this is just right.
laundry | ซัก ผ้า | sák pâa | do laundry | ซัก ผ้า ที่ไหน ได้ บ้าง {q} | sák pâa tîi-nǎi dâai bâang {q} | Where can I get laundry done?
wash-and-iron | ซัก รีด | sák rîit | wash and iron | ซัก รีด เสื้อ สอง ตัว {k} | sák rîit sʉ̂a sɔ̌ɔng dtua {k} | Two shirts, washed and ironed, please.
per-kilo | กิโล ละ | gì-loo lá | per kilo | กิโล ละ เท่าไหร่ {q} | gì-loo lá tâo-rài {q} | How much per kilo?
ready-when | เสร็จ เมื่อไหร่ | sèt mʉ̂a-rài | when will it be ready? | เสร็จ เมื่อไหร่ {q} | sèt mʉ̂a-rài {q} | When will it be ready?
pick-up-laundry | มา รับ ผ้า | maa ráp pâa | here to pick up laundry | มา รับ ผ้า {k} | maa ráp pâa {k} | I'm here for my laundry.
haircut | ตัด ผม | dtàt pǒm | haircut | อยาก ตัด ผม {k} | yàak dtàt pǒm {k} | I'd like a haircut.
shorter-than-this | สั้น กว่า นี้ | sân gwàa níi | shorter than this | สั้น กว่า นี้ หน่อย {k} | sân gwàa níi nɔ̀ɔi {k} | A bit shorter than this, please.
not-too-short | ไม่ ต้อง สั้น มาก | mâi dtɔ̂ɔng sân mâak | not too short | ไม่ ต้อง สั้น มาก นะ {q} | mâi dtɔ̂ɔng sân mâak ná {q} | Not too short, okay?
wash-hair | สระ ผม | sà pǒm | wash hair | สระ ผม ด้วย {k} | sà pǒm dûai {k} | Wash it too, please.
tip | ทิป | típ | tip | นี่ ทิป {k} | nîi típ {k} | This is a tip for you.
""",
    "numbers.days": """
monday | วัน จันทร์ | wan jan | Monday | เจอ กัน วัน จันทร์ {k} | jəə gan wan jan {k} | See you on Monday.
tuesday | วัน อังคาร | wan ang-kaan | Tuesday | วัน อังคาร ว่าง ไหม {q} | wan ang-kaan wâang mǎi {q} | Are you free on Tuesday?
wednesday | วัน พุธ | wan pút | Wednesday | ร้าน ปิด วัน พุธ {k} | ráan bpìt wan pút {k} | The shop closes on Wednesdays.
thursday | วัน พฤหัส | wan pá-rʉ́-hàt | Thursday | ไป วัน พฤหัส {k} | bpai wan pá-rʉ́-hàt {k} | I'm going on Thursday.
friday | วัน ศุกร์ | wan sùk | Friday | วัน ศุกร์ ไป ไหน {q} | wan sùk bpai nǎi {q} | Where are you going on Friday?
saturday | วัน เสาร์ | wan sǎo | Saturday | ตลาด เปิด วัน เสาร์ {k} | dtà-làat bpə̀ət wan sǎo {k} | The market opens on Saturdays.
sunday | วัน อาทิตย์ | wan aa-tít | Sunday | กลับ วัน อาทิตย์ {k} | glàp wan aa-tít {k} | I go back on Sunday.
weekend | เสาร์ อาทิตย์ | sǎo aa-tít | the weekend | เสาร์ อาทิตย์ คน เยอะ | sǎo aa-tít kon yə́ | It's busy at the weekend.
which-day | วัน ไหน | wan nǎi | which day? | ว่าง วัน ไหน {q} | wâang wan nǎi {q} | Which day are you free?
date-of-month | วันที่ | wan-tîi | the date, the …th | วันที่ สิบสี่ {k} | wan-tîi sìp-sìi {k} | The 14th.
next-week | อาทิตย์ หน้า | aa-tít nâa | next week | เจอ กัน อาทิตย์ หน้า {k} | jəə gan aa-tít nâa {k} | See you next week.
next-month | เดือน หน้า | dʉan nâa | next month | กลับ เดือน หน้า {k} | glàp dʉan nâa {k} | I go back next month.
day-after-tomorrow | มะรืน | má-rʉʉn | the day after tomorrow | มะรืน เจอ กัน {k} | má-rʉʉn jəə gan {k} | See you the day after tomorrow.
birthday | วันเกิด | wan-gə̀ət | birthday | วันนี้ วันเกิด {I} | wan-níi wan-gə̀ət {I} | Today is my birthday.
year | ปี | bpii | year | ปี หน้า มา อีก {k} | bpii nâa maa ìik {k} | I'm coming again next year.
january | มกราคม | má-gà-raa-kom | January | เดือน มกราคม | dʉan má-gà-raa-kom | January
february | กุมภาพันธ์ | gum-paa-pan | February | เดือน กุมภาพันธ์ | dʉan gum-paa-pan | February
march | มีนาคม | mii-naa-kom | March | เดือน มีนาคม | dʉan mii-naa-kom | March
april | เมษายน | mee-sǎa-yon | April | เมษายน ร้อน มาก | mee-sǎa-yon rɔ́ɔn mâak | April is very hot.
may | พฤษภาคม | prʉ́t-sà-paa-kom | May | เดือน พฤษภาคม | dʉan prʉ́t-sà-paa-kom | May
june | มิถุนายน | mí-tù-naa-yon | June | เดือน มิถุนายน | dʉan mí-tù-naa-yon | June
july | กรกฎาคม | gà-rá-gà-daa-kom | July | เดือน กรกฎาคม | dʉan gà-rá-gà-daa-kom | July
august | สิงหาคม | sǐng-hǎa-kom | August | เดือน สิงหาคม | dʉan sǐng-hǎa-kom | August
september | กันยายน | gan-yaa-yon | September | กันยายน ฝน ตก เยอะ | gan-yaa-yon fǒn dtòk yə́ | It rains a lot in September.
october | ตุลาคม | dtù-laa-kom | October | เดือน ตุลาคม | dʉan dtù-laa-kom | October
november | พฤศจิกายน | prʉ́t-sà-jì-gaa-yon | November | เดือน พฤศจิกายน | dʉan prʉ́t-sà-jì-gaa-yon | November
december | ธันวาคม | tan-waa-kom | December | มา เดือน ธันวาคม {k} | maa dʉan tan-waa-kom {k} | I came in December.
""",
    "stay.airport": """
sim-card | ซิม | sim | SIM card | ซื้อ ซิม ที่ไหน {q} | sʉ́ʉ sim tîi-nǎi {q} | Where do I buy a SIM?
mobile-data | เน็ต | nét | internet, data | เน็ต หมด แล้ว {k} | nét mòt lɛ́ɛo {k} | My data has run out.
unlimited-data | เน็ต ไม่ อั้น | nét mâi ân | unlimited data | เอา เน็ต ไม่ อั้น {k} | ao nét mâi ân {k} | Unlimited data, please.
phone-number | เบอร์ โทร | bəə too | phone number | ขอ เบอร์ โทร หน่อย {k} | kɔ̌ɔ bəə too nɔ̀ɔi {k} | Could I have your phone number?
how-many-days | กี่ วัน | gìi wan | how many days? | มา กี่ วัน {q} | maa gìi wan {q} | How many days are you here?
where-staying | พัก ที่ไหน | pák tîi-nǎi | where are you staying? | พัก ที่ไหน {q} | pák tîi-nǎi {q} | Where are you staying?
bag-missing | กระเป๋า หาย | grà-bpǎo hǎai | my bag is missing | กระเป๋า {I} หาย {k} | grà-bpǎo {I} hǎai {k} | My bag is missing.
call-a-car | เรียก รถ | rîak rót | call a car | เรียก รถ ได้ ที่ไหน {q} | rîak rót dâai tîi-nǎi {q} | Where can I call a car?
pickup-point | จุด รับ รถ | jùt ráp rót | pick-up point | จุด รับ รถ อยู่ ที่ไหน {q} | jùt ráp rót yùu tîi-nǎi {q} | Where is the pick-up point?
gate-or-door | ประตู | bprà-dtuu | door, gate | ประตู สาม {k} | bprà-dtuu sǎam {k} | Door three.
arrivals | ขา เข้า | kǎa kâo | arrivals | ชั้น นี้ ขา เข้า | chán níi kǎa kâo | This floor is arrivals.
departures | ขา ออก | kǎa ɔ̀ɔk | departures | ขา ออก ชั้น ไหน {q} | kǎa ɔ̀ɔk chán nǎi {q} | Which floor is departures?
queue-up | ต่อ คิว | dtɔ̀ɔ kiu | queue up | ต่อ คิว ตรงนี้ ไหม {q} | dtɔ̀ɔ kiu dtrong-níi mǎi {q} | Do I queue here?
immigration | ตรวจ คน เข้า เมือง | dtrùat kon kâo mʉang | immigration | ตรวจ คน เข้า เมือง อยู่ ชั้น นี้ | dtrùat kon kâo mʉang yùu chán níi | Immigration is on this floor.
""",
    "move.fares": """
songthaew | สองแถว | sɔ̌ɔng-tɛ̌ɛo | songthaew (baht bus) | นั่ง สองแถว ไป {k} | nâng sɔ̌ɔng-tɛ̌ɛo bpai {k} | I'll go by songthaew.
do-you-pass | ผ่าน | pàan | go past | ผ่าน ตลาด ไหม {q} | pàan dtà-làat mǎi {q} | Do you go past the market?
per-person | คน ละ | kon lá | per person | คน ละ สิบ บาท | kon lá sìp bàat | Ten baht each.
hire-the-whole-car | เหมา | mǎo | hire the whole vehicle | ไม่ เหมา {k} | mâi mǎo {k} | Not a private hire.
press-the-bell | กด กริ่ง | gòt grìng | press the bell | กด กริ่ง ด้วย {k} | gòt grìng dûai {k} | Press the bell, please.
get-off-here | ลง ตรงนี้ | long dtrong-níi | get off here | ลง ตรงนี้ {k} | long dtrong-níi {k} | I'm getting off here.
get-on-where | ขึ้น ที่ไหน | kʉ̂n tîi-nǎi | where do I get on? | ขึ้น รถ ที่ไหน {q} | kʉ̂n rót tîi-nǎi {q} | Where do I get on?
deal | ตกลง | dtòk-long | agreed, deal | ตกลง {k} | dtòk-long {k} | Deal.
its-full | เต็ม | dtem | full | รถ เต็ม แล้ว | rót dtem lɛ́ɛo | It's full already.
bus-stop | ป้าย รถเมล์ | bpâai rót-mee | bus stop | ป้าย รถเมล์ อยู่ ไกล ไหม {q} | bpâai rót-mee yùu glai mǎi {q} | Is the bus stop far?
two-people | สอง คน | sɔ̌ɔng kon | two people | สอง คน เท่าไหร่ {q} | sɔ̌ɔng kon tâo-rài {q} | How much for two people?
""",
    "move.travel": """
rent-a-scooter | เช่า มอเตอร์ไซค์ | châo mɔɔ-dtəə-sai | rent a scooter | อยาก เช่า มอเตอร์ไซค์ {k} | yàak châo mɔɔ-dtəə-sai {k} | I'd like to rent a scooter.
per-day | วัน ละ | wan lá | per day | วัน ละ เท่าไหร่ {q} | wan lá tâo-rài {q} | How much per day?
deposit | มัดจำ | mát-jam | deposit | มัดจำ เท่าไหร่ {q} | mát-jam tâo-rài {q} | How much is the deposit?
not-leaving-passport | ไม่ ฝาก พาสปอร์ต | mâi fàak pâat-bpɔ̀ɔt | I won't leave my passport | ไม่ ฝาก พาสปอร์ต {k} | mâi fàak pâat-bpɔ̀ɔt {k} | I won't leave my passport.
helmet | หมวก กันน็อก | mùak gan-nɔ́k | helmet | ขอ หมวก กันน็อก สอง ใบ {k} | kɔ̌ɔ mùak gan-nɔ́k sɔ̌ɔng bai {k} | Two helmets, please.
driving-licence | ใบ ขับขี่ | bai kàp-kìi | driving licence | มี ใบ ขับขี่ {k} | mii bai kàp-kìi {k} | I have a licence.
scratch | รอย | rɔɔi | mark, scratch | มี รอย อยู่ แล้ว {k} | mii rɔɔi yùu lɛ́ɛo {k} | That scratch was already there.
photo-to-keep | ถ่าย รูป ไว้ | tàai rûup wái | take a photo to keep | ขอ ถ่าย รูป ไว้ {k} | kɔ̌ɔ tàai rûup wái {k} | Let me take a photo to keep.
fill-the-tank | เต็ม ถัง | dtem tǎng | a full tank | เติม เต็ม ถัง {k} | dtəəm dtem tǎng {k} | Fill it up, please.
petrol | น้ำมัน | nám-man | petrol, oil | น้ำมัน ใกล้ หมด แล้ว {k} | nám-man glâi mòt lɛ́ɛo {k} | It's nearly out of petrol.
flat-tyre | ยาง แบน | yaang bɛɛn | flat tyre | ยาง แบน {k} | yaang bɛɛn {k} | I've got a flat tyre.
broken-down | รถ เสีย | rót sǐa | broken down | รถ เสีย ตรงนี้ {k} | rót sǐa dtrong-níi {k} | I've broken down here.
return-the-bike | คืน รถ | kʉʉn rót | return the bike | คืน รถ พรุ่งนี้ {k} | kʉʉn rót prûng-níi {k} | I'll return it tomorrow.
drive-slowly | ขับ ช้าๆ | kàp cháa-cháa | drive slowly | ขับ ช้าๆ นะ {q} | kàp cháa-cháa ná {q} | Drive slowly, okay?
""",
    "people.temples": """
the-wai | ไหว้ | wâai | wai (palms together) | ไหว้ ก่อน เข้า | wâai gɔ̀ɔn kâo | Wai before you go in.
dress-politely | แต่งตัว สุภาพ | dtɛ̀ng-dtua sù-pâap | dress politely | แต่งตัว สุภาพ ไป วัด | dtɛ̀ng-dtua sù-pâap bpai wát | Dress politely for the temple.
cover-shoulders | ปิด ไหล่ | bpìt lài | cover your shoulders | ต้อง ปิด ไหล่ ไหม {q} | dtɔ̂ɔng bpìt lài mǎi {q} | Do I need to cover my shoulders?
shorts | กางเกง ขา สั้น | gaang-geeng kǎa sân | shorts | ใส่ กางเกง ขา สั้น ได้ ไหม {q} | sài gaang-geeng kǎa sân dâai mǎi {q} | Can I wear shorts?
wrap-cloth | ผ้า คลุม | pâa klum | cover-up, wrap | ขอ ยืม ผ้า คลุม ได้ ไหม {q} | kɔ̌ɔ yʉʉm pâa klum dâai mǎi {q} | Could I borrow a cover-up?
may-i-go-in | เข้า ได้ ไหม | kâo dâai mǎi | may I go in? | เข้า ได้ ไหม {q} | kâo dâai mǎi {q} | May I go in?
photos-okay | ถ่าย รูป ได้ ไหม | tàai rûup dâai mǎi | may I take photos? | ถ่าย รูป ข้างใน ได้ ไหม {q} | tàai rûup kâang-nai dâai mǎi {q} | May I take photos inside?
no-photos | ห้าม ถ่าย รูป | hâam tàai rûup | no photos | ข้างใน ห้าม ถ่าย รูป | kâang-nai hâam tàai rûup | No photos inside.
do-not-touch | ห้าม จับ | hâam jàp | do not touch | ห้าม จับ พระพุทธรูป | hâam jàp prá-pút-tá-rûup | Don't touch the Buddha image.
buddha-image | พระพุทธรูป | prá-pút-tá-rûup | Buddha image | พระพุทธรูป สวย มาก {k} | prá-pút-tá-rûup sǔai mâak {k} | The Buddha image is beautiful.
make-merit | ทำบุญ | tam-bun | make merit | มา ทำบุญ {k} | maa tam-bun {k} | I'm here to make merit.
donate | บริจาค | bɔɔ-rí-jàak | donate | บริจาค ที่ไหน {q} | bɔɔ-rí-jàak tîi-nǎi {q} | Where do I donate?
incense | ธูป | tûup | incense | ธูป สาม ดอก {k} | tûup sǎam dɔ̀ɔk {k} | Three sticks of incense, please.
candle | เทียน | tian | candle | เทียน หนึ่ง เล่ม {k} | tian nʉ̀ng lêm {k} | One candle, please.
flowers | ดอกไม้ | dɔ̀ɔk-mái | flowers | ซื้อ ดอกไม้ ที่ไหน {q} | sʉ́ʉ dɔ̀ɔk-mái tîi-nǎi {q} | Where can I buy flowers?
""",
    "sounds.softeners": """
im-off-then | ไป นะ | bpai ná | I'm off, okay? | ไป นะ {q} | bpai ná {q} | I'm off now, okay?
hang-on | รอ หน่อย นะ | rɔɔ nɔ̀ɔi ná | hang on a moment | รอ หน่อย นะ {q} | rɔɔ nɔ̀ɔi ná {q} | Hang on a moment, okay?
friendly-yes | จ้ะ | jâ | yes (warm, to friends or someone younger) | ได้ จ้ะ | dâai jâ | Sure thing.
and-you | คุณ ล่ะ | kun lâ | and you? | {I} สบายดี / คุณ ล่ะ {q} | {I} sà-baai-dii / kun lâ {q} | I'm well, and you?
not-really | หรอก | rɔ̀ɔk | softens a no | ไม่ แพง หรอก {k} | mâi pɛɛng rɔ̀ɔk {k} | It's not expensive, really.
this-is-the-one | นี่ แหละ | nîi lɛ̀ | this is the one | นี่ แหละ {k} | nîi lɛ̀ {k} | This is the one.
thatll-do | ก็ ได้ | gɔ̂ dâai | fine, that'll do | อันนี้ ก็ ได้ {k} | an-níi gɔ̂ dâai {k} | This one's fine too.
maybe-so | มั้ง | máng | probably | ใช่ มั้ง {k} | châi máng {k} | Probably, yes.
""",
    "eat.allergies": """
didnt-order-this | ไม่ได้ สั่ง | mâi-dâai sàng | didn't order | อันนี้ ไม่ได้ สั่ง {k} | an-níi mâi-dâai sàng {k} | I didn't order this.
not-pork-chicken | สั่ง ไก่ / ไม่ ใช่ หมู | sàng gài / mâi châi mǔu | ordered chicken, not pork | {I} สั่ง ไก่ / ไม่ ใช่ หมู {k} | {I} sàng gài / mâi châi mǔu {k} | I ordered chicken, not pork.
gone-cold | เย็น แล้ว | yen lɛ́ɛo | gone cold | ซุป เย็น แล้ว {k} | súp yen lɛ́ɛo {k} | The soup has gone cold.
not-cooked | ไม่ สุก | mâi sùk | not cooked through | ไก่ ไม่ สุก {k} | gài mâi sùk {k} | The chicken isn't cooked.
too-salty | เค็ม ไป | kem bpai | too salty | อันนี้ เค็ม ไป หน่อย {k} | an-níi kem bpai nɔ̀ɔi {k} | This is a bit too salty.
hair-in-it | มี เส้น ผม | mii sên pǒm | there's a hair | มี เส้น ผม ใน อาหาร {k} | mii sên pǒm nai aa-hǎan {k} | There's a hair in my food.
not-here-yet | ยัง ไม่ มา | yang mâi maa | hasn't come yet | อาหาร ยัง ไม่ มา {k} | aa-hǎan yang mâi maa {k} | The food hasn't come yet.
waited-long | รอ นาน แล้ว | rɔɔ naan lɛ́ɛo | waited a long time | รอ นาน แล้ว {k} | rɔɔ naan lɛ́ɛo {k} | I've been waiting a long time.
can-you-change-it | เปลี่ยน ได้ ไหม | bplìan dâai mǎi | can you change it? | เปลี่ยน อันนี้ ได้ ไหม {q} | bplìan an-níi dâai mǎi {q} | Could you change this one?
make-it-again | ทำ ใหม่ | tam mài | make it again | ทำ ใหม่ ได้ ไหม {q} | tam mài dâai mǎi {q} | Could you make it again?
bill-is-wrong | คิด เงิน ผิด | kít ngən pìt | the bill is wrong | คิด เงิน ผิด หรือเปล่า {q} | kít ngən pìt rʉ̌ʉ-bplàao {q} | Is there a mistake in the bill?
""",
    "sounds.tones": """
galangal | ข่า | kàa | galangal | ใส่ ข่า ด้วย | sài kàa dûai | Put galangal in too.
value-or-fee | ค่า | kâa | cost, fee | ค่า รถ เท่าไหร่ {q} | kâa rót tâo-rài {q} | How much is the fare?
trade | ค้า | káa | trade | {I} ค้า ขาย {k} | {I} káa kǎai {k} | I'm in trade.
leg | ขา | kǎa | leg | เจ็บ ขา {k} | jèp kǎa {k} | My leg hurts.
mat | เสื่อ | sʉ̀a | mat | นั่ง บน เสื่อ | nâng bon sʉ̀a | Sit on the mat.
unlucky | ซวย | suai | unlucky | วันนี้ ซวย มาก | wan-níi suai mâak | I'm so unlucky today.
forest | ป่า | bpàa | forest | เดิน ป่า {k} | dəən bpàa {k} | I'm hiking in the forest.
rice-field | นา | naa | rice field | บ้าน อยู่ กลาง นา | bâan yùu glaang naa | The house is in the middle of a rice field.
face | หน้า | nâa | face | ล้าง หน้า | láang nâa | Wash your face.
younger-aunt | น้า | náa | aunt or uncle (mum's younger sibling) | น้า มา แล้ว | náa maa lɛ́ɛo | My aunt is here.
thick | หนา | nǎa | thick | เสื้อ หนา | sʉ̂a nǎa | A thick shirt.
""",
}

# Sets that differ by tone alone (or by one sound). (n) marks a word already in the course.
TONE_SETS = [
    ["ข่า", "ค่า", "ค้า", "ขา"],
    ["เสือ", "เสื้อ", "เสื่อ"],
    ["ข้าว", "ขาว", "ข่าว"],
    ["มา", "ม้า", "หมา"],
    ["ใหม่", "ไม่", "ไหม"],
    ["นา", "หน้า", "น้า", "หนา"],
    ["ป่า", "ป้า"],
    ["ห้า", "หา"],
    ["สวย", "ซวย"],
    ["ไกล", "ใกล้"],
]

# title | place, person ; then lines: them | roman | English | stage ;; you | roman | English
SCENES: dict[str, dict] = {
    "seven-eleven-toastie": {"topic": "eat.seven-eleven", "title": "A toastie at midnight", "who": "f", "lines": """
อุ่น ไหม คะ | ùn mǎi ká | Shall I heat it up? | The clerk holds up your toastie. ;; อุ่น ให้ หน่อย {k} | ùn hâi nɔ̀ɔi {k} | Heat it up for me, please.
รับ ถุง ไหม คะ | ráp tǔng mǎi ká | Would you like a bag? | The machine hums behind her. ;; ไม่ เอา ถุง {k} | mâi ao tǔng {k} | No bag, thanks.
ทั้งหมด แปดสิบห้า บาท ค่ะ | táng-mòt bpɛ̀ɛt-sìp-hâa bàat kâ | 85 baht altogether. | She turns the screen to you. ;; สแกน จ่าย ได้ ไหม {q} | sà-gɛɛn jàai dâai mǎi {q} | Can I scan to pay?
ได้ ค่ะ / สแกน ตรงนี้ ค่ะ | dâai kâ / sà-gɛɛn dtrong-níi kâ | Yes. Scan here. | She points at the code. ;; ขอบคุณ {k} | kɔ̀ɔp-kun {k} | Thank you.
"""},
    "massage-one-hour": {"topic": "buy.services", "title": "One hour, not too hard", "who": "f", "lines": """
สวัสดี ค่ะ / นวด อะไร ดี คะ | sà-wàt-dii kâ / nûat à-rai dii ká | Hello. Which massage would you like? | She hands you a menu. ;; นวด ไทย หนึ่ง ชั่วโมง {k} | nûat tai nʉ̀ng chûa-moong {k} | Thai massage, one hour, please.
แรง ไป ไหม คะ | rɛɛng bpai mǎi ká | Is that too hard? | Her elbow finds your shoulder. ;; เบา หน่อย {k} | bao nɔ̀ɔi {k} | A bit softer, please.
แบบนี้ ดี ไหม คะ | bɛ̀ɛp-níi dii mǎi ká | Is this good? | She eases off. ;; กำลัง ดี {k} | gam-lang dii {k} | Just right.
เสร็จ แล้ว ค่ะ | sèt lɛ́ɛo kâ | All done. | She brings you a cup of tea. ;; สบาย มาก / ขอบคุณ {k} | sà-baai mâak / kɔ̀ɔp-kun {k} | That felt great. Thank you.
"""},
    "sim-seven-days": {"topic": "stay.airport", "title": "A SIM before the taxi", "who": "f", "lines": """
ใช้ กี่ วัน คะ | chái gìi wan ká | How many days do you need? | The SIM counter, just past arrivals. ;; เจ็ด วัน {k} | jèt wan {k} | Seven days.
เอา เน็ต ไม่ อั้น ไหม คะ | ao nét mâi ân mǎi ká | Do you want unlimited data? | She slides over the price list. ;; เอา {k} / เท่าไหร่ {q} | ao {k} / tâo-rài {q} | Yes. How much is it?
สอง ร้อย ค่ะ / ขอ พาสปอร์ต ด้วย ค่ะ | sɔ̌ɔng rɔ́ɔi kâ / kɔ̌ɔ pâat-bpɔ̀ɔt dûai kâ | 200. And your passport, please. | She has to register the card. ;; นี่ {k} | nîi {k} | Here you are.
เรียบร้อย แล้ว ค่ะ | rîap-rɔ́ɔi lɛ́ɛo kâ | All done. | Two bars appear, then four. ;; ขอบคุณ มาก {k} | kɔ̀ɔp-kun mâak {k} | Thank you very much.
"""},
    "baht-bus": {"topic": "move.fares", "title": "Ten baht to the market", "who": "m", "lines": """
ไป ไหน ครับ | bpai nǎi kráp | Where to? | A songthaew slows beside you. ;; ผ่าน ตลาด ไหม {q} | pàan dtà-làat mǎi {q} | Do you go past the market?
ผ่าน ครับ / เหมา ไหม ครับ | pàan kráp / mǎo mǎi kráp | Yes. Do you want to hire the whole thing? | He leans out, hopeful. ;; ไม่ เหมา {k} / คน ละ เท่าไหร่ {q} | mâi mǎo {k} / kon lá tâo-rài {q} | No private hire. How much each?
คน ละ สิบ บาท ครับ | kon lá sìp bàat kráp | Ten baht each. | He nods at the back. ;; ตกลง {k} | dtòk-long {k} | Deal.
ถึง ตลาด แล้ว ครับ | tʉ̌ng dtà-làat lɛ́ɛo kráp | Here's the market. | You pressed the bell in time. ;; นี่ สิบ บาท / ขอบคุณ {k} | nîi sìp bàat / kɔ̀ɔp-kun {k} | Here's ten baht. Thank you.
"""},
    "scooter-hire": {"topic": "move.travel", "title": "A scooter for three days", "who": "m", "lines": """
เช่า กี่ วัน ครับ | châo gìi wan kráp | How many days? | A row of scooters under a tin roof. ;; สาม วัน / วัน ละ เท่าไหร่ {q} | sǎam wan / wan lá tâo-rài {q} | Three days. How much per day?
วัน ละ สอง ร้อย ห้าสิบ ครับ / ขอ พาสปอร์ต ครับ | wan lá sɔ̌ɔng rɔ́ɔi hâa-sìp kráp / kɔ̌ɔ pâat-bpɔ̀ɔt kráp | 250 a day. Passport, please. | He holds out his hand. ;; ไม่ ฝาก พาสปอร์ต {k} / จ่าย มัดจำ ได้ ไหม {q} | mâi fàak pâat-bpɔ̀ɔt {k} / jàai mát-jam dâai mǎi {q} | I won't leave my passport. Can I pay a deposit?
ได้ ครับ / มัดจำ สาม พัน ครับ | dâai kráp / mát-jam sǎam pan kráp | Okay. The deposit is 3,000. | He finds a receipt book. ;; ตกลง {k} / ขอ หมวก กันน็อก สอง ใบ {k} | dtòk-long {k} / kɔ̌ɔ mùak gan-nɔ́k sɔ̌ɔng bai {k} | Deal. Two helmets, please.
ดู รถ ก่อน นะ ครับ | duu rót gɔ̀ɔn ná kráp | Have a look at the bike first. | There is a long scratch by the wheel. ;; มี รอย อยู่ แล้ว / ขอ ถ่าย รูป ไว้ {k} | mii rɔɔi yùu lɛ́ɛo / kɔ̌ɔ tàai rûup wái {k} | It's already scratched. Let me take a photo.
"""},
    "temple-visit": {"topic": "people.temples", "title": "Into the temple", "who": "f", "lines": """
ถอด รองเท้า ก่อน นะ คะ | tɔ̀ɔt rɔɔng-táao gɔ̀ɔn ná ká | Shoes off first, please. | A volunteer sits by the door. ;; ได้ {k} | dâai {k} | Of course.
ใส่ กางเกง ขา สั้น เข้า ไม่ได้ ค่ะ | sài gaang-geeng kǎa sân kâo mâi-dâai kâ | You can't go in wearing shorts. | She looks at your knees, kindly. ;; ขอ ยืม ผ้า คลุม ได้ ไหม {q} | kɔ̌ɔ yʉʉm pâa klum dâai mǎi {q} | Could I borrow a cover-up?
ได้ ค่ะ / นี่ ค่ะ | dâai kâ / nîi kâ | Of course. Here you are. | She takes one from a basket. ;; ถ่าย รูป ข้างใน ได้ ไหม {q} | tàai rûup kâang-nai dâai mǎi {q} | May I take photos inside?
ได้ ค่ะ / แต่ เงียบๆ นะ คะ | dâai kâ / dtɛ̀ɛ ngîap-ngîap ná ká | Yes, but quietly, please. | Someone inside is chanting. ;; ขอบคุณ {k} | kɔ̀ɔp-kun {k} | Thank you.
"""},
    "wrong-order": {"topic": "eat.allergies", "title": "Not what you ordered", "who": "f", "lines": """
อาหาร ได้ แล้ว ค่ะ | aa-hǎan dâai lɛ́ɛo kâ | Your food is ready. | She puts down a plate of pork. ;; อันนี้ ไม่ได้ สั่ง {k} | an-níi mâi-dâai sàng {k} | I didn't order this.
สั่ง อะไร ไป คะ | sàng à-rai bpai ká | What did you order? | She reaches for her notepad. ;; สั่ง ไก่ / ไม่ ใช่ หมู {k} | sàng gài / mâi châi mǔu {k} | Chicken, not pork.
ขอโทษ ค่ะ / ทำ ใหม่ ให้ นะ คะ | kɔ̌ɔ-tôot kâ / tam mài hâi ná ká | Sorry. I'll make it again for you. | She takes the plate back. ;; ไม่เป็นไร / รอ ได้ {k} | mâi-bpen-rai / rɔɔ dâai {k} | No problem. I can wait.
"""},
    "which-day": {"topic": "numbers.days", "title": "Friday, then", "who": "f", "lines": """
ว่าง วัน ไหน คะ | wâang wan nǎi ká | Which day are you free? | She has her calendar open. ;; วัน ศุกร์ {k} | wan sùk {k} | Friday.
วัน ศุกร์ ที่ สิบสี่ ใช่ไหม คะ | wan sùk tîi sìp-sìi châi-mǎi ká | Friday the 14th, right? | She counts along the row. ;; ใช่ / ตอนเย็น {k} | châi / dtɔɔn-yen {k} | Yes, in the evening.
เจอ กัน กี่ โมง ดี คะ | jəə gan gìi moong dii ká | What time shall we meet? | Her pen is ready. ;; หก โมง เย็น {k} | hòk moong yen {k} | Six o'clock.
เจอ กัน วัน ศุกร์ ค่ะ | jəə gan wan sùk kâ | See you on Friday. | She writes it down and underlines it. ;; เจอ กัน {k} | jəə gan {k} | See you then.
"""},
}

# The two wrong replies for each of your turns, by the word whose example sentence is said. Every one is recorded for its own word
# already, so they cost no extra clips; each is something a learner could really reach for, and does not answer what was asked.
WRONG: dict[str, list[tuple[str, str]]] = {
    "seven-eleven-toastie": [("are-you-a-member", "bread"), ("top-up", "chopsticks"), ("plain-water", "no-bag"), ("bread", "pay-by-card")],
    "massage-one-hour": [("laundry", "haircut"), ("per-hour", "tip"), ("oil-massage", "ready-when"), ("massage", "softer")],
    "sim-seven-days": [("where-staying", "gate-or-door"), ("bag-missing", "queue-up"), ("call-a-car", "mobile-data"), ("unlimited-data", "sim-card")],
    "baht-bus": [("two-people", "press-the-bell"), ("get-on-where", "bus-stop"), ("get-off-here", "do-you-pass"), ("hire-the-whole-car", "get-on-where")],
    "scooter-hire": [("driving-licence", "broken-down"), ("fill-the-tank", "flat-tyre"), ("return-the-bike", "petrol"), ("per-day", "deposit")],
    "temple-visit": [("incense", "donate"), ("flowers", "candle"), ("shorts", "wrap-cloth"), ("incense", "cover-shoulders")],
    "wrong-order": [("not-here-yet", "bill-is-wrong"), ("gone-cold", "bill-is-wrong"), ("hair-in-it", "too-salty")],
    "which-day": [("december", "year"), ("wednesday", "december"), ("date-of-month", "sunday"), ("tuesday", "friday")],
}
