# Korg minilogue xd — Multiplatform Emulation

## Estructura del proyecto

- **`Core/`**: Motor DSP compartido en C++20 independiente de sistema operativo e interfaz (`ParamDef.hpp`, `VCO.hpp` PolyBLEP con Wave Shaping y Hard Sync, `MultiEngine.hpp` con 4 tipos de ruido, 16 modelos VPM y 16 slots User, `VCF.hpp` Cytomic TPT/ZDF SVF con Drive 0/50/100% y Key Track 0/50/100%, `Envelopes.hpp`, `LFO.hpp`, `EffectsEngine.hpp` estéreo de 32 bits en punto flotante, `VoiceManager.hpp`, `MidiEngine.hpp` y `MinilogueXDEngine.hpp`).
- **`public/worklet/minilogue-xd-processor.js`**: Procesador `AudioWorklet` en hilo dedicado para la app Web, réplica exacta 1:1 del motor C++20.
- **`src/`**: Interfaz hardware fiel al Korg minilogue xd (panel de aluminio anodizado, moldura trasera de madera, pantalla OLED con osciloscopio en vivo, pantalla Multi Engine de 6 caracteres, controles rotativos táctiles, conmutadores metálicos, joystick de 2 ejes, secuenciador polifónico de 16 pasos con 4 pistas de Motion Sequence, teclado de 37 teclas, gestión de presets con import/export JSON compartido, Web MIDI, microafinación y modo PWA sin conexión).
- **`Desktop/`**: Wrapper JUCE 8 para Standalone y plugin VST3 (`Desktop/VST3/PluginProcessor.cpp`).
- **`Web/WASM/`**: Bindings de Emscripten y script de compilación para el motor C++20 a WebAssembly.
- **`Tests/DSP/run_dsp_tests.cpp`**: Suite de pruebas unitarias C++20 para afinación, polifonía de 4 voces, SYNC/RING/CROSS MOD, Multi Engine, estabilidad del filtro/Drive y cola de efectos estéreo.
- **`.github/workflows/build-multiplatform.yml`**: Workflow CI para ejecutar pruebas DSP y compilar Web, Windows (Standalone + VST3) y macOS (Standalone + VST3).

## Estado de compilación en este entorno

- **Probado y ejecutado aquí**: Aplicación Web PWA (`AudioWorklet` + React + Vite) y suite nativa C++20 (`g++ -std=c++20`).
- **Configurado vía CI (sin toolchain instalado en este contenedor)**: binarios JUCE Standalone/VST3 (Windows/macOS), WebAssembly con `emcc`, y apps nativas Android/iOS.
