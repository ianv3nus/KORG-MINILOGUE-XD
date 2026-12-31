import createMinilogueXDWasm from '/wasm/minilogue_xd_dsp.js';

const MAX_FRAMES = 512;

class MinilogueXDProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.wasmBinary = options.processorOptions.wasmBinary;
    this.module = null;
    this.engine = 0;
    this.stringBuffer = 0;
    this.lastMask = -1;
    this.pendingMessages = [];
    this.port.onmessage = (event) => {
      if (this.module === null) {
        this.pendingMessages.push(event.data);
        return;
      }
      this.handleMessage(event.data);
    };
    this.initialize();
  }

  async initialize() {
    try {
      const module = await createMinilogueXDWasm({
        wasmBinary: this.wasmBinary,
        locateFile: (file) => `/wasm/${file}`,
      });
      this.wasmBinary = null;
      const engine = module._minilogue_xd_create(sampleRate);
      if (!engine) throw new Error('No se pudo crear el motor DSP WASM');
      this.module = module;
      this.engine = engine;
      this.stringBuffer = module._malloc(64);
      this.port.postMessage({ type: 'ready' });
      for (const message of this.pendingMessages) this.handleMessage(message);
      this.pendingMessages = [];
    } catch (error) {
      this.port.postMessage({
        type: 'error',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  setParam(key, value) {
    const { module } = this;
    module.stringToUTF8(key, this.stringBuffer, 64);
    if (!module._minilogue_xd_set_param(this.engine, this.stringBuffer, value)) {
      this.port.postMessage({ type: 'error', message: `Parámetro DSP no soportado: ${key}` });
    }
  }

  handleMessage(message) {
    if (!message) return;
    const { module, engine } = this;
    switch (message.type) {
      case 'param':
        this.setParam(message.key, message.value);
        break;
      case 'params':
        for (const [key, value] of Object.entries(message.values)) this.setParam(key, value);
        break;
      case 'noteOn':
        module._minilogue_xd_note_on(engine, message.note, message.velocity ?? 0.85);
        break;
      case 'noteOff':
        module._minilogue_xd_note_off(engine, message.note);
        break;
      case 'allNotesOff':
        module._minilogue_xd_all_notes_off(engine);
        break;
      case 'panic':
        module._minilogue_xd_all_sound_off(engine);
        break;
      default:
        this.port.postMessage({ type: 'error', message: `Mensaje de audio no soportado: ${message.type}` });
    }
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output || output.length === 0) return true;
    const left = output[0];
    const right = output[1] || output[0];
    const frames = left.length;
    if (this.module === null || this.engine === 0) {
      left.fill(0);
      if (right !== left) right.fill(0);
      return true;
    }

    const { module, engine } = this;
    const leftIndex = module._minilogue_xd_left_buffer(engine) >>> 2;
    const rightIndex = module._minilogue_xd_right_buffer(engine) >>> 2;
    const heap = module.HEAPF32;

    for (let offset = 0; offset < frames; offset += MAX_FRAMES) {
      const count = Math.min(MAX_FRAMES, frames - offset);
      module._minilogue_xd_process(engine, count);
      for (let i = 0; i < count; i++) {
        left[offset + i] = heap[leftIndex + i];
        right[offset + i] = heap[rightIndex + i];
      }
    }

    const mask = module._minilogue_xd_active_voice_mask(engine);
    if (mask !== this.lastMask) {
      this.lastMask = mask;
      this.port.postMessage(mask);
    }
    return true;
  }
}

registerProcessor('minilogue-xd-processor', MinilogueXDProcessor);
