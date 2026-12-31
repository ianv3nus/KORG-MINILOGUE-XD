import type { ParamKey, SynthParams } from './types';

export const VOICE_MODE_NAMES = ['POLY', 'UNISON', 'CHORD', 'ARP/LATCH'] as const;
export const WAVE_NAMES = ['SQR', 'TRI', 'SAW'] as const;
export const OCTAVE_LABELS = ["16'", "8'", "4'", "2'"] as const;
export const DRIVE_LABELS = ['0%', '50%', '100%'] as const;
export const KEYTRACK_LABELS = ['0%', '50%', '100%'] as const;
export const EG_TARGET_NAMES = ['PITCH', 'PITCH 2', 'CUTOFF'] as const;
export const LFO_TARGET_NAMES = ['PITCH', 'SHAPE', 'CUTOFF'] as const;
export const LFO_MODE_NAMES = ['1-SHOT', 'NORMAL', 'BPM'] as const;
export const MULTI_MODE_NAMES = ['NOISE', 'VPM', 'USR'] as const;

export const NOISE_TYPES = ['HIGH-P', 'LOW-P', 'BPASS', 'DECIM'] as const;
export const VPM_TYPES = [
  'SIN 1', 'SIN 2', 'SIN 3', 'SIN 4',
  'SAW 1', 'SAW 2', 'SQU 1', 'SQU 2',
  'FAT 1', 'FAT 2', 'AIR 1', 'AIR 2',
  'DCY 1', 'DCY 2', 'CREEP', 'THROT',
] as const;

export const USER_OSC_TYPES = [
  'FOLD 1', 'SUPER1', 'ORGAN1', 'FORM 1',
  'FOLD 2', 'SUPER2', 'ORGAN2', 'FORM 2',
  'FOLD 3', 'SUPER3', 'ORGAN3', 'FORM 3',
  'FOLD 4', 'SUPER4', 'ORGAN4', 'FORM 4',
] as const;

export const MOD_FX_FAMILIES = ['CHORUS', 'ENSEMB', 'PHASER', 'FLANG', 'USER'] as const;

export const MOD_FX_SUBTYPES: Record<number, readonly string[]> = {
  0: ['STEREO', 'LIGHT', 'DEEP', 'VIBRTO', 'ODDS', 'SOFT', 'CRISP', 'WIDE'],
  1: ['STEREO', 'LIGHT', 'MONO'],
  2: ['STEREO', 'FAST', 'ORANGE', 'SMALL', 'SMALLF', 'BLACK', 'FORMNT', 'TWINKL'],
  3: ['STEREO', 'LIGHT', 'MONO', 'HIGHP', 'THRUZ', 'INVRT', 'WIDE', 'SPACE'],
  4: ['USR 01', 'USR 02', 'USR 03', 'USR 04', 'USR 05', 'USR 06', 'USR 07', 'USR 08',
      'USR 09', 'USR 10', 'USR 11', 'USR 12', 'USR 13', 'USR 14', 'USR 15', 'USR 16'],
};

export const DELAY_SUBTYPES = [
  'STEREO', 'MONO', 'PING-P', 'HIPASS',
  'TAPE', 'ONE-TP', 'ST-BPM', 'MO-BPM',
  'PP-BPM', 'HP-BPM', 'TP-BPM', 'OT-BPM',
] as const;

export const REVERB_SUBTYPES = [
  'HALL', 'SMOOTH', 'ARENA', 'PLATE', 'ROOM',
  'EARLY', 'SPACE', 'RISER', 'SUBMRN', 'HORROR',
] as const;

export const MICROTUNING_NAMES = [
  'Equal Temp',
  'Pure Major',
  'Pure Minor',
  'Pythagorean',
  'Werckmeister III',
  'Kirnberger III',
  'Slendro',
  'Pelog',
  'Arabic',
  'Equal (Alt)',
  'Vintage Spread',
  'Harmonic Drift',
] as const;

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export const JOY_TARGETS = ['Cutoff', 'LFO Int', 'Cross Mod', 'Shape', 'None'] as const;

export const CHORD_LABELS = ['OCT', '5TH', 'MAJ7', 'MIN7', 'SUS4', 'ADD9'] as const;

export const DEFAULT_PARAMS: SynthParams = {
  masterLevel: 0.78,
  tempo: 120,
  portamento: 0.0,
  portamentoMode: 0,
  voiceMode: 0,
  voiceModeDepth: 0.25,

  vco1Wave: 2,
  vco1Octave: 1,
  vco1Pitch: 0,
  vco1Shape: 0.14,
  vco1Sync: 0,
  vco1Ring: 0,

  vco2Wave: 2,
  vco2Octave: 1,
  vco2Pitch: 7,
  vco2Shape: 0.08,
  crossModDepth: 0.0,

  multiMode: 1,
  multiType: 0,
  multiShape: 0.28,
  multiShiftShape: 0.5,
  multiUserParam1: 0.25,
  multiUserParam2: 0.2,
  multiUserParam3: 0.5,
  multiUserParam4: 0.5,
  multiUserParam5: 0.5,
  multiUserParam6: 0.5,

  mixVco1: 0.85,
  mixVco2: 0.62,
  mixMulti: 0.18,

  cutoff: 0.58,
  resonance: 0.26,
  drive: 1,
  keyTrack: 1,
  filterVelocity: 0.35,

  ampAttack: 0.02,
  ampDecay: 0.42,
  ampSustain: 0.72,
  ampRelease: 0.32,

  egAttack: 0.01,
  egDecay: 0.38,
  egInt: 0.42,
  egTarget: 2,

  lfoWave: 1,
  lfoMode: 1,
  lfoRate: 0.34,
  lfoInt: 0.0,
  lfoTarget: 2,
  lfoKeySync: 0,

  modFxOn: 1,
  modFxFamily: 0,
  modFxSubType: 0,
  modFxTime: 0.35,
  modFxDepth: 0.48,
  modFxWet: 0.32,

  delayOn: 1,
  delaySubType: 4,
  delayTime: 0.38,
  delayDepth: 0.38,
  delayWet: 0.24,

  reverbOn: 1,
  reverbSubType: 0,
  reverbTime: 0.52,
  reverbDepth: 0.55,
  reverbWet: 0.24,

  pitchBend: 0,
  pitchBendRange: 2,
  joystickY: 0,
  joyYPosTarget: 0,
  joyYNegTarget: 1,
  aftertouch: 0,
  microtuningId: 0,
  scaleKey: 0,
  programTuning: 0,
  transpose: 0,
};

// CC mapping compatible with Korg minilogue xd MIDI Implementation
export const MIDI_CC_TO_PARAM: Record<number, { key: ParamKey; scale: (v: number) => number }> = {
  1:  { key: 'joystickY', scale: (v) => v },
  5:  { key: 'portamento', scale: (v) => v },
  7:  { key: 'masterLevel', scale: (v) => v },
  16: { key: 'ampAttack', scale: (v) => v },
  17: { key: 'ampDecay', scale: (v) => v },
  18: { key: 'ampSustain', scale: (v) => v },
  19: { key: 'ampRelease', scale: (v) => v },
  20: { key: 'egAttack', scale: (v) => v },
  21: { key: 'egDecay', scale: (v) => v },
  22: { key: 'egInt', scale: (v) => v * 2 - 1 },
  24: { key: 'lfoRate', scale: (v) => v },
  26: { key: 'lfoInt', scale: (v) => v },
  27: { key: 'voiceMode', scale: (v) => Math.floor(v * 3.99) },
  28: { key: 'voiceModeDepth', scale: (v) => v },
  33: { key: 'mixMulti', scale: (v) => v },
  34: { key: 'vco1Pitch', scale: (v) => Math.round((v * 2 - 1) * 1200) },
  35: { key: 'vco2Pitch', scale: (v) => Math.round((v * 2 - 1) * 1200) },
  36: { key: 'vco1Shape', scale: (v) => v },
  37: { key: 'vco2Shape', scale: (v) => v },
  39: { key: 'mixVco1', scale: (v) => v },
  40: { key: 'mixVco2', scale: (v) => v },
  41: { key: 'crossModDepth', scale: (v) => v },
  43: { key: 'cutoff', scale: (v) => v },
  44: { key: 'resonance', scale: (v) => v },
  54: { key: 'multiShape', scale: (v) => v },
  80: { key: 'vco1Sync', scale: (v) => (v >= 0.5 ? 1 : 0) },
  81: { key: 'vco1Ring', scale: (v) => (v >= 0.5 ? 1 : 0) },
  83: { key: 'keyTrack', scale: (v) => Math.floor(v * 2.99) },
  84: { key: 'drive', scale: (v) => Math.floor(v * 2.99) },
};

export function getMultiTypeLabel(mode: number, type: number): string {
  if (mode === 0) return NOISE_TYPES[type & 3];
  if (mode === 1) return VPM_TYPES[type & 15];
  return USER_OSC_TYPES[type & 15];
}

export function formatParamValue(key: ParamKey, val: number, params?: SynthParams): string {
  switch (key) {
    case 'cutoff': {
      const hz = 20 * Math.pow(975, Math.max(0, Math.min(1, val)));
      return hz >= 1000 ? `${(hz / 1000).toFixed(2)} kHz` : `${Math.round(hz)} Hz`;
    }
    case 'vco1Pitch':
    case 'vco2Pitch':
      return `${val >= 0 ? '+' : ''}${Math.round(val)} ct`;
    case 'egInt':
      return `${val >= 0 ? '+' : ''}${Math.round(val * 100)}%`;
    case 'tempo':
      return `${Math.round(val)} BPM`;
    case 'lfoRate': {
      if (params?.lfoMode === 2) {
        const divs = ['1/16', '1/8T', '1/8', '1/4T', '1/4', '3/8', '1/2', '3/4', '1', '1.5', '2'];
        return divs[Math.min(10, Math.max(0, Math.floor(val * 10.99)))];
      }
      const hz = 0.05 * Math.pow(560, Math.max(0, Math.min(1, val)));
      return `${hz < 10 ? hz.toFixed(2) : hz.toFixed(1)} Hz`;
    }
    case 'voiceMode':
      return VOICE_MODE_NAMES[Math.round(val) & 3];
    case 'voiceModeDepth':
      if (params?.voiceMode === 2) return CHORD_LABELS[Math.min(5, Math.floor(val * 5.99))];
      return `${Math.round(val * 1023)}`;
    case 'drive':
      return DRIVE_LABELS[Math.round(val) % 3];
    case 'keyTrack':
      return KEYTRACK_LABELS[Math.round(val) % 3];
    case 'vco1Wave':
    case 'vco2Wave':
    case 'lfoWave':
      return WAVE_NAMES[Math.round(val) % 3];
    case 'vco1Octave':
    case 'vco2Octave':
      return OCTAVE_LABELS[Math.round(val) & 3];
    case 'egTarget':
      return EG_TARGET_NAMES[Math.round(val) % 3];
    case 'lfoTarget':
      return LFO_TARGET_NAMES[Math.round(val) % 3];
    case 'lfoMode':
      return LFO_MODE_NAMES[Math.round(val) % 3];
    case 'multiMode':
      return MULTI_MODE_NAMES[Math.round(val) % 3];
    case 'multiType':
      return getMultiTypeLabel(params?.multiMode ?? 1, Math.round(val));
    case 'modFxFamily':
      return MOD_FX_FAMILIES[Math.round(val) % 5];
    case 'modFxSubType': {
      const fam = params?.modFxFamily ?? 0;
      const list = MOD_FX_SUBTYPES[fam] ?? MOD_FX_SUBTYPES[0];
      return list[Math.round(val) % list.length];
    }
    case 'delaySubType':
      return DELAY_SUBTYPES[Math.round(val) % DELAY_SUBTYPES.length];
    case 'reverbSubType':
      return REVERB_SUBTYPES[Math.round(val) % REVERB_SUBTYPES.length];
    default:
      return `${Math.round(Math.max(0, Math.min(1, val)) * 100)}%`;
  }
}

export function midiNoteToName(midi: number): string {
  const n = NOTE_NAMES[((midi % 12) + 12) % 12];
  const oct = Math.floor(midi / 12) - 1;
  return `${n}${oct}`;
}
