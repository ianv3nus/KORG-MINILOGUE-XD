# MILOGUE XD — Multiplatform Synthesizer

## Estructura del proyecto

- **`Core/`**: Motor DSP compartido en C++20, independiente de sistema operativo e interfaz. Sus algoritmos son aproximaciones propias; los parámetros y comportamientos funcionales se contrastan con el manual del fabricante.
- **`public/worklet/minilogue-xd-processor.js`**: Adaptador `AudioWorklet`; ejecuta el motor C++ compilado a WebAssembly, no una segunda implementación DSP en JavaScript.
- **`src/`**: Interfaz del instrumento con panel de controles, pantalla de programa, teclado, secuenciador, Web MIDI, presets y versión PWA adaptable.
- **`Desktop/`**: Wrapper JUCE 8 para Standalone y plugin VST3 (`Desktop/VST3/PluginProcessor.cpp`).
- **`Web/WASM/`**: Binding de bajo nivel y script Emscripten para compilar el motor C++20 a WebAssembly. Web requiere Emscripten (`emcc`); los comandos `npm run dev` y `npm run build` compilan WASM antes de iniciar Vite.
- **`Tests/DSP/run_dsp_tests.cpp`**: Suite C++20 para afinación, polifonía, SYNC/RING/CROSS MOD, Multi Engine, filtro, efectos y transiciones sin clic.
- **`.github/workflows/build-multiplatform.yml`**: Workflow CI para pruebas DSP y compilaciones Web, Windows Standalone/VST3 y macOS Standalone/VST3.

## Referencias técnicas

- `KORG-MINILOGUE-OWNERS-Manual.pdf` es el manual del minilogue xd/XD Module y se utiliza para validar controles, rangos, modos de voz, secuenciador y MIDI.
- `KORG-MINILOGUE-Service-Manual.pdf` corresponde al **minilogue original** (documento de servicio fechado en 2016), no al minilogue xd. Sus esquemas y datos de servicio no se deben tratar como especificaciones confirmadas del XD.
- No se dispone de mediciones de audio del XD ni de los algoritmos propietarios. La emulación no afirma una coincidencia sonora exacta; requiere calibración A/B con el hardware.
- `Tests/Calibration/replicant-xd.json` conserva los valores de referencia recuperados del programa público `Replicant xd`.

## Estado de plataformas

- **Motor compartido**: Web (WebAssembly), Standalone y VST3 (JUCE) procesan el audio con `Core/`. Diferencias en tamaño de bloque y punto flotante pueden producir pequeñas variaciones; no se ha hecho una validación de null-test entre plataformas.
- **Estado de plataformas**: los wrappers Standalone/VST3 están en el proyecto; no hay aplicaciones Android/iOS implementadas todavía. Compartir `Core/` permite integrarlas, pero no equivale a tenerlas compiladas o validadas.
- **Validación sonora**: compartir código asegura el mismo algoritmo DSP, no una emulación exacta del hardware. Hace falta calibración A/B con el XD real.
