# solve.sh name... : each person from their two portraits: shape, every edge, hairline and brows, relief. About three minutes each. Log: work/people/solve-<name>.log
cd "$(dirname "$0")"; PY=../.venv/Scripts/python.exe
for n in "$@"; do L=../work/people/solve-$n.log; : > $L; q() { grep -E "front|turn |share|OWN|shade|moved|ear|pass by|far edge|Error|error" >> $L; }
clay() { TURN=24 sh blender.sh clay.py $1 $n 2>&1 | grep -E "Error|CLAY" >> $L; }
[ -f solved/$n.npy ] && rm solved/$n.npy
if [ "$MORE" != 1 ]; then clay s; $PY face3d.py $n s 2>&1 | q; fi; clay n; if [ "$POLISH" != 1 ]; then $PY face3d.py $n n 2>&1 | q; clay n; fi  # POLISH=1: the shapes are right, only the last fraction again
$PY face3d.py $n n finish 2>&1 | q; clay n; $PY face3d.py $n n finish 2>&1 | q; clay n; $PY own.py $n 2>&1 | q; $PY relief.py $n show ../work/people/out/relief-$n.png 2>&1 | q; clay n; echo DONE >> $L; done
