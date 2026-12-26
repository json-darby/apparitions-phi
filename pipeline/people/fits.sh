#!/bin/sh
# measure cast faces from their portraits: fits.sh theo fah
cd "$(dirname "$0")"; py=../.venv/Scripts/python.exe
sh blender.sh fit_shot.py "$@" 2>&1 | grep -E "Error|line [0-9]"
for k in 1 2 3; do $py fit.py "$@" 2>&1 | grep -E "^FIT|Error"; sh blender.sh fit_shot.py "$@" 2>&1 | grep -E "Error|line [0-9]"; done
$py photo.py "$@" 2>&1 | grep -E "PHOTO|Error"; echo FITSDONE
