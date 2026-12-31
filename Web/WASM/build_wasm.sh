#!/usr/bin/env bash
set -euo pipefail

# Builds the shared C++20 minilogue xd DSP core to WebAssembly via Emscripten.
# Requires emsdk (emcc) installed in PATH or CI environment.
OUT_DIR="public/wasm"
mkdir -p "$OUT_DIR"

emcc -std=c++20 -O3 \
  -I Core \
  --bind \
  -s MODULARIZE=1 \
  -s EXPORT_NAME="createMinilogueXDWasm" \
  -s ALLOW_MEMORY_GROWTH=1 \
  -s ENVIRONMENT="web,worker" \
  Web/WASM/bindings.cpp \
  -o "$OUT_DIR/minilogue_xd_dsp.js"

echo "Built $OUT_DIR/minilogue_xd_dsp.js and .wasm"
