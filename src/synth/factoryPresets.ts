import { DEFAULT_PARAMS } from './params';
import type { MiniloguePreset, MotionLane, PresetCategory, SequencerState, SynthParams } from './types';

export function createEmptyMotionLanes(): MotionLane[] {
  return [
    { paramKey: null, enabled: false, smooth: true, values: Array(16).fill(null) },
    { paramKey: null, enabled: false, smooth: true, values: Array(16).fill(null) },
    { paramKey: null, enabled: false, smooth: true, values: Array(16).fill(null) },
    { paramKey: null, enabled: false, smooth: true, values: Array(16).fill(null) },
  ];
}

export function createEmptySequencer(): SequencerState {
  return {
    length: 16,
    resolution: 1, // 1/16
    swing: 0,
    defaultGate: 0.65,
    steps: Array.from({ length: 16 }, () => ({
      active: false,
      notes: [],
      velocity: 0.85,
      gate: 0.65,
    })),
    motionLanes: createEmptyMotionLanes(),
  };
}

function makeSeq(
  pattern: (number[] | null)[],
  gate = 0.65,
  motionLanes?: MotionLane[],
  swing = 0,
  resolution = 1
): SequencerState {
  return {
    length: pattern.length,
    resolution,
    swing,
    defaultGate: gate,
    steps: Array.from({ length: 16 }, (_, i) => {
      const notes = i < pattern.length ? pattern[i] : null;
      return {
        active: Boolean(notes && notes.length > 0),
        notes: notes ? [...notes] : [],
        velocity: i % 4 === 0 ? 0.96 : 0.78,
        gate,
      };
    }),
    motionLanes: motionLanes ?? createEmptyMotionLanes(),
  };
}

function makePreset(
  slot: number,
  name: string,
  category: PresetCategory,
  overrides: Partial<SynthParams>,
  sequencer?: SequencerState
): MiniloguePreset {
  return {
    formatVersion: 1,
    id: `factory-${slot}`,
    slot,
    name,
    category,
    isFactory: true,
    favorite: slot <= 4,
    params: { ...DEFAULT_PARAMS, ...overrides },
    sequencer: sequencer ?? createEmptySequencer(),
  };
}

export const FACTORY_PRESETS: MiniloguePreset[] = [
  makePreset(
    1,
    'Replicant xd',
    'Pad',
    {
      tempo: 120,
      portamento: 0.0,
      voiceMode: 0,
      voiceModeDepth: 1 / 1023,
      vco1Wave: 2, vco1Octave: 0, vco1Pitch: 0, vco1Shape: 0,
      vco2Wave: 2, vco2Octave: 0, vco2Pitch: 12, vco2Shape: 0,
      vco1Sync: 0, vco1Ring: 0, crossModDepth: 0,
      multiMode: 0, multiType: 0, multiShape: 0, multiShiftShape: 0,
      mixVco1: 1, mixVco2: 1, mixMulti: 0,
      cutoff: 302 / 1023, resonance: 0, drive: 0, keyTrack: 0,
      ampAttack: 0, ampDecay: 252 / 1023, ampSustain: 1, ampRelease: 403 / 1023,
      egAttack: 565 / 1023, egDecay: 738 / 1023, egInt: 1, egTarget: 0,
      lfoWave: 1, lfoMode: 1, lfoRate: 528 / 1023, lfoInt: 521 / 1023,
      lfoTarget: 2,
      modFxOn: 1, modFxFamily: 1, modFxSubType: 0,
      modFxTime: 446 / 1023, modFxDepth: 585 / 1023, modFxWet: 511 / 1023,
      delayOn: 1, delaySubType: 6, delayTime: 511 / 1023,
      delayDepth: 151 / 1023, delayWet: 511 / 1023,
      reverbOn: 1, reverbSubType: 1, reverbTime: 1,
      reverbDepth: 1, reverbWet: 511 / 1023,
    },
    makeSeq([
      [53, 57, 60, 64], null, null, null,
      [53, 57, 60, 64], null, [50, 53, 57, 60], null,
      [48, 52, 55, 59], null, null, null,
      [50, 55, 59, 62], null, null, null,
    ], 0.78)
  ),
  makePreset(
    2,
    'Analog Sub Bass',
    'Bass',
    {
      tempo: 122,
      voiceMode: 1, voiceModeDepth: 0.32, portamento: 0.14,
      vco1Wave: 2, vco1Octave: 0, vco1Shape: 0.1,
      vco2Wave: 0, vco2Octave: 0, vco2Pitch: -5, vco2Shape: 0.28,
      mixVco1: 0.95, mixVco2: 0.7, mixMulti: 0.0,
      cutoff: 0.26, resonance: 0.42, drive: 2, keyTrack: 1,
      ampAttack: 0.005, ampDecay: 0.32, ampSustain: 0.48, ampRelease: 0.16,
      egAttack: 0.004, egDecay: 0.26, egInt: 0.64, egTarget: 2,
      modFxOn: 0, delayOn: 0, reverbOn: 1, reverbSubType: 4, reverbTime: 0.22, reverbWet: 0.1,
    },
    makeSeq([
      [36], null, [36], [48], null, [36], [39], null,
      [41], null, [36], null, [43], null, [41], [39],
    ], 0.55)
  ),
  makePreset(
    3,
    'Kyoto Motion',
    'Motion',
    {
      tempo: 124,
      vco1Wave: 2, vco1Octave: 1, vco1Shape: 0.24,
      vco2Wave: 0, vco2Octave: 2, vco2Pitch: 5, vco2Shape: 0.42,
      multiMode: 1, multiType: 8, multiShape: 0.52,
      mixVco1: 0.78, mixVco2: 0.55, mixMulti: 0.42,
      cutoff: 0.34, resonance: 0.52, drive: 1, keyTrack: 1,
      ampAttack: 0.01, ampDecay: 0.28, ampSustain: 0.25, ampRelease: 0.24,
      egAttack: 0.005, egDecay: 0.22, egInt: 0.62, egTarget: 2,
      modFxOn: 1, modFxFamily: 1, modFxSubType: 0, modFxWet: 0.35,
      delayOn: 1, delaySubType: 8, delayTime: 0.34, delayDepth: 0.54, delayWet: 0.38,
      reverbOn: 1, reverbSubType: 6, reverbTime: 0.65, reverbWet: 0.32,
    },
    makeSeq(
      [[48],[55],[60],[63],[67],[63],[60],[55],[50],[55],[62],[65],[67],[62],[58],[55]],
      0.52,
      [
        { paramKey: 'cutoff', enabled: true, smooth: true, values: [0.22,0.34,0.48,0.68,0.82,0.62,0.44,0.28,0.32,0.52,0.74,0.88,0.66,0.48,0.34,0.24] },
        { paramKey: 'resonance', enabled: true, smooth: true, values: [0.3,0.45,0.6,0.72,0.55,0.38,0.28,0.42,0.58,0.7,0.46,0.32,0.62,0.75,0.5,0.34] },
        { paramKey: 'multiShape', enabled: true, smooth: true, values: [0.2,0.3,0.4,0.6,0.75,0.6,0.4,0.3,0.25,0.45,0.65,0.85,0.7,0.5,0.3,0.2] },
        { paramKey: null, enabled: false, smooth: true, values: Array(16).fill(null) },
      ],
      0.08
    )
  ),
  makePreset(
    4,
    'VPM Glass Keys',
    'Keys',
    {
      tempo: 98,
      vco1Wave: 1, vco1Octave: 1, mixVco1: 0.35,
      vco2Wave: 1, vco2Octave: 2, mixVco2: 0.25,
      multiMode: 1, multiType: 12, multiShape: 0.58, multiShiftShape: 0.5, mixMulti: 0.92,
      cutoff: 0.78, resonance: 0.14, drive: 0, keyTrack: 2,
      ampAttack: 0.004, ampDecay: 0.56, ampSustain: 0.38, ampRelease: 0.52,
      egAttack: 0.003, egDecay: 0.28, egInt: 0.22, egTarget: 2,
      lfoWave: 1, lfoRate: 0.28, lfoInt: 0.08, lfoTarget: 0,
      modFxOn: 1, modFxFamily: 0, modFxSubType: 2, modFxWet: 0.44,
      delayOn: 1, delaySubType: 0, delayTime: 0.44, delayDepth: 0.4, delayWet: 0.28,
      reverbOn: 1, reverbSubType: 1, reverbTime: 0.68, reverbWet: 0.42,
    }
  ),
  makePreset(
    5,
    'Hard Sync Lead',
    'Lead',
    {
      tempo: 132,
      voiceMode: 1, voiceModeDepth: 0.18, portamento: 0.18,
      vco1Wave: 2, vco1Octave: 1, vco1Sync: 1, vco1Shape: 0.2,
      vco2Wave: 2, vco2Octave: 2, vco2Pitch: 420, vco2Shape: 0.15,
      mixVco1: 0.35, mixVco2: 0.95, mixMulti: 0.0,
      cutoff: 0.76, resonance: 0.35, drive: 2, keyTrack: 1,
      ampAttack: 0.008, ampDecay: 0.35, ampSustain: 0.85, ampRelease: 0.25,
      egAttack: 0.02, egDecay: 0.52, egInt: 0.52, egTarget: 1,
      modFxOn: 1, modFxFamily: 3, modFxSubType: 1, modFxWet: 0.28,
      delayOn: 1, delaySubType: 4, delayTime: 0.36, delayDepth: 0.46, delayWet: 0.3,
      reverbOn: 1, reverbSubType: 0, reverbTime: 0.42, reverbWet: 0.24,
    }
  ),
  makePreset(
    6,
    'Ensemble Strings',
    'Pad',
    {
      tempo: 88,
      vco1Wave: 2, vco1Octave: 1, vco1Shape: 0.32,
      vco2Wave: 2, vco2Octave: 2, vco2Pitch: 11, vco2Shape: 0.28,
      multiMode: 2, multiType: 1, multiShape: 0.45, mixMulti: 0.38,
      mixVco1: 0.78, mixVco2: 0.72,
      cutoff: 0.52, resonance: 0.16, drive: 0, keyTrack: 1,
      ampAttack: 0.48, ampDecay: 0.65, ampSustain: 0.86, ampRelease: 0.68,
      egAttack: 0.42, egDecay: 0.58, egInt: 0.24, egTarget: 2,
      lfoWave: 1, lfoRate: 0.42, lfoInt: 0.14, lfoTarget: 1,
      modFxOn: 1, modFxFamily: 1, modFxSubType: 0, modFxDepth: 0.68, modFxWet: 0.64,
      delayOn: 0,
      reverbOn: 1, reverbSubType: 2, reverbTime: 0.78, reverbWet: 0.48,
    }
  ),
  makePreset(
    7,
    'Acid Drive 100',
    'Bass',
    {
      tempo: 130,
      voiceMode: 1, voiceModeDepth: 0.08, portamento: 0.1,
      vco1Wave: 2, vco1Octave: 0, vco1Shape: 0.0,
      vco2Wave: 0, vco2Octave: 0, vco2Pitch: -1200, vco2Shape: 0.4,
      mixVco1: 1.0, mixVco2: 0.32, mixMulti: 0.0,
      cutoff: 0.24, resonance: 0.86, drive: 2, keyTrack: 2,
      ampAttack: 0.004, ampDecay: 0.26, ampSustain: 0.18, ampRelease: 0.12,
      egAttack: 0.003, egDecay: 0.24, egInt: 0.78, egTarget: 2,
      modFxOn: 0,
      delayOn: 1, delaySubType: 9, delayTime: 0.28, delayDepth: 0.5, delayWet: 0.28,
      reverbOn: 1, reverbSubType: 4, reverbTime: 0.28, reverbWet: 0.14,
    },
    makeSeq([
      [36], null, [48], [36], [39], null, [36], [43],
      [36], [48], null, [41], [39], null, [43], [46],
    ], 0.44)
  ),
  makePreset(
    8,
    'Ring Mod Bell',
    'Keys',
    {
      tempo: 108,
      vco1Wave: 1, vco1Octave: 1, vco1Ring: 1,
      vco2Wave: 1, vco2Octave: 2, vco2Pitch: 702,
      mixVco1: 0.25, mixVco2: 0.92, mixMulti: 0.24,
      multiMode: 1, multiType: 1, multiShape: 0.38,
      cutoff: 0.72, resonance: 0.18, drive: 0, keyTrack: 2,
      ampAttack: 0.005, ampDecay: 0.62, ampSustain: 0.12, ampRelease: 0.58,
      egAttack: 0.004, egDecay: 0.36, egInt: 0.32, egTarget: 2,
      modFxOn: 1, modFxFamily: 2, modFxSubType: 0, modFxWet: 0.32,
      delayOn: 1, delaySubType: 2, delayTime: 0.42, delayDepth: 0.52, delayWet: 0.34,
      reverbOn: 1, reverbSubType: 3, reverbTime: 0.72, reverbWet: 0.42,
    }
  ),
  makePreset(
    9,
    'CrossMod Swarm',
    'SFX',
    {
      tempo: 118,
      vco1Wave: 2, vco1Octave: 0, vco1Shape: 0.4,
      vco2Wave: 0, vco2Octave: 2, vco2Pitch: 310, crossModDepth: 0.72,
      multiMode: 0, multiType: 2, multiShape: 0.55,
      mixVco1: 0.4, mixVco2: 0.85, mixMulti: 0.4,
      cutoff: 0.48, resonance: 0.58, drive: 2, keyTrack: 0,
      ampAttack: 0.08, ampDecay: 0.65, ampSustain: 0.55, ampRelease: 0.58,
      egAttack: 0.18, egDecay: 0.72, egInt: -0.45, egTarget: 1,
      lfoWave: 0, lfoRate: 0.58, lfoInt: 0.42, lfoTarget: 2,
      modFxOn: 1, modFxFamily: 2, modFxSubType: 6, modFxWet: 0.52,
      delayOn: 1, delaySubType: 5, delayTime: 0.52, delayDepth: 0.66, delayWet: 0.45,
      reverbOn: 1, reverbSubType: 9, reverbTime: 0.85, reverbWet: 0.52,
    }
  ),
  makePreset(
    10,
    'Dub Chord Stab',
    'Poly',
    {
      tempo: 120,
      voiceMode: 2, voiceModeDepth: 0.58, // Min7
      vco1Wave: 2, vco1Octave: 1, vco1Shape: 0.16,
      vco2Wave: 0, vco2Octave: 1, vco2Pitch: 7, vco2Shape: 0.3,
      mixVco1: 0.8, mixVco2: 0.6, mixMulti: 0.15,
      cutoff: 0.32, resonance: 0.44, drive: 1, keyTrack: 1,
      ampAttack: 0.006, ampDecay: 0.24, ampSustain: 0.15, ampRelease: 0.22,
      egAttack: 0.004, egDecay: 0.22, egInt: 0.58, egTarget: 2,
      modFxOn: 1, modFxFamily: 0, modFxSubType: 5, modFxWet: 0.32,
      delayOn: 1, delaySubType: 10, delayTime: 0.38, delayDepth: 0.68, delayWet: 0.48,
      reverbOn: 1, reverbSubType: 6, reverbTime: 0.72, reverbWet: 0.42,
    },
    makeSeq([
      [53], null, null, [53], null, null, [56], null,
      null, null, [53], null, [55], null, null, null,
    ], 0.35)
  ),
  makePreset(
    11,
    'Dreamy Shimmer',
    'Pad',
    {
      tempo: 82,
      vco1Wave: 1, vco1Octave: 1, vco1Shape: 0.42,
      vco2Wave: 2, vco2Octave: 2, vco2Pitch: -8, vco2Shape: 0.28,
      multiMode: 1, multiType: 10, multiShape: 0.65,
      mixVco1: 0.65, mixVco2: 0.55, mixMulti: 0.55,
      cutoff: 0.64, resonance: 0.22, drive: 0, keyTrack: 2,
      ampAttack: 0.58, ampDecay: 0.75, ampSustain: 0.9, ampRelease: 0.85,
      egAttack: 0.35, egDecay: 0.65, egInt: 0.32, egTarget: 2,
      lfoWave: 1, lfoRate: 0.22, lfoInt: 0.22, lfoTarget: 2,
      modFxOn: 1, modFxFamily: 0, modFxSubType: 7, modFxWet: 0.56,
      delayOn: 1, delaySubType: 3, delayTime: 0.58, delayDepth: 0.56, delayWet: 0.36,
      reverbOn: 1, reverbSubType: 7, reverbTime: 0.9, reverbWet: 0.62,
    }
  ),
  makePreset(
    12,
    'Neon Arp 84',
    'Arp',
    {
      tempo: 118,
      voiceMode: 3, voiceModeDepth: 0.5,
      vco1Wave: 2, vco1Octave: 1, vco1Shape: 0.12,
      vco2Wave: 0, vco2Octave: 2, vco2Pitch: 6, vco2Shape: 0.22,
      mixVco1: 0.88, mixVco2: 0.68, mixMulti: 0.15,
      cutoff: 0.4, resonance: 0.36, drive: 1, keyTrack: 2,
      ampAttack: 0.004, ampDecay: 0.24, ampSustain: 0.28, ampRelease: 0.18,
      egAttack: 0.004, egDecay: 0.22, egInt: 0.58, egTarget: 2,
      modFxOn: 1, modFxFamily: 0, modFxSubType: 0, modFxWet: 0.42,
      delayOn: 1, delaySubType: 8, delayTime: 0.36, delayDepth: 0.48, delayWet: 0.34,
      reverbOn: 1, reverbSubType: 0, reverbTime: 0.48, reverbWet: 0.28,
    }
  ),
  makePreset(
    13,
    'VPM FM Pluck',
    'Keys',
    {
      tempo: 116,
      mixVco1: 0.0, mixVco2: 0.0, mixMulti: 1.0,
      multiMode: 1, multiType: 14, multiShape: 0.62, multiShiftShape: 0.52,
      cutoff: 0.82, resonance: 0.12, drive: 1, keyTrack: 2,
      ampAttack: 0.003, ampDecay: 0.34, ampSustain: 0.05, ampRelease: 0.3,
      egAttack: 0.002, egDecay: 0.18, egInt: 0.3, egTarget: 2,
      modFxOn: 1, modFxFamily: 0, modFxSubType: 1, modFxWet: 0.3,
      delayOn: 1, delaySubType: 2, delayTime: 0.38, delayDepth: 0.42, delayWet: 0.26,
      reverbOn: 1, reverbSubType: 3, reverbTime: 0.52, reverbWet: 0.3,
    }
  ),
  makePreset(
    14,
    'Solar Wind',
    'SFX',
    {
      tempo: 92,
      mixVco1: 0.0, mixVco2: 0.0, mixMulti: 0.95,
      multiMode: 0, multiType: 0, multiShape: 0.65,
      cutoff: 0.42, resonance: 0.72, drive: 1, keyTrack: 1,
      ampAttack: 0.6, ampDecay: 0.7, ampSustain: 0.8, ampRelease: 0.75,
      lfoWave: 1, lfoRate: 0.18, lfoInt: 0.52, lfoTarget: 2,
      modFxOn: 1, modFxFamily: 2, modFxSubType: 2, modFxWet: 0.55,
      delayOn: 1, delaySubType: 4, delayTime: 0.64, delayDepth: 0.58, delayWet: 0.4,
      reverbOn: 1, reverbSubType: 8, reverbTime: 0.88, reverbWet: 0.56,
    }
  ),
  makePreset(
    15,
    'User Wavefold',
    'Lead',
    {
      tempo: 126,
      mixVco1: 0.42, mixVco2: 0.2, mixMulti: 0.88,
      multiMode: 2, multiType: 0, multiShape: 0.68, multiShiftShape: 0.55,
      vco1Wave: 1, vco1Octave: 1,
      cutoff: 0.68, resonance: 0.28, drive: 1, keyTrack: 2,
      ampAttack: 0.01, ampDecay: 0.42, ampSustain: 0.65, ampRelease: 0.32,
      lfoWave: 1, lfoRate: 0.38, lfoInt: 0.22, lfoTarget: 1,
      modFxOn: 1, modFxFamily: 3, modFxSubType: 4, modFxWet: 0.35,
      delayOn: 1, delaySubType: 1, delayTime: 0.38, delayDepth: 0.36, delayWet: 0.24,
      reverbOn: 1, reverbSubType: 0, reverbTime: 0.46, reverbWet: 0.28,
    }
  ),
  makePreset(
    16,
    'Init Program',
    'Poly',
    {
      ...DEFAULT_PARAMS,
      modFxOn: 0,
      delayOn: 0,
      reverbOn: 0,
      mixVco1: 0.9,
      mixVco2: 0.0,
      mixMulti: 0.0,
      cutoff: 0.88,
      resonance: 0.0,
      drive: 0,
      egInt: 0.0,
    }
  ),
];
