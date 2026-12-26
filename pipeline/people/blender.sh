#!/bin/sh
# run one of our scripts inside Blender, with our own add-on folder: people/blender.sh try1.py [args]
here="$(cd "$(dirname "$0")" && pwd)"; export BLENDER_USER_RESOURCES="$(cygpath -w "$here/../work/people/blender")"
s="$1"; shift; exec "/c/Program Files/Blender Foundation/Blender 5.0/blender.exe" -b --python-exit-code 3 --python "$(cygpath -w "$here/$s")" -- "$@" "$(cygpath -m "$here/../work/people/out")"
