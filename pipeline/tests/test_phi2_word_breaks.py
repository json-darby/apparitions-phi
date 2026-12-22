from phi2.word_breaks import breaks_for, roman_words


def test_roman_words_counts_syllables():
    assert roman_words("hɔ̂ɔng-nám yùu tîi-nǎi") == [2, 1, 2]
    assert roman_words("kɔ̌ɔ ___ nɔ̀ɔi kráp") == [1, 1, 1]


def test_breaks_follow_the_romanised_words():
    assert breaks_for("ห้องน้ำอยู่ที่ไหน", "hɔ̂ɔng-nám yùu tîi-nǎi") == [7, 11]
    # a token the analyser joins (กินข้าว) is still split where the romanisation says
    assert breaks_for("ผมกินข้าว", "pǒm gin kâao") == [2, 5]
    # no break where a real space already is
    assert breaks_for("สวัสดี ครับ", "sà-wàt-dii kráp") == []


def test_no_breaks_when_the_syllables_do_not_line_up():
    assert breaks_for("ผมกินข้าว", "pǒm gin-kâao-láew") is None
    assert breaks_for("กิน", "gin") is None
