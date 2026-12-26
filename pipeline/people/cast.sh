#!/bin/sh
# build cast members from start to finish, in order: cast.sh ploy ton
cd "$(dirname "$0")"; py=../.venv/Scripts/python.exe
sh blender.sh fit_shot.py "$@" 2>&1 | grep -E "Error|line [0-9]"
for k in 1 2 3; do $py fit.py "$@" 2>&1 | grep -E "^FIT|Error"; sh blender.sh fit_shot.py "$@" 2>&1 | grep -E "Error|line [0-9]"; done
$py photo.py "$@" 2>&1 | grep -E "PHOTO|Error"; sh blender.sh fit_shot.py "$@" 2>&1 | grep -E "Error"; $py pair.py "$@"
for n in "$@"; do sh blender.sh whole.py "$n" 2>&1 | grep -E "^PERSON|Error|line [0-9]"; done; $py sheet.py "$@"; echo CASTDONE
