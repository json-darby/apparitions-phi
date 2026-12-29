#!/bin/sh
# run one of our scripts inside Blender, with our own add-on folder: people/blender.sh try1.py [args]
here="$(cd "$(dirname "$0")" && pwd)"; export BLENDER_USER_RESOURCES="$(cygpath -w "$here/../work/people/blender")"
# never at the same time as a test browser: WAIT_FOR names the folder that is there while one runs
if [ -n "$WAIT_FOR" ]; then while ! mkdir "$WAIT_FOR" 2>/dev/null; do sleep 2; done; echo blender > "$WAIT_FOR/who"; trap 'rm -rf "$WAIT_FOR"' EXIT INT TERM; fi
s="$1"; shift; "/c/Program Files/Blender Foundation/Blender 5.0/blender.exe" -b --python-exit-code 3 --python "$(cygpath -w "$here/$s")" -- "$@" "$(cygpath -m "$here/../work/people/out")"
