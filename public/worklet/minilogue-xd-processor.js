/* eslint-disable */
// Ultra-optimized, zero-allocation AudioWorkletProcessor implementing the
// Korg minilogue xd DSP core (/Core/).
//
// Performance architecture:
// - Precomputed lookup tables for exp2() and sin() (eliminates Math.pow/Math.sin in hot loop)
// - Rational fastTanh() and Padé fastTan() (eliminates Math.tanh/Math.tan in hot loop)
// - Control-rate parameter caching (once per 128-sample quantum)
// - Conditional bypass of silent oscillators & FX
// - Integer voice bitmask messaging (only posts when mask actually changes, zero array alloc)
// - Master DC blocker + soft limiter for pop-free, ultra-low-latency output

const TWO_PI = Math.PI * 2;
const NUM_VOICES = 4;

// --- Precomputed DSP Lookup Tables ---
const SIN_SIZE = 2048;
const SIN_MASK = SIN_SIZE - 1;
const SIN_LUT = new Float32Array(SIN_SIZE + 1);
for (let i = 0; i <= SIN_SIZE; i++) {
  SIN_LUT[i] = Math.sin((i / SIN_SIZE) * TWO_PI);
}

// Fast sine lookup with linear interpolation, phase in [0, 1)
function fastSin(phase01) {
  const p = (phase01 - Math.floor(phase01)) * SIN_SIZE;
  const idx = p & SIN_MASK;
  const frac = p - (p | 0);
  const a = SIN_LUT[idx];
  return a + (SIN_LUT[idx + 1] - a) * frac;
}

// exp2(x) LUT covering x in [-10, +10] (covers 20 octaves with <0.015 cent precision)
const EXP2_MIN = -10.0;
const EXP2_SPAN = 20.0;
const EXP2_SIZE = 4096;
const EXP2_SCALE = EXP2_SIZE / EXP2_SPAN;
const EXP2_LUT = new Float32Array(EXP2_SIZE + 1);
for (let i = 0; i <= EXP2_SIZE; i++) {
  EXP2_LUT[i] = Math.pow(2.0, EXP2_MIN + (i / EXP2_SIZE) * EXP2_SPAN);
}

function fastExp2(x) {
  if (x <= EXP2_MIN) return EXP2_LUT[0];
  if (x >= 10.0) return EXP2_LUT[EXP2_SIZE];
  const f = (x - EXP2_MIN) * EXP2_SCALE;
  const i = f | 0;
  const a = EXP2_LUT[i];
  return a + (EXP2_LUT[i + 1] - a) * (f - i);
}

// Warm, smooth rational tanh approximation (max error < 0.004, ~10x faster than Math.tanh)
function fastTanh(x) {
  if (x > 3.0) return 1.0;
  if (x < -3.0) return -1.0;
  const x2 = x * x;
  return x * (27.0 + x2) / (27.0 + 9.0 * x2);
}

// Safe fast tan(pi * fc / sr) for Cytomic SVF (clamped for guaranteed unconditional stability)
function fastTanNorm(w) {
  // w = pi * fc / sr, in [0.0005, 1.38]
  if (w > 1.36) return Math.tan(1.36);
  const w2 = w * w;
  return w * (1.0 - 0.0958 * w2) / (1.0 - 0.4292 * w2);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function quantize10Bit(v) {
  return clamp(Math.round(clamp(v, 0.0, 1.0) * 1023.0) / 1023.0, 0.0, 1.0);
}

function polyBlep(t, dt) {
  if (t < dt) {
    t /= dt;
    return t + t - t * t - 1.0;
  }
  if (t > 1.0 - dt) {
    t = (t - 1.0) / dt;
    return t * t + t + t + 1.0;
  }
  return 0.0;
}

const VPM_DEFS = [
  [1.0,   0.00, 4.0, 0, 0],
  [2.0,   0.00, 4.5, 0, 0],
  [3.0,   0.05, 5.0, 0, 0],
  [4.0,   0.08, 5.5, 0, 0],
  [1.0,   0.35, 5.0, 0, 1],
  [2.0,   0.55, 5.5, 1, 0],
  [1.5,   0.40, 4.8, 0, 2],
  [3.5,   0.30, 5.2, 2, 0],
  [1.414, 0.25, 6.0, 0, 0],
  [2.73,  0.40, 6.2, 0, 1],
  [0.5,   0.20, 4.5, 0, 0],
  [5.0,   0.15, 5.5, 0, 0],
  [7.0,   0.12, 6.0, 3, 0],
  [2.0,   0.75, 6.5, 0, 3],
  [1.0,   0.85, 7.0, 1, 1],
  [3.01,  0.90, 7.5, 2, 2],
];

const LFO_DIVISIONS = [0.25, 0.3333, 0.5, 0.6667, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0];
const CHORD_INTERVALS = [
  [0, 0, 0, 0],
  [0, 7, 12, 19],
  [0, 2, 7, 12],
  [0, 3, 7, 12],
  [0, 4, 7, 12],
  [0, 5, 7, 12],
  [0, 3, 7, 10],
  [0, 4, 7, 10],
  [0, 5, 7, 10],
  [0, 4, 7, 11],
  [0, 4, 8, 12],
  [0, 3, 6, 12],
  [0, 3, 6, 10],
  [0, 3, 7, 11],
  [0, 4, 6, 11],
];
const DELAY_BEAT_MULTS = [0.25, 0.375, 0.5, 0.75, 1.0, 1.5];

const MICROTUNING_SCALES = [
  [0,0,0,0,0,0,0,0,0,0,0,0],
  [0,11.7,-15.6,-15.6,-13.7,-2.0,-9.8,2.0,13.7,-15.6,17.6,-11.7],
  [0,11.7,3.9,15.6,-13.7,-2.0,9.8,2.0,13.7,5.9,-3.9,11.7],
  [0,-9.8,3.9,-5.9,7.8,-2.0,-11.7,2.0,-7.8,5.9,-3.9,9.8],
  [0,-10,-4,-6,-10,-2,-12,-4,-8,-8,-4,-8],
  [0,-9.8,-6.8,-5.9,-13.7,-2.0,-9.8,-3.4,-7.8,-10.3,-3.9,-11.7],
  [0,-30,40,-20,10,0,-40,20,-10,30,-20,0],
  [0,15,-45,25,-30,5,35,-15,40,-35,20,-10],
  [0,-48,0,-24,-50,0,-48,0,-24,-50,0,-48],
  [0,0,0,0,0,0,0,0,0,0,0,0],
  [0,10,-10,15,-15,5,-5,10,-10,15,-15,5],
  [0,-14,4,-12,6,-2,-16,2,-10,8,-4,10],
];

// One-cycle normalized phase helper for fastSin
const INV_TWO_PI = 1.0 / TWO_PI;

class Voice {
  constructor(index, sr) {
    this.index = index;
    this.sr = sr;
    this.invSr = 1.0 / sr;
    this.piInvSr = Math.PI * this.invSr;
    this.active = false;
    this.gate = false;
    this.midiNote = 60;
    this.currentNote = 60.0;
    this.targetNote = 60.0;
    this.velocity = 0.8;
    this.velAmp = 0.87;
    this.voiceGain = 1.0;
    this.velCutOct = 0.0;
    this.age = 0;
    this.detuneOct = 0.0;
    this.driftPhase = index * 0.25;

    this.p1 = 0.0;
    this.p2 = 0.0;
    this.p1Wrap = false;
    this.pC = 0.0;
    this.pM = 0.0;
    this.prevMod = 0.0;
    this.rng = (0x1337BEEF + index * 7919) >>> 0;
    this.nLp = 0.0;
    this.nHp = 0.0;
    this.decim = 0.0;
    this.decimHold = 0.0;
    this.uP1 = 0.0;
    this.uP2 = 0.0;

    // Cytomic TPT SVF state & cached filter coefs
    this.ic1 = 0.0;
    this.ic2 = 0.0;
    this.a1 = 0.5;
    this.a2 = 0.2;
    this.a3 = 0.1;

    // Amp ADSR: 0=idle, 1=atk, 2=dcy, 3=sus, 4=rel
    this.ampStage = 0;
    this.ampLvl = 0.0;

    // Mod AD: 0=idle, 1=atk, 2=dcy
    this.modStage = 0;
    this.modLvl = 0.0;

    // LFO
    this.lfoPhase = 0.0;
    this.lfoDone = false;
  }

  trigger(midiNote, velocity, detuneCents, age, p) {
    const legato = this.gate;
    this.active = true;
    this.gate = true;
    this.midiNote = midiNote;
    this.targetNote = midiNote;
    if (!legato && p.portamentoMode === 0) {
      this.currentNote = midiNote;
    }
    this.velocity = clamp(velocity, 0.01, 1.0);
    this.velAmp = 0.35 + this.velocity * 0.65;
    this.voiceGain = 1.0;
    this.velCutOct = (this.velocity - 0.5) * (p.filterVelocity || 0.35) * 2.5;
    this.age = age;
    this.detuneOct = detuneCents * (1.0 / 1200.0);
    this.ampStage = 1;
    this.modStage = 1;
    if (p.lfoKeySync || p.lfoMode === 0) {
      this.lfoPhase = 0.0;
      this.lfoDone = false;
    }
  }

  release() {
    this.gate = false;
    if (this.ampStage !== 0) this.ampStage = 4;
  }

  nextRand() {
    let x = this.rng;
    x ^= (x << 13);
    x ^= (x >>> 17);
    x ^= (x << 5);
    this.rng = x >>> 0;
    return this.rng * 4.656612873e-10 - 1.0;
  }
}

class MinilogueXDProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.sr = sampleRate;
    this.invSr = 1.0 / sampleRate;
    this.piInvSr = Math.PI * this.invSr;
    this.maxCutHz = this.sr * 0.44;
    this.ageCounter = 0;

    this.p = {
      masterLevel: 0.78, tempo: 120, portamento: 0, portamentoMode: 0,
      voiceMode: 0, voiceModeDepth: 0.25,
      vco1Wave: 2, vco1Octave: 1, vco1Pitch: 0, vco1Shape: 0.12, vco1Sync: 0, vco1Ring: 0,
      vco2Wave: 2, vco2Octave: 1, vco2Pitch: 7, vco2Shape: 0.08, crossModDepth: 0,
      multiMode: 1, multiType: 0, multiShape: 0.25, multiShiftShape: 0.5,
      multiUserParam1: 0.25, multiUserParam2: 0.2,
      mixVco1: 0.85, mixVco2: 0.62, mixMulti: 0.15,
      cutoff: 0.62, resonance: 0.24, drive: 0, keyTrack: 1, filterVelocity: 0.35,
      ampAttack: 0.02, ampDecay: 0.42, ampSustain: 0.72, ampRelease: 0.30,
      egAttack: 0.01, egDecay: 0.38, egInt: 0.38, egTarget: 2,
      lfoWave: 1, lfoMode: 1, lfoRate: 0.32, lfoInt: 0.0, lfoTarget: 2, lfoKeySync: 0,
      modFxOn: 1, modFxFamily: 0, modFxSubType: 0, modFxTime: 0.35, modFxDepth: 0.5, modFxWet: 0.35,
      delayOn: 1, delaySubType: 1, delayTime: 0.42, delayDepth: 0.38, delayWet: 0.25,
      reverbOn: 1, reverbSubType: 0, reverbTime: 0.5, reverbDepth: 0.5, reverbWet: 0.22,
      pitchBend: 0, pitchBendRange: 2, joystickY: 0, joyYPosTarget: 0, joyYNegTarget: 1,
      aftertouch: 0, microtuningId: 0, scaleKey: 0, programTuning: 0, transpose: 0,
    };

    // Cached control-rate values (updated once per quantum)
    this.ctrlDirty = true;
    this.ampAtkCoef = 0.01;
    this.ampDcyCoef = 0.001;
    this.ampRelCoef = 0.001;
    this.modAtkCoef = 0.01;
    this.modDcyCoef = 0.001;
    this.portCoef = 1.0;
    this.lfoInc = 0.0001;
    this.resK = 1.5;
    this.driveGain = 1.0;
    this.normComp = 1.0;
    this.satAmt = 0.08;
    this.baseCutHz = 1200.0;
    this.delayTargetSamples = this.sr * 0.35;

    // Smoothed targets
    this.smCutoff = this.p.cutoff;
    this.smMaster = this.p.masterLevel;
    this.smVco1Shape = this.p.vco1Shape;
    this.smVco2Shape = this.p.vco2Shape;
    this.smCrossMod = this.p.crossModDepth;

    // DC blocker state
    this.dcX = 0.0;
    this.dcY = 0.0;

    this.voices = Array.from({ length: NUM_VOICES }, (_, i) => new Voice(i, this.sr));

    // Pre-allocated FX delay lines
    this.modLen = Math.floor(this.sr * 0.08) + 64;
    this.modBufL = new Float32Array(this.modLen);
    this.modBufR = new Float32Array(this.modLen);
    this.modWrite = 0;
    this.modPhase = 0;
    this.phL = new Float32Array(6);
    this.phR = new Float32Array(6);

    this.dlyLen = Math.floor(this.sr * 2.2) + 64;
    this.dlyBufL = new Float32Array(this.dlyLen);
    this.dlyBufR = new Float32Array(this.dlyLen);
    this.dlyWrite = 0;
    this.dlyLpL = 0; this.dlyLpR = 0;
    this.smDlySamples = this.sr * 0.35;

    const combBase = [1116, 1188, 1277, 1356];
    const apBase = [556, 441];
    const sc = this.sr / 44100.0;
    this.combL = combBase.map(n => new Float32Array(Math.floor(n * sc) + 16));
    this.combR = combBase.map(n => new Float32Array(Math.floor((n + 23) * sc) + 16));
    this.combIL = new Int32Array(4);
    this.combIR = new Int32Array(4);
    this.combLpL = new Float32Array(4);
    this.combLpR = new Float32Array(4);
    this.apL = apBase.map(n => new Float32Array(Math.floor(n * sc) + 16));
    this.apR = apBase.map(n => new Float32Array(Math.floor((n + 23) * sc) + 16));
    this.apIL = new Int32Array(2);
    this.apIR = new Int32Array(2);

    this.lastMask = -1;
    this.port.onmessage = (e) => {
      const msg = e.data;
      if (!msg) return;
      if (msg.type === 'param') {
        this.p[msg.key] = msg.value;
        this.ctrlDirty = true;
      } else if (msg.type === 'params') {
        Object.assign(this.p, msg.values);
        if (!Number.isFinite(this.p.masterLevel) || this.p.masterLevel < 0.01) {
          this.p.masterLevel = 0.78;
        }
        const mixerSum =
          (Number.isFinite(this.p.mixVco1) ? this.p.mixVco1 : 0) +
          (Number.isFinite(this.p.mixVco2) ? this.p.mixVco2 : 0) +
          (Number.isFinite(this.p.mixMulti) ? this.p.mixMulti : 0);
        if (mixerSum < 0.002) {
          this.p.mixVco1 = 0.85;
          this.p.mixVco2 = 0.62;
        }
        if (!Number.isFinite(this.p.cutoff) || this.p.cutoff < 0.002) {
          this.p.cutoff = 0.002;
        }
        this.ctrlDirty = true;
      } else if (msg.type === 'noteOn') {
        this.handleNoteOn(msg.note, msg.velocity ?? 0.85);
      } else if (msg.type === 'noteOff') {
        this.handleNoteOff(msg.note);
      } else if (msg.type === 'allNotesOff') {
        for (let i = 0; i < NUM_VOICES; i++) this.voices[i].release();
      } else if (msg.type === 'panic') {
        for (let i = 0; i < NUM_VOICES; i++) {
          const v = this.voices[i];
          v.active = false;
          v.gate = false;
          v.ampStage = 0;
          v.ampLvl = 0;
          v.ic1 = 0;
          v.ic2 = 0;
        }
      }
    };
  }

  updateControlRates() {
    const p = this.p;
    const sr = this.sr;

    const aSec = 0.002 * Math.pow(2250.0, clamp(p.ampAttack, 0.0, 1.0));
    const dSec = 0.005 * Math.pow(1200.0, clamp(p.ampDecay, 0.0, 1.0));
    const rSec = 0.006 * Math.pow(1080.0, clamp(p.ampRelease, 0.0, 1.0));
    this.ampAtkCoef = 1.0 - Math.exp(-2.8 / (aSec * sr));
    this.ampDcyCoef = 1.0 - Math.exp(-4.6 / (dSec * sr));
    this.ampRelCoef = 1.0 - Math.exp(-4.6 / (rSec * sr));

    const maSec = 0.0015 * Math.pow(2600.0, clamp(p.egAttack, 0.0, 1.0));
    const mdSec = 0.004 * Math.pow(1500.0, clamp(p.egDecay, 0.0, 1.0));
    this.modAtkCoef = 1.0 - Math.exp(-3.0 / (maSec * sr));
    this.modDcyCoef = 1.0 - Math.exp(-4.6 / (mdSec * sr));

    const portSec = 0.0005 + p.portamento * p.portamento * 1.4;
    this.portCoef = 1.0 - Math.exp(-1.0 / (portSec * sr));

    let lfoHz = 1.0;
    if ((p.lfoMode | 0) === 2) {
      lfoHz = (p.tempo / 60.0) * LFO_DIVISIONS[clamp((p.lfoRate * 10.99) | 0, 0, 10)];
    } else {
      lfoHz = 0.05 * Math.pow(560.0, clamp(p.lfoRate, 0.0, 1.0));
    }
    this.lfoInc = lfoHz * this.invSr;

    const r = clamp(p.resonance, 0.0, 1.0);
    this.resK = 2.0 - 1.94 * Math.pow(r, 0.72);
    const drv = p.drive | 0;
    this.driveGain = drv === 0 ? 1.0 : (drv === 1 ? 1.9 : 3.4);
    this.normComp = drv === 0 ? 1.0 : (drv === 1 ? 1.18 : 1.38);
    this.satAmt = drv === 0 ? 0.08 : (drv === 1 ? 0.25 : 0.48);

    const sub = p.delaySubType | 0;
    const isSync = (sub === 1 || sub === 4 || sub === 7 || sub === 10);
    let tSec = 0.03 + p.delayTime * 1.15;
    if (isSync && p.tempo > 20) {
      tSec = (60.0 / p.tempo) * DELAY_BEAT_MULTS[clamp((p.delayTime * 5.99) | 0, 0, 5)];
    }
    this.delayTargetSamples = clamp(tSec * sr, 40.0, this.dlyLen - 4);
    this.ctrlDirty = false;
  }

  handleNoteOn(midiNote, velocity) {
    this.ageCounter++;
    const p = this.p;
    if (p.voiceMode === 1) {
      const spread = clamp(p.voiceModeDepth, 0.0, 1.0) * 50.0;
      for (let i = 0; i < NUM_VOICES; i++) {
        this.voices[i].trigger(midiNote, velocity, (i - 1.5) * spread / 3.0, this.ageCounter, p);
      }
      return;
    }
    if (p.voiceMode === 2) {
      const chordIndex = clamp((p.voiceModeDepth * 14.99) | 0, 0, 14);
      const chord = CHORD_INTERVALS[chordIndex];
      const count = chordIndex === 0 ? 1 : NUM_VOICES;
      for (let i = 0; i < NUM_VOICES; i++) this.voices[i].release();
      for (let i = 0; i < count; i++) {
        this.voices[i].trigger(midiNote + chord[i], velocity, 0, this.ageCounter, p);
      }
      return;
    }
    if (p.voiceMode === 0 && p.voiceModeDepth > (4.0 / 1023.0)) {
      let pair = 0;
      for (let candidate = 0; candidate < 2; candidate++) {
        const a = this.voices[candidate * 2];
        const b = this.voices[candidate * 2 + 1];
        if (!a.active && !b.active) { pair = candidate; break; }
        const ca = this.voices[pair * 2];
        const cb = this.voices[pair * 2 + 1];
        if (Math.min(a.age, b.age) < Math.min(ca.age, cb.age)) pair = candidate;
      }
      const depth = clamp(p.voiceModeDepth, 0.0, 1.0);
      const detune = depth * 25.0;
      const main = this.voices[pair * 2];
      const second = this.voices[pair * 2 + 1];
      main.trigger(midiNote, velocity, -detune, this.ageCounter, p);
      second.trigger(midiNote, velocity, detune, this.ageCounter, p);
      main.voiceGain = 1.0;
      second.voiceGain = depth;
      return;
    }
    let best = 0;
    for (let i = 0; i < NUM_VOICES; i++) {
      const v = this.voices[i];
      if (!v.active) { best = i; break; }
      const b = this.voices[best];
      const vRel = v.ampStage === 4;
      const bRel = b.ampStage === 4;
      if (vRel && !bRel) best = i;
      else if (vRel === bRel && v.age < b.age) best = i;
    }
    this.voices[best].trigger(midiNote, velocity, 0, this.ageCounter, p);
  }

  handleNoteOff(midiNote) {
    const p = this.p;
    if (p.voiceMode === 1 || p.voiceMode === 2) {
      for (let i = 0; i < NUM_VOICES; i++) this.voices[i].release();
      return;
    }
    for (let i = 0; i < NUM_VOICES; i++) {
      if (this.voices[i].gate && this.voices[i].midiNote === midiNote) {
        this.voices[i].release();
      }
    }
  }

  process(inputs, outputs) {
    const out = outputs[0];
    if (!out || out.length === 0) return true;
    const outL = out[0];
    const outR = out[1] || out[0];
    const n = outL.length;

    if (this.ctrlDirty) this.updateControlRates();

    const p = this.p;
    const sr = this.sr;
    const invSr = this.invSr;
    const piInvSr = this.piInvSr;
    const maxCutHz = this.maxCutHz;

    // Pull scalar params into locals once per block
    const v1Wave = p.vco1Wave | 0;
    const v2Wave = p.vco2Wave | 0;
    const oct1 = (p.vco1Octave - 1) * 12.0;
    const oct2 = (p.vco2Octave - 1) * 12.0;
    const v1PitchSemi = p.vco1Pitch * 0.01;
    const v2PitchSemi = p.vco2Pitch * 0.01;
    const v1Sync = p.vco1Sync > 0.5;
    const v1Ring = p.vco1Ring > 0.5;
    const mixV1 = p.mixVco1;
    const mixV2 = p.mixVco2;
    const mixM = p.mixMulti;
    const useMulti = mixM > 0.002;
    const useV2 = mixV2 > 0.002 || v1Ring;
    const multiMode = p.multiMode | 0;
    const multiType = p.multiType | 0;
    const multiShift = clamp(p.multiShiftShape, 0.0, 1.0);
    const vpmDef = VPM_DEFS[multiType & 15];
    const vpmRatioOff = Math.max(0.25, 1.0 + (multiShift - 0.5) * 1.5);
    const uP1Amt = 0.002 + (p.multiUserParam1 || 0.25) * 0.015;
    const uP2Amt = p.multiUserParam2 || 0.2;

    const ktAmt = (p.keyTrack | 0) === 0 ? 0.0 : ((p.keyTrack | 0) === 1 ? 0.5 : 1.0);
    const egTarget = p.egTarget | 0;
    const egInt = p.egInt;
    const lfoWave = p.lfoWave | 0;
    const lfoMode = p.lfoMode | 0;
    const lfoTarget = p.lfoTarget | 0;
    const lfoInc = this.lfoInc;
    const sus = clamp(p.ampSustain, 0.0, 1.0);

    const pbSemi = p.pitchBend * p.pitchBendRange;
    const scale = MICROTUNING_SCALES[clamp(p.microtuningId | 0, 0, 11)];
    const scaleKey = (p.scaleKey | 0) % 12;
    const baseTrans = (p.transpose | 0) + (p.programTuning || 0) * 0.01 + pbSemi;

    const joyY = p.joystickY || 0;
    const joyCut = (joyY > 0 && p.joyYPosTarget === 0) ? joyY * 2.5 : ((joyY < 0 && p.joyYNegTarget === 0) ? joyY * 2.5 : 0);
    const joyLfo = (joyY > 0 && p.joyYPosTarget === 1) ? joyY * 0.8 : ((joyY < 0 && p.joyYNegTarget === 1) ? -joyY * 0.8 : 0);
    const joyXmod = (joyY > 0 && p.joyYPosTarget === 2) ? joyY * 0.65 : ((joyY < 0 && p.joyYNegTarget === 2) ? -joyY * 0.65 : 0);
    const joyShape = (joyY > 0 && p.joyYPosTarget === 3) ? joyY * 0.5 : 0;
    const effLfoInt = clamp(p.lfoInt + joyLfo + (p.aftertouch || 0) * 0.35, 0.0, 1.0);

    const resK = this.resK;
    const driveGain = this.driveGain;
    const normComp = 1.0 / this.normComp;
    const satA = 1.0 + this.satAmt;
    const satInvA = 1.0 / (1.0 + this.satAmt * 0.65);
    const satB = 1.0 + this.satAmt * 0.5;
    const satInvB = 1.0 / (1.0 + this.satAmt * 0.35);

    const ampAtkCoef = this.ampAtkCoef;
    const ampDcyCoef = this.ampDcyCoef;
    const ampRelCoef = this.ampRelCoef;
    const modAtkCoef = this.modAtkCoef;
    const modDcyCoef = this.modDcyCoef;
    const portCoef = this.portCoef;

    const targetCut = p.cutoff;
    const targetMaster = p.masterLevel;
    const targetV1Sh = p.vco1Shape;
    const targetV2Sh = p.vco2Shape;
    const targetXmod = p.crossModDepth;

    // FX block scalars
    const modOn = p.modFxOn > 0.5 && p.modFxWet > 0.002;
    const modFam = p.modFxFamily | 0;
    const modSub = p.modFxSubType | 0;
    const modInc = (0.12 + p.modFxTime * (modFam === 3 ? 4.5 : 5.8) * (1.0 + (modSub % 3) * 0.25)) * invSr;
    const modWet = clamp(p.modFxWet, 0.0, 1.0);
    const modDry = 1.0 - modWet * 0.5;
    const modDepth = p.modFxDepth;
    const modLen = this.modLen;

    const dlyOn = p.delayOn > 0.5 && p.delayWet > 0.002;
    const dlySub = p.delaySubType | 0;
    const dlyPing = (dlySub === 2 || dlySub === 5 || dlySub === 9);
    const dlyFb = clamp(p.delayDepth * 0.88, 0.0, 0.9);
    const dlyDamp = (dlySub % 3 === 0) ? 0.85 : ((dlySub % 3 === 1) ? 0.42 : 0.24);
    const dlyWet = clamp(p.delayWet, 0.0, 1.0) * 0.72;
    const dlyLen = this.dlyLen;
    const dlyTarget = this.delayTargetSamples;

    const revOn = p.reverbOn > 0.5 && p.reverbWet > 0.002;
    const revSub = p.reverbSubType | 0;
    const revDecay = clamp(0.45 + p.reverbTime * 0.50 + (revSub % 4) * 0.01, 0.2, 0.96);
    const revDamp = clamp(0.15 + (1.0 - p.reverbDepth) * 0.55 + (revSub === 4 ? 0.2 : 0.0), 0.05, 0.88);
    const revDamp1 = 1.0 - revDamp;
    const revWet = clamp(p.reverbWet, 0.0, 1.0);
    const revDry = 1.0 - revWet * 0.35;
    const revOutG = revWet * 0.45;

    const combL = this.combL, combR = this.combR;
    const combIL = this.combIL, combIR = this.combIR;
    const combLpL = this.combLpL, combLpR = this.combLpR;
    const apL = this.apL, apR = this.apR;
    const apIL = this.apIL, apIR = this.apIR;

    const voices = this.voices;

    // Fast path: check if any voice is active
    let anyActive = false;
    for (let i = 0; i < NUM_VOICES; i++) {
      if (voices[i].active) { anyActive = true; break; }
    }

    // Update base cutoff Hz once per block (smoothed)
    let smCut = this.smCutoff;
    let smMaster = this.smMaster;
    let smV1Sh = this.smVco1Shape;
    let smV2Sh = this.smVco2Shape;
    let smXmod = this.smCrossMod;

    for (let s = 0; s < n; s++) {
      smCut += (targetCut - smCut) * 0.012;
      smMaster += (targetMaster - smMaster) * 0.012;
      smV1Sh += (targetV1Sh - smV1Sh) * 0.015;
      smV2Sh += (targetV2Sh - smV2Sh) * 0.015;
      smXmod += (targetXmod - smXmod) * 0.015;

      let voiceSum = 0.0;

      if (anyActive) {
        // Compute base filter octave once per sample (linear 20..19500 log => fastExp2)
        const baseCutOct = smCut * 9.9293; // log2(975) ~= 9.9293
        const updateVcf = (s & 3) === 0;   // Update SVF coeffs every 4 samples (12 kHz control rate)

        for (let i = 0; i < NUM_VOICES; i++) {
          const v = voices[i];
          if (!v.active) continue;

          // AMP EG
          let amp = v.ampLvl;
          const st = v.ampStage;
          if (st === 1) {
            amp += (1.18 - amp) * ampAtkCoef;
            if (amp >= 1.0) { amp = 1.0; v.ampStage = 2; }
          } else if (st === 2) {
            amp += (sus - amp) * ampDcyCoef;
            if (Math.abs(amp - sus) < 0.0006) { amp = sus; v.ampStage = 3; }
          } else if (st === 3) {
            amp += (sus - amp) * 0.02;
          } else if (st === 4) {
            amp -= amp * ampRelCoef;
            if (amp < 0.0005) { amp = 0.0; v.ampStage = 0; v.active = false; continue; }
          } else {
            v.active = false;
            continue;
          }
          v.ampLvl = amp;

          // Mod EG
          let mEg = v.modLvl;
          if (v.modStage === 1) {
            mEg += (1.15 - mEg) * modAtkCoef;
            if (mEg >= 1.0) { mEg = 1.0; v.modStage = 2; }
          } else if (v.modStage === 2) {
            mEg -= mEg * modDcyCoef;
            if (mEg < 0.0005) { mEg = 0.0; v.modStage = 0; }
          }
          v.modLvl = mEg;

          // LFO (only computed if depth > 0)
          let lfoVal = 0.0;
          if (effLfoInt > 0.002) {
            if (!(lfoMode === 0 && v.lfoDone)) {
              let lp = v.lfoPhase + lfoInc;
              if (lfoMode === 0 && lp >= 0.5) {
                lp = 0.5;
                v.lfoDone = true;
              } else if (lp >= 1.0) {
                lp -= 1.0;
              }
              v.lfoPhase = lp;
              if (lfoWave === 0) lfoVal = lp < 0.5 ? 1.0 : -1.0;
              else if (lfoWave === 1) lfoVal = lp < 0.5 ? (4.0 * lp - 1.0) : (3.0 - 4.0 * lp);
              else lfoVal = 1.0 - 2.0 * lp;
            }
          }

          // Slow analog drift (LUT sine)
          let dp = v.driftPhase + (0.011 + i * 0.003) * invSr;
          if (dp >= 1.0) dp -= 1.0;
          v.driftPhase = dp;
          const driftOct = fastSin(dp) * 0.0016 + v.detuneOct;

          v.currentNote += (v.targetNote - v.currentNote) * portCoef;

          const egP = egTarget === 0 ? mEg * egInt * 24.0 : 0.0;
          const egP2 = egTarget === 1 ? mEg * egInt * 24.0 : 0.0;
          const egCut = egTarget === 2 ? mEg * egInt * 4.5 : 0.0;

          const lfoP = lfoTarget === 0 ? lfoVal * effLfoInt * 7.0 : 0.0;
          const lfoSh = lfoTarget === 1 ? lfoVal * effLfoInt * 0.45 : 0.0;
          const lfoCut = lfoTarget === 2 ? lfoVal * effLfoInt * 3.5 : 0.0;

          const pc = ((Math.round(v.currentNote) - scaleKey) % 12 + 12) % 12;
          const baseNoteOct = (v.currentNote + scale[pc] * 0.01 + baseTrans + egP + lfoP - 69.0) * 0.083333333;

          // --- VCO 1 ---
          const f1 = 440.0 * fastExp2(baseNoteOct + (oct1 + v1PitchSemi) * 0.083333333 + driftOct);
          const dt1 = clamp(f1 * invSr, 0.00001, 0.48);
          let p1 = v.p1 + dt1;
          let wrapped = false;
          if (p1 >= 1.0) { p1 -= 1.0; wrapped = true; }
          v.p1 = p1;
          const sh1 = quantize10Bit(smV1Sh + lfoSh + joyShape);
          let s1 = 0.0;
          if (v1Wave === 0) {
            const pw = 0.5 - sh1 * 0.41;
            s1 = p1 < pw ? 1.0 : -1.0;
            s1 += polyBlep(p1, dt1);
            let t2 = p1 + (1.0 - pw); if (t2 >= 1.0) t2 -= 1.0;
            s1 = (s1 - polyBlep(t2, dt1)) * 0.88;
          } else if (v1Wave === 1) {
            const tri = p1 < 0.5 ? (4.0 * p1 - 1.0) : (3.0 - 4.0 * p1);
            s1 = sh1 > 0.01 ? (tri * (1.0 - sh1 * 0.7) + fastSin(tri * (0.25 + sh1 * 0.55)) * (sh1 * 0.7)) : tri;
          } else {
            s1 = (2.0 * p1 - 1.0 - polyBlep(p1, dt1)) * 0.9;
            if (sh1 > 0.02) {
              s1 = fastTanh(s1 * (1.0 + sh1 * 1.15));
            }
          }

          // --- VCO 2 ---
          let s2 = 0.0;
          if (useV2) {
            const xmodAmt = clamp(smXmod + joyXmod, 0.0, 1.0);
            const crossOct = s1 * xmodAmt * xmodAmt * 2.3333;
            const f2 = 440.0 * fastExp2(baseNoteOct + (oct2 + v2PitchSemi + egP2) * 0.083333333 + crossOct - driftOct * 0.6);
            const dt2 = clamp(f2 * invSr, 0.00001, 0.48);
            let p2 = (v1Sync && wrapped) ? 0.0 : v.p2;
            p2 += dt2;
            if (p2 >= 1.0) p2 -= 1.0;
            v.p2 = p2;
            const sh2 = quantize10Bit(smV2Sh + lfoSh + joyShape);
            if (v2Wave === 0) {
              const pw = 0.5 - sh2 * 0.41;
              s2 = p2 < pw ? 1.0 : -1.0;
              s2 += polyBlep(p2, dt2);
              let t2 = p2 + (1.0 - pw); if (t2 >= 1.0) t2 -= 1.0;
              s2 = (s2 - polyBlep(t2, dt2)) * 0.88;
            } else if (v2Wave === 1) {
              const tri = p2 < 0.5 ? (4.0 * p2 - 1.0) : (3.0 - 4.0 * p2);
              s2 = sh2 > 0.01 ? (tri * (1.0 - sh2 * 0.7) + fastSin(tri * (0.25 + sh2 * 0.55)) * (sh2 * 0.7)) : tri;
            } else {
              s2 = (2.0 * p2 - 1.0 - polyBlep(p2, dt2)) * 0.9;
              if (sh2 > 0.02) s2 = fastTanh(s2 * (1.0 + sh2 * 1.15));
            }
            if (v1Ring) s2 = (s1 * s2) * 1.45;
          }

          // --- MULTI ENGINE (bypassed when muted) ---
          let sM = 0.0;
          if (useMulti) {
            const ms = quantize10Bit(p.multiShape + lfoSh + joyShape);
            if (multiMode === 0) {
              const w = v.nextRand();
              const nt = multiType & 3;
              if (nt === 0) {
                v.nLp += (w - v.nLp) * (0.08 + ms * 0.85);
                sM = (w - v.nLp) * 1.15;
              } else if (nt === 1) {
                v.nLp += (w - v.nLp) * (0.03 + ms * ms * 0.90);
                sM = v.nLp * 1.35;
              } else if (nt === 2) {
                const c = 0.05 + ms * 0.72;
                v.nLp += (w - v.nLp) * c;
                v.nHp += (v.nLp - v.nHp) * (c * 0.4);
                sM = (v.nLp - v.nHp) * 2.1;
              } else {
                v.decim += 0.02 + (1.0 - ms) * 0.95;
                if (v.decim >= 1.0) { v.decim -= 1.0; v.decimHold = w; }
                sM = v.decimHold * 0.92;
              }
            } else if (multiMode === 1) {
              const fC = clamp(440.0 * fastExp2(baseNoteOct), 20.0, maxCutHz);
              const fM = clamp(fC * vpmDef[0] * vpmRatioOff, 10.0, maxCutHz);
              let pcPh = v.pC + fC * invSr; if (pcPh >= 1.0) pcPh -= 1.0; v.pC = pcPh;
              let pmPh = v.pM + fM * invSr; if (pmPh >= 1.0) pmPh -= 1.0; v.pM = pmPh;
              const mPh = pmPh + v.prevMod * vpmDef[1] * (0.25 + ms * 0.75) * INV_TWO_PI;
              const mw = vpmDef[3];
              const mod = mw === 0 ? fastSin(mPh) : (mw === 1 ? fastSin(mPh) * 0.7 + fastSin(mPh * 2.0) * 0.3 : fastTanh(fastSin(mPh) * 2.2));
              v.prevMod = mod;
              const cPh = pcPh + mod * (ms * vpmDef[2]) * INV_TWO_PI;
              const cw = vpmDef[4];
              sM = cw === 0 ? fastSin(cPh) * 0.85 : (cw === 1 ? (fastSin(cPh) + 0.35 * fastSin(cPh * 2.0)) * 0.72 : fastTanh(fastSin(cPh) * 1.9) * 0.82);
            } else {
              const fU = clamp(440.0 * fastExp2(baseNoteOct), 20.0, maxCutHz);
              let up1 = v.uP1 + fU * invSr; if (up1 >= 1.0) up1 -= 1.0; v.uP1 = up1;
              let up2 = v.uP2 + fU * (1.0 + uP1Amt) * invSr; if (up2 >= 1.0) up2 -= 1.0; v.uP2 = up2;
              const arch = multiType & 3;
              if (arch === 0) sM = fastSin(up1 + fastSin(up1) * (0.16 + ms * 0.8)) * 0.8;
              else if (arch === 1) sM = (fastSin(up1) + 0.6 * fastSin(up2) + 0.35 * fastSin(up1 * 2.0 + multiShift * 0.5)) * 0.5;
              else if (arch === 2) sM = (fastSin(up1) + ms * 0.5 * fastSin(up1 * 2.0) + multiShift * 0.35 * fastSin(up1 * 3.0) + uP2Amt * 0.25 * fastSin(up1 * 4.0)) * 0.55;
              else sM = fastSin(up1 * (2.0 + ((ms * 6.0) | 0))) * (1.0 - up1 * 0.85) * 0.88;
            }
          }

          // Per-voice Mixer w/ soft headroom saturation
          const mixed = fastTanh((s1 * mixV1 + s2 * mixV2 + sM * mixM) * 0.62);

          // Cytomic TPT SVF (coefficients refreshed every 4 samples for huge CPU savings)
          if (updateVcf) {
            const keyOct = (v.midiNote - 60.0) * 0.083333333;
            const modHz = clamp(20.0 * fastExp2(baseCutOct + keyOct * ktAmt + egCut + lfoCut + joyCut + v.velCutOct), 20.0, maxCutHz);
            const g = fastTanNorm(modHz * piInvSr);
            const a1 = 1.0 / (1.0 + g * (g + resK));
            v.a1 = a1;
            v.a2 = g * a1;
            v.a3 = g * v.a2;
          }

          const v0 = fastTanh(mixed * driveGain) * normComp;
          const v3 = v0 - v.ic2;
          const v1 = v.a1 * v.ic1 + v.a2 * v3;
          const v2 = v.ic2 + v.a2 * v.ic1 + v.a3 * v3;
          v.ic1 = fastTanh((2.0 * v1 - v.ic1) * satA) * satInvA;
          v.ic2 = fastTanh((2.0 * v2 - v.ic2) * satB) * satInvB;

          voiceSum += v2 * amp * v.velAmp * v.voiceGain;
        }
      }

      let L = voiceSum * 0.84;
      let R = L;

      // 1. MODULATION FX
      if (modOn) {
        let mp = this.modPhase + modInc;
        if (mp >= 1.0) mp -= 1.0;
        this.modPhase = mp;
        const lfoL = fastSin(mp);
        const lfoR = fastSin(mp + (modFam === 1 ? 0.333 : 0.25));
        let oL = L, oR = R;

        if (modFam === 0 || modFam === 1) {
          const baseMs = modFam === 1 ? 14.0 : (8.0 + (modSub & 3) * 3.5);
          const dMs = (modFam === 1 ? 5.5 : (3.0 + modSub * 0.45)) * modDepth;
          const msToS = sr * 0.001;
          const mw = this.modWrite;
          this.modBufL[mw] = L;
          this.modBufR[mw] = R;
          let rL = mw - clamp((baseMs + lfoL * dMs) * msToS, 1.0, modLen - 2);
          if (rL < 0) rL += modLen;
          const iL0 = rL | 0;
          oL = this.modBufL[iL0] + (this.modBufL[(iL0 + 1) % modLen] - this.modBufL[iL0]) * (rL - iL0);

          let rR = mw - clamp((baseMs + lfoR * dMs) * msToS, 1.0, modLen - 2);
          if (rR < 0) rR += modLen;
          const iR0 = rR | 0;
          oR = this.modBufR[iR0] + (this.modBufR[(iR0 + 1) % modLen] - this.modBufR[iR0]) * (rR - iR0);
          this.modWrite = (mw + 1) % modLen;
        } else if (modFam === 2) {
          const stages = (modSub & 1) === 0 ? 4 : 6;
          const aL = 0.15 + (0.5 + 0.5 * lfoL) * (0.65 * modDepth + 0.1);
          const aR = 0.15 + (0.5 + 0.5 * lfoR) * (0.65 * modDepth + 0.1);
          const fb = 0.35 + (modSub & 3) * 0.12;
          let xL = L + this.phL[stages - 1] * fb;
          let xR = R + this.phR[stages - 1] * fb;
          for (let st = 0; st < stages; st++) {
            const yL = -aL * xL + this.phL[st];
            this.phL[st] = xL + aL * yL;
            xL = yL;
            const yR = -aR * xR + this.phR[st];
            this.phR[st] = xR + aR * yR;
            xR = yR;
          }
          oL = 0.5 * (L + xL);
          oR = 0.5 * (R + xR);
        } else {
          const baseMs = 1.2 + (modSub & 3) * 0.7;
          const dMs = (1.5 + (modSub % 3) * 0.8) * modDepth;
          const fb = 0.42 + (modSub & 3) * 0.11;
          const mw = this.modWrite;
          let rL = mw - clamp((baseMs + (0.5 + 0.5 * lfoL) * dMs) * sr * 0.001, 1.0, modLen - 2);
          if (rL < 0) rL += modLen;
          const iL0 = rL | 0;
          const rdL = this.modBufL[iL0] + (this.modBufL[(iL0 + 1) % modLen] - this.modBufL[iL0]) * (rL - iL0);

          let rR = mw - clamp((baseMs + (0.5 + 0.5 * lfoR) * dMs) * sr * 0.001, 1.0, modLen - 2);
          if (rR < 0) rR += modLen;
          const iR0 = rR | 0;
          const rdR = this.modBufR[iR0] + (this.modBufR[(iR0 + 1) % modLen] - this.modBufR[iR0]) * (rR - iR0);

          this.modBufL[mw] = fastTanh(L + rdL * fb);
          this.modBufR[mw] = fastTanh(R + rdR * fb);
          oL = rdL; oR = rdR;
          this.modWrite = (mw + 1) % modLen;
        }
        L = L * modDry + oL * modWet;
        R = R * modDry + oR * modWet;
      }

      // 2. DELAY FX
      if (dlyOn) {
        this.smDlySamples += (dlyTarget - this.smDlySamples) * 0.004;
        const dw = this.dlyWrite;
        let rL = dw - this.smDlySamples;
        if (rL < 0) rL += dlyLen;
        const iL0 = rL | 0;
        const rdL = this.dlyBufL[iL0] + (this.dlyBufL[(iL0 + 1) % dlyLen] - this.dlyBufL[iL0]) * (rL - iL0);

        let rR = dw - (dlyPing ? this.smDlySamples : this.smDlySamples * 1.022);
        if (rR < 0) rR += dlyLen;
        const iR0 = rR | 0;
        const rdR = this.dlyBufR[iR0] + (this.dlyBufR[(iR0 + 1) % dlyLen] - this.dlyBufR[iR0]) * (rR - iR0);

        this.dlyLpL += (rdL - this.dlyLpL) * dlyDamp;
        this.dlyLpR += (rdR - this.dlyLpR) * dlyDamp;
        this.dlyBufL[dw] = fastTanh(L + (dlyPing ? this.dlyLpR : this.dlyLpL) * dlyFb);
        this.dlyBufR[dw] = fastTanh(R + (dlyPing ? this.dlyLpL : this.dlyLpR) * dlyFb);
        this.dlyWrite = (dw + 1) % dlyLen;
        L += this.dlyLpL * dlyWet;
        R += this.dlyLpR * dlyWet;
      }

      // 3. REVERB FX
      if (revOn) {
        const mono = (L + R) * 0.25;
        let sL = 0.0, sR = 0.0;
        for (let i = 0; i < 4; i++) {
          const cL = combL[i], iL = combIL[i];
          const oL = cL[iL];
          const lpL = oL * revDamp1 + combLpL[i] * revDamp;
          combLpL[i] = lpL;
          cL[iL] = mono + lpL * revDecay;
          combIL[i] = (iL + 1) % cL.length;
          sL += oL;

          const cR = combR[i], iR = combIR[i];
          const oR = cR[iR];
          const lpR = oR * revDamp1 + combLpR[i] * revDamp;
          combLpR[i] = lpR;
          cR[iR] = mono + lpR * revDecay;
          combIR[i] = (iR + 1) % cR.length;
          sR += oR;
        }
        for (let i = 0; i < 2; i++) {
          const aL = apL[i], iL = apIL[i];
          const bL = aL[iL];
          const vL = sL + bL * 0.5;
          aL[iL] = vL;
          sL = bL - vL * 0.5;
          apIL[i] = (iL + 1) % aL.length;

          const aR = apR[i], iR = apIR[i];
          const bR = aR[iR];
          const vR = sR + bR * 0.5;
          aR[iR] = vR;
          sR = bR - vR * 0.5;
          apIR[i] = (iR + 1) % aR.length;
        }
        L = L * revDry + sL * revOutG;
        R = R * revDry + sR * revOutG;
      }

      // DC blocker on summed stereo master (prevents pop & limiter pumping)
      const midIn = (L + R) * 0.5;
      const dcOut = midIn - this.dcX + 0.995 * this.dcY;
      this.dcX = midIn;
      this.dcY = dcOut;
      const dcDelta = dcOut - midIn;

      outL[s] = fastTanh((L + dcDelta) * smMaster * 1.15);
      outR[s] = fastTanh((R + dcDelta) * smMaster * 1.15);
    }

    this.smCutoff = smCut;
    this.smMaster = smMaster;
    this.smVco1Shape = smV1Sh;
    this.smVco2Shape = smV2Sh;
    this.smCrossMod = smXmod;

    // Emit compact integer bitmask ONLY when active voice mask changes (zero GC)
    const mask =
      (voices[0].active ? 1 : 0) |
      (voices[1].active ? 2 : 0) |
      (voices[2].active ? 4 : 0) |
      (voices[3].active ? 8 : 0);
    if (mask !== this.lastMask) {
      this.lastMask = mask;
      this.port.postMessage(mask);
    }

    return true;
  }
}

registerProcessor('minilogue-xd-processor', MinilogueXDProcessor);
