#!/usr/bin/env bash
set -euo pipefail

# Builds the shared C++20 minilogue xd DSP core to WebAssembly via Emscripten.
# Requires emsdk (emcc) installed in PATH or CI environment.
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"
OUT_DIR="public/wasm"
mkdir -p "$OUT_DIR"

emcc -std=c++20 -O3 \
  -I "$ROOT_DIR/Core" \
  -s MODULARIZE=1 \
  -s EXPORT_ES6=1 \
  -s EXPORT_NAME="createMinilogueXDWasm" \
  -s ENVIRONMENT="web,worker" \
  -s ALLOW_MEMORY_GROWTH=1 \
  -s INITIAL_MEMORY=33554432 \
  -s NO_EXIT_RUNTIME=1 \
  -s FILESYSTEM=0 \
  -s EXPORTED_FUNCTIONS='["_malloc","_free","_minilogue_xd_create","_minilogue_xd_destroy","_minilogue_xd_set_param","_minilogue_xd_note_on","_minilogue_xd_note_off","_minilogue_xd_all_notes_off","_minilogue_xd_all_sound_off","_minilogue_xd_process","_minilogue_xd_left_buffer","_minilogue_xd_right_buffer","_minilogue_xd_active_voice_mask"]' \
  -s EXPORTED_RUNTIME_METHODS='["stringToUTF8"]' \
  Web/WASM/bindings.cpp \
  -o "$OUT_DIR/minilogue_xd_dsp.js"

echo "Built $OUT_DIR/minilogue_xd_dsp.js and .wasm"
