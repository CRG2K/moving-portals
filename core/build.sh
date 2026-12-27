#!/bin/sh
# Compiles the core to WebAssembly (core.wasm) and to plain JavaScript (core.plain.js) for browsers or pages that refuse WebAssembly.
# Needs clang with wasm-ld. The second file also needs wasm2js, from `npm install -g binaryen`, or its path in WASM2JS.
cd "$(dirname "$0")" || exit 1
FLAGS="--target=wasm32 -ffast-math -fno-finite-math-only -nostdlib -Wall -Wl,--no-entry -Wl,--allow-undefined -Wl,-z,stack-size=1048576 -Wl,--strip-all"
SRC="door.c fields.c motion.c"
clang $FLAGS -O3 -msimd128 -mbulk-memory -fno-builtin-memset -o core.wasm $SRC && ls -la core.wasm
JS=${WASM2JS:-$(command -v wasm2js)}
[ -n "$JS" ] || exit 0
T=$(mktemp -d)
clang $FLAGS -Oz -mno-bulk-memory -mno-sign-ext -mno-mutable-globals -o "$T/plain.wasm" $SRC && "$JS" -O2 "$T/plain.wasm" -o "$T/plain.js" && {
  echo '// Written by build.sh from the C sources of this folder.'
  echo 'const plainCore = (() => {'
  sed '/^import/d; /^var retasmFunc/,$d; s/^ *//' "$T/plain.js"
  echo 'return asmFunc;'
  echo '})();'
  echo "if (typeof module != 'undefined') module.exports = plainCore;"
} > core.plain.js && ls -la core.plain.js
rm -r "$T"
