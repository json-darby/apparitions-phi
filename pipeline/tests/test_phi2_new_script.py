"""The new Phi 2 Thai: every line agrees with its romanisation, sound by sound, in both forms."""
from phi2 import new_script_check as C


def test_every_new_line_passes(monkeypatch):
    monkeypatch.setattr(C, "write", lambda have: None)  # check only; writing is the command's job
    assert C.main() == 0


def test_a_wrong_tone_is_caught():
    assert C.R.from_thai("ค้า") == "káa"
    assert C.bare("káa") != C.bare("kâa")
    assert C.bare("dâai") == C.bare("dâi")
