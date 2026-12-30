# Characters: what they are made from

Kept up to date from 29 December 2026. Add a line whenever something new is used.

## Bodies and movement: Microsoft Rocketbox
- **From:** https://github.com/microsoft/Microsoft-Rocketbox
- **Licence:** MIT, Copyright (c) 2020 Microsoft. Free to change and to sell in an app. **The notice in `LICENSE-Microsoft-Rocketbox.txt` must ship with the app** (Settings, Licences).
- **Bodies used:** Female_Adult_03 (women), Male_Adult_12 (Theo). Male_Adult_16 is downloaded but not used yet.
- **Used on Theo so far:** m_walk_cool_01 (walk), m_dancing_neutral (dance, slowed 10.6% to 120 beats a minute), m_gestic_talk_relaxed_01 (standing pose).
- Not stated by Microsoft: whether the movements were recorded from real people.

Movement files downloaded:
- walks: m_walk_cool_01, m_walk_neutral_01, m_walk_stroll_01, m_walk_stroll_02
- dances: m_dancing_cool, m_dancing_neutral
- moves: f_drink_drinking, f_gestic_laugh_low, f_gestic_talk_relaxed_01, f_sit_table_idle_neutral_01, m_drink_drinking, m_gestic_laugh_low, m_gestic_talk_relaxed_01, m_sit_table_idle_neutral_01
- walks2: 20 more walks, 12 for women and 8 for men (two are copies of others: f_walk_neutral_04 and m_walk_neutral)
- pack: f_dancing_affective, f_dancing_cool, f_dancing_neutral, f_drink_idle, f_gestic_laugh_loud, f_gestic_listen_accept_01, f_gestic_listen_accept_03, f_gestic_listen_deny_01, f_gestic_listen_neutral_01, f_gestic_listen_relaxed_01, f_gestic_shrug_01, f_gestic_talk_cool, f_gestic_talk_excited_01, f_gestic_talk_neutral_01, f_gestic_talk_neutral_02, f_gestic_talk_relaxed_02, f_gestic_thoughtful_01, f_idle_breathe_01, f_idle_neutral_01, f_idle_neutral_02, f_sit_chair_idle_neutral_01, f_sit_chair_idle_relaxed_01, f_sit_down_chair_01, f_sit_stand_up_chair_01, f_walk_cool_01, f_walk_neutral_01, f_walk_start, f_walk_stop, f_walk_stroll_01, f_wave_01, m_dancing_silly, m_drink_idle, m_gestic_laugh_loud, m_gestic_listen_accept_01, m_gestic_listen_accept_03, m_gestic_listen_deny_01, m_gestic_listen_neutral_01, m_gestic_listen_relaxed_01, m_gestic_shrug_01, m_gestic_talk_cool, m_gestic_talk_excited_01, m_gestic_talk_neutral_01, m_gestic_talk_neutral_02, m_gestic_talk_relaxed_02, m_gestic_thoughtful_01, m_idle_breathe_01, m_idle_neutral_01, m_idle_neutral_02, m_sit_chair_idle_neutral_01, m_sit_chair_idle_relaxed_01, m_sit_down_chair_01, m_sit_stand_up_chair_01, m_walk_start, m_walk_stop, m_wave_01

## Heads: Google GNM (since 29 December 2026)
- **From:** https://github.com/google/gnm
- **Licence:** Apache-2.0. Free to change and to sell in an app. **The licence in `LICENSE-Google-GNM.txt` and a credit must ship with the app** (Settings, Licences).
- **Used for:** the whole head of every new person (skin surface, ears, eyeballs, teeth, tongue and expressions), reshaped to each person's own portraits by our own programs. It runs on our own computer; it is not a paid service and generates no pictures.
- **Skin, eyes and hair:** made by our own code from the portraits listed below.
- **Drawing tools, nothing of theirs ships:** Blender, Mitsuba 3 and Dr.Jit.

## Noses and ears of the women (the earlier heads, replaced by the ones above)
- **Noses:** the nose of the MakeHuman base mesh, reshaped to each person's own portrait. Licence: CC0 (public domain). No credit required; we name it anyway.
- **Ears:** the ear of the Meta Momentum Human Rig (MHR), reshaped the same way. Licence: Apache-2.0. **Its licence text and a credit must ship with the app** (Settings, Licences).
- Both were already on disk from earlier work (`work/people/`). Nothing was downloaded for this.
- **Eyelashes:** made by our own code (`lashin.py`).

## Faces: our own invented people
- Every portrait was generated with Google's image models on Vertex AI from written descriptions. Nobody shown is a real person, and no real person's name or photo was used.
- **Cast:** Fah, Ploy, Pim, Mai, Nok, Bank, Lek, Ton, Theo.
- **Added 29 December 2026:** Björn, Kaew, and people from Kenya, Zambia, Britain, Nigeria, Jamaica, South Africa, the Netherlands (Clara), Sweden and Ireland, and two Thai women.
- **Ten more people** were blended from those portraits, with no new generation.
- In the app everyone is credited as AI-generated.

## Looked at, not used in any character
- **SFHQ-T2I faces** (David Beniaguev, MIT): 12 pictures looked at and rejected.
- **CMU motion capture 16_15:** used only in Theo's first walk test, since replaced.

## Before release
- Put the Rocketbox notice under Licences in Settings, and the Apache-2.0 licence with a credit to Google GNM beside it. Add Meta MHR only if one of the earlier heads, or anything else made from it, ships.
- Take the zigzag stitch off the back pocket of Theo's jeans, and check all clothes for brand marks.

## Where the files are
Models, portraits and renders are too large, and too easy to copy, for a public repository. They stay in `pipeline/work/people-base/` and `generated/`, which git ignores, and need their own backup.

## Tools here
- `final_check.py`: a finished person measured against their portrait.
- `skin_check.py`: skin colour, detail and joins.
- `movement_check.py`: every movement file measured on the plain skeleton (run inside Blender).
