#!/bin/sh
# pusht.wasm = pusht.c + Munk2D (the physics engine shipped inside pymunk 7.1.0), compiled with Zig 0.17.1.
# Usage: sh build.sh path/to/Munk2D
S="$1"; X=""; for f in init set_state act render pixels big obs; do X="$X -Wl,--export=$f"; done
zig cc -target wasm32-wasi -mexec-model=reactor -O2 -DNDEBUG -DCP_USE_DOUBLES=1 -fvisibility=hidden -fmacro-prefix-map="$S"=Munk2D -I"$S/include" pusht.c $(ls "$S"/src/*.c | grep -v Hasty) -o pusht.wasm $X -Wl,--strip-all -lm
