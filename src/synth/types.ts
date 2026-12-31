export interface SynthParams {
  // Master & Voice
  masterLevel: number;      // 0..1
  tempo: number;            // 56..240 BPM
  portamento: number;       // 0..1
  portamentoMode: number;   // 0: Auto, 1: On, 2: BPM
  voiceMode: number;        // 0: Poly, 1: Unison, 2: Chord, 3: Arp/Latch
  voiceModeDepth: number;   // 0..1

  // VCO 1
  vco1Wave: number;         // 0: Sqr, 1: Tri, 2: Saw
  vco1Octave: number;       // 0: 16', 1: 8', 2: 4', 3: 2'
  vco1Pitch: number;        // -1200..+1200 cents
  vco1Shape: number;        // 0..1
  vco1Sync: number;         // 0..1
  vco1Ring: number;         // 0..1

  // VCO 2
  vco2Wave: number;
  vco2Octave: number;
  vco2Pitch: number;
  vco2Shape: number;
  crossModDepth: number;

  // Multi Engine
  multiMode: number;        // 0: Noise, 1: VPM, 2: User
  multiType: number;        // 0..3 / 0..15 / 0..15
  multiShape: number;
  multiShiftShape: number;
  multiUserParam1: number;
  multiUserParam2: number;
  multiUserParam3: number;
  multiUserParam4: number;
  multiUserParam5: number;
  multiUserParam6: number;

  // Mixer
  mixVco1: number;
  mixVco2: number;
  mixMulti: number;

  // Filter
  cutoff: number;
  resonance: number;
  drive: number;            // 0, 1, 2
  keyTrack: number;         // 0, 1, 2
  filterVelocity: number;

  // AMP EG
  ampAttack: number;
  ampDecay: number;
  ampSustain: number;
  ampRelease: number;

  // Mod EG
  egAttack: number;
  egDecay: number;
  egInt: number;            // -1..+1
  egTarget: number;         // 0: Pitch, 1: Pitch2, 2: Cutoff

  // LFO
  lfoWave: number;          // 0: Sqr, 1: Tri, 2: Saw
  lfoMode: number;          // 0: 1-Shot, 1: Normal, 2: BPM
  lfoRate: number;
  lfoInt: number;            // -1..1, centered at 0
  lfoTarget: number;        // 0: Pitch, 1: Shape, 2: Cutoff
  lfoKeySync: number;
  lfoVoiceSync: number;

  // Effects
  modFxOn: number;
  modFxFamily: number;      // 0: Chorus, 1: Ensemble, 2: Phaser, 3: Flanger, 4: User
  modFxSubType: number;
  modFxTime: number;
  modFxDepth: number;
  modFxWet: number;

  delayOn: number;
  delaySubType: number;     // 0..11
  delayTime: number;
  delayDepth: number;
  delayWet: number;

  reverbOn: number;
  reverbSubType: number;    // 0..9
  reverbTime: number;
  reverbDepth: number;
  reverbWet: number;

  // Performance & Tuning
  pitchBend: number;
  pitchBendRange: number;
  joystickY: number;
  joyYPosTarget: number;
  joyYNegTarget: number;
  aftertouch: number;
  microtuningId: number;
  scaleKey: number;
  programTuning: number;
  transpose: number;
}

export type ParamKey = keyof SynthParams;

export interface SequencerStep {
  active: boolean;
  notes: number[];          // up to 4 polyphonic MIDI notes
  velocity: number;         // 0.05..1
  gate: number;             // 0.1..1
}

export interface MotionLane {
  paramKey: ParamKey | null;
  enabled: boolean;
  smooth: boolean;
  values: (number | null)[]; // length 16
}

export interface SequencerState {
  length: number;           // 1..16
  resolution: number;       // 0: 1/8, 1: 1/16, 2: 1/16T, 3: 1/32
  swing: number;            // -0.3..+0.3
  defaultGate: number;      // 0.1..1
  steps: SequencerStep[];
  motionLanes: MotionLane[];
}

export interface MiniloguePreset {
  formatVersion: number;
  id: string;
  slot: number;             // 1..500 (1..200 Factory, 201..500 User)
  name: string;
  category: PresetCategory;
  isFactory: boolean;
  favorite: boolean;
  params: SynthParams;
  sequencer: SequencerState;
}

export type PresetCategory =
  | 'Bass'
  | 'Lead'
  | 'Pad'
  | 'Keys'
  | 'Poly'
  | 'Arp'
  | 'SFX'
  | 'Motion';

export interface ActiveParamReadout {
  key: ParamKey;
  label: string;
  valueText: string;
  normalized: number;
}
