# Korg minilogue xd — Multiplatform Emulation

## Estructura del proyecto

- **`Core/`**: Motor DSP compartido en C++20, independiente de sistema operativo e interfaz, con un único mapeo de parámetros reutilizado por Web y JUCE. Sus algoritmos son aproximaciones propias; los parámetros y comportamientos funcionales se contrastan con el manual del fabricante.
- **`public/worklet/minilogue-xd-processor.js`**: Adaptador `AudioWorklet` fino. El DSP de Web corre en WebAssembly compilado desde `Core/`, el mismo motor C++20 que Standalone y VST3.
- **`src/`**: Interfaz hardware fiel al Korg minilogue xd (panel de aluminio anodizado, moldura trasera de madera, pantalla OLED con osciloscopio en vivo, pantalla Multi Engine de 6 caracteres, controles rotativos táctiles, conmutadores metálicos, joystick de 2 ejes, secuenciador polifónico de 16 pasos con 4 pistas de Motion Sequence, teclado de 37 teclas, gestión de presets con import/export JSON compartido, Web MIDI, microafinación y modo PWA sin conexión). `factoryPresets200.json` es el banco fuente compartido de los 200 programas, con transposición, afinación fina y LFO centrados en cero.
- **`Desktop/`**: Wrapper JUCE 8 para Standalone y plugin VST3 (`Desktop/VST3/PluginProcessor.cpp`); el plugin expone y carga los mismos 200 programas.
- **`Web/WASM/`**: Bindings de Emscripten y script de compilación para el motor C++20 a WebAssembly.
- **`Tests/DSP/run_dsp_tests.cpp`**: Suite de pruebas unitarias C++20 para afinación, polifonía de 4 voces, SYNC/RING/CROSS MOD, Multi Engine, estabilidad del filtro/Drive y cola de efectos estéreo.
- **`.github/workflows/build-multiplatform.yml`**: Workflow CI para ejecutar pruebas DSP y compilar Web, Windows (Standalone + VST3) y macOS (Standalone + VST3).

## Referencias técnicas

- `KORG-MINILOGUE-OWNERS-Manual.pdf` es el manual del minilogue xd/XD Module y se utiliza para validar controles, rangos, modos de voz, secuenciador y MIDI.
- `KORG-MINILOGUE-Service-Manual.pdf` corresponde al **minilogue original** (documento de servicio fechado en 2016), no al minilogue xd. Sus esquemas y datos de servicio no se deben tratar como especificaciones confirmadas del XD.
- No se dispone de mediciones de audio del XD ni de los algoritmos propietarios. La emulación no afirma una coincidencia sonora exacta; requiere calibración A/B con el hardware.
- `Tests/Calibration/replicant-xd.json` conserva los valores oficiales recuperados del `Prog_000.prog_bin` público de `Replicant xd`. Su MD5 coincide con `e177c95c9527d10feb44f80ace33c72d`.

## Estado de compilación en este entorno

- **Probado y ejecutado aquí**: Aplicación Web PWA (`AudioWorklet` + WebAssembly + React + Vite) y suite nativa C++20 (`g++ -std=c++20`).
- **Configurado vía CI**: binarios JUCE Standalone/VST3 (Windows/macOS), WebAssembly con `emcc`, y apps nativas Android/iOS.
