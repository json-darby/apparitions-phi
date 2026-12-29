# whole.sh <name> [...]: one person from their row of the cast to the game, every step in order: plain body, real body, how its flesh moves (shoulders, armpits, elbows, the twist of an arm), shirt, where the shirt gives way, head and teeth, skin, pack. STORY_TO says where to
cd "$(dirname "$0")"; export PYTHONIOENCODING=utf8 PYTHONDONTWRITEBYTECODE=1 OMP_NUM_THREADS=3 OPENBLAS_NUM_THREADS=3; PY=../.venv/Scripts/python.exe; W=../work/people; L=$W/log; mkdir -p $L
# ONLY=1: the body and the shirt are as they were, only the last steps again
b(){ sh blender.sh "$@" </dev/null; }
for n in "$@"; do
  if [ -z "$ONLY" ]; then NOREAL=1 b drape.py dump $n > $L/$n.txt 2>&1; grep -q "^DUMP $n" $L/$n.txt || { echo "STOPPED $n at the plain body"; continue; }; cp $W/drape-$n.npz $W/body-$n.npz
  $PY -X utf8 realbody.py $n >> $L/$n.txt 2>&1; grep -E "wrapped" $L/$n.txt || { echo "STOPPED $n at the real body"; continue; }
  b drape.py dump $n >> $L/$n.txt 2>&1
  $PY -X utf8 flesh_learn.py $n >> $L/$n.txt 2>&1; grep -q "on our own skin" $L/$n.txt || { echo "STOPPED $n at how the flesh moves"; continue; }
  b drape.py fall $n >> $L/$n.txt 2>&1; $PY -X utf8 shirt_learn.py $n >> $L/$n.txt 2>&1; $PY -X utf8 between2.py $n 30 >> $L/$n.txt 2>&1; else : > $L/$n.txt; fi
  b story.py build $n >> $L/$n.txt 2>&1; NOW=1 $PY story.py paint $n >> $L/$n.txt 2>&1; $PY story.py pack $n >> $L/$n.txt 2>&1
  grep -E "^REAL|^FALL|^HUNG|^FLESHED|shapes: usually|on our own skin|new places|^FACE|^STREET .*KB|^CHECK|rror|File .*people" $L/$n.txt | cut -c1-330; date +%T
done
