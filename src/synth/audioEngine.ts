import { MIDI_CC_TO_PARAM } from './params';
import type { ParamKey, SynthParams } from './types';

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
}

type PendingAudioEvent =
  | { type: 'noteOn'; note: number; velocity: number }
  | { type: 'noteOff'; note: number }
  | { type: 'allNotesOff' }
  | { type: 'panic' };

export class MinilogueAudioEngine {
  private ctx: AudioContext | null = null;
  private worklet: AudioWorkletNode | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private isInitializing = false;
  private pendingParams: Partial<SynthParams> | null = null;
  private pendingAudioEvents: PendingAudioEvent[] = [];
  private midiAccess: MIDIAccess | null = null;
  private selectedMidiId: string = 'all';

  public onVoicesChange?: (mask: boolean[], peak: number) => void;
  public onMidiNote?: (note: number, velocity: number, isOn: boolean) => void;
  public onMidiParam?: (key: ParamKey, value: number) => void;
  public onMidiDevices?: (devices: MidiDeviceInfo[]) => void;

  public async ensureStarted(initialParams?: SynthParams): Promise<boolean> {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      if (initialParams) {
        this.pushAllParams(initialParams);
      }
      this.flushPendingAudioEvents();
      return true;
    }
    if (this.isInitializing) return false;
    this.isInitializing = true;
    let readyTimeout: number | null = null;

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.ctx = ctx;

      const wasmResponse = await fetch(new URL('/wasm/minilogue_xd_dsp.wasm', window.location.href));
      if (!wasmResponse.ok) {
        throw new Error(`No se pudo cargar el DSP WASM (${wasmResponse.status})`);
      }
      const wasmBinary = await wasmResponse.arrayBuffer();
      await ctx.audioWorklet.addModule('/worklet/minilogue-xd-processor.js');
      const node = new AudioWorkletNode(ctx, 'minilogue-xd-processor', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        processorOptions: { wasmBinary },
      });
      let resolveReady: () => void = () => {};
      let rejectReady: (error: Error) => void = () => {};
      const workletReady = new Promise<void>((resolve, reject) => {
        resolveReady = resolve;
        rejectReady = reject;
      });
      readyTimeout = window.setTimeout(
        () => rejectReady(new Error('Tiempo de espera agotado al cargar el DSP WASM')),
        15000
      );

      const masterGain = ctx.createGain();
      masterGain.gain.value = 1.0;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.2;

      node.connect(masterGain);
      masterGain.connect(analyser);
      analyser.connect(ctx.destination);

      node.port.onmessage = (e) => {
        if (e.data?.type === 'ready') {
          resolveReady();
          return;
        }
        if (e.data?.type === 'error') {
          rejectReady(new Error(e.data.message));
          return;
        }
        if (typeof e.data === 'number') {
          const m = e.data;
          this.onVoicesChange?.([(m & 1) !== 0, (m & 2) !== 0, (m & 4) !== 0, (m & 8) !== 0], 0);
        }
      };
      node.onprocessorerror = () => rejectReady(new Error('El procesador de audio WASM dejó de funcionar'));

      this.worklet = node;
      this.masterGain = masterGain;
      this.analyser = analyser;
      await workletReady;
      window.clearTimeout(readyTimeout);
      readyTimeout = null;

      const params = initialParams
        ? { ...initialParams, ...this.pendingParams }
        : this.pendingParams;
      if (params) {
        this.worklet.port.postMessage({ type: 'params', values: params });
        this.pendingParams = null;
      }
      this.flushPendingAudioEvents();

      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      this.isInitializing = false;
      return true;
    } catch (err) {
      console.error('AudioWorklet init error:', err);
      if (readyTimeout !== null) window.clearTimeout(readyTimeout);
      this.worklet?.disconnect();
      this.masterGain?.disconnect();
      this.analyser?.disconnect();
      this.ctx?.close().catch(() => {});
      this.ctx = null;
      this.worklet = null;
      this.masterGain = null;
      this.analyser = null;
      this.pendingAudioEvents = [];
      this.isInitializing = false;
      return false;
    }
  }

  public getSampleRate(): number {
    return this.ctx?.sampleRate ?? 48000;
  }

  public isRunning(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  public getWaveform(target: Float32Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getFloatTimeDomainData(target);
    return true;
  }

  public pushParam<K extends ParamKey>(key: K, value: SynthParams[K]): void {
    if (this.worklet) {
      this.worklet.port.postMessage({ type: 'param', key, value });
    } else {
      this.pendingParams = { ...(this.pendingParams ?? {}), [key]: value };
    }
  }

  public pushAllParams(params: SynthParams): void {
    if (this.worklet) {
      this.worklet.port.postMessage({ type: 'params', values: params });
    } else {
      this.pendingParams = { ...params };
    }
  }

  public noteOn(note: number, velocity = 0.85, currentParams?: SynthParams): void {
    if (this.worklet && this.ctx && this.ctx.state === 'running') {
      this.worklet.port.postMessage({ type: 'noteOn', note, velocity });
      return;
    }
    this.enqueueAudioEvent({ type: 'noteOn', note, velocity }, currentParams);
  }

  public noteOff(note: number): void {
    if (this.worklet) {
      this.worklet.port.postMessage({ type: 'noteOff', note });
    } else if (this.isInitializing) {
      this.pendingAudioEvents.push({ type: 'noteOff', note });
    }
  }

  public allNotesOff(): void {
    if (this.worklet) {
      this.worklet.port.postMessage({ type: 'allNotesOff' });
    } else if (this.isInitializing) {
      this.pendingAudioEvents.push({ type: 'allNotesOff' });
    }
  }

  public panic(): void {
    if (this.worklet) {
      this.worklet.port.postMessage({ type: 'panic' });
    } else if (this.isInitializing) {
      this.pendingAudioEvents.push({ type: 'panic' });
    }
  }

  private enqueueAudioEvent(event: PendingAudioEvent, currentParams?: SynthParams): void {
    this.pendingAudioEvents.push(event);
    if (this.isInitializing) return;
    this.ensureStarted(currentParams).then((ok) => {
      if (!ok) this.pendingAudioEvents = [];
    }).catch((error: unknown) => {
      console.error('Audio engine start failed while queuing a note:', error);
      this.pendingAudioEvents = [];
    });
  }

  private flushPendingAudioEvents(): void {
    if (!this.worklet || this.pendingAudioEvents.length === 0) return;
    for (const event of this.pendingAudioEvents) {
      this.worklet.port.postMessage(event.type === 'panic' ? { type: 'panic' } : event);
    }
    this.pendingAudioEvents = [];
  }

  public async initWebMidi(): Promise<MidiDeviceInfo[]> {
    if (typeof navigator === 'undefined' || !('requestMIDIAccess' in navigator)) {
      return [];
    }
    try {
      const access = await (navigator as unknown as { requestMIDIAccess: () => Promise<MIDIAccess> }).requestMIDIAccess();
      const bindInputs = () => {
        const list: MidiDeviceInfo[] = [];
        access.inputs.forEach((input) => {
          list.push({
            id: input.id,
            name: input.name || 'MIDI Input',
            manufacturer: input.manufacturer || '',
          });
          input.onmidimessage = (ev: MIDIMessageEvent) => {
            if (this.selectedMidiId !== 'all' && input.id !== this.selectedMidiId) return;
            this.handleMidiMessage(ev.data);
          };
        });
        this.onMidiDevices?.(list);
      };
      bindInputs();
      access.onstatechange = bindInputs;
      return Array.from(access.inputs.values()).map((i) => ({
        id: i.id,
        name: i.name || 'MIDI Input',
        manufacturer: i.manufacturer || '',
      }));
    } catch {
      return [];
    }
  }

  public setSelectedMidiDevice(id: string): void {
    this.selectedMidiId = id;
  }

  private handleMidiMessage(data: Uint8Array | null): void {
    if (!data || data.length === 0) return;
    const status = data[0] & 0xf0;
    if (status === 0x90 && data.length >= 3) {
      const note = data[1];
      const vel = data[2] / 127;
      if (vel > 0) {
        this.noteOn(note, vel);
        this.onMidiNote?.(note, vel, true);
      } else {
        this.noteOff(note);
        this.onMidiNote?.(note, 0, false);
      }
    } else if (status === 0x80 && data.length >= 2) {
      const note = data[1];
      this.noteOff(note);
      this.onMidiNote?.(note, 0, false);
    } else if (status === 0xe0 && data.length >= 3) {
      const raw = (data[2] << 7) | data[1];
      const pb = (raw - 8192) / 8192;
      this.pushParam('pitchBend', pb);
      this.onMidiParam?.('pitchBend', pb);
    } else if (status === 0xd0 && data.length >= 2) {
      const at = data[1] / 127;
      this.pushParam('aftertouch', at);
      this.onMidiParam?.('aftertouch', at);
    } else if (status === 0xb0 && data.length >= 3) {
      const cc = data[1];
      const val = data[2] / 127;
      if (cc === 120) {
        this.panic();
        return;
      }
      if (cc >= 123 && cc <= 127) {
        this.allNotesOff();
        return;
      }
      if (cc === 121) {
        this.pushParam('pitchBend', 0);
        this.pushParam('aftertouch', 0);
        this.pushParam('joystickY', 0);
        this.onMidiParam?.('pitchBend', 0);
        this.onMidiParam?.('aftertouch', 0);
        this.onMidiParam?.('joystickY', 0);
        return;
      }
      const mapping = MIDI_CC_TO_PARAM[cc];
      if (mapping) {
        const scaled = mapping.scale(val);
        this.pushParam(mapping.key, scaled);
        this.onMidiParam?.(mapping.key, scaled);
      }
    }
  }

  public dispose(): void {
    this.panic();
    this.worklet?.disconnect();
    this.masterGain?.disconnect();
    this.analyser?.disconnect();
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.worklet = null;
    this.analyser = null;
    this.pendingAudioEvents = [];
  }
}

export const synthEngine = new MinilogueAudioEngine();
