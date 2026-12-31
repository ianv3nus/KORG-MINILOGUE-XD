import { DEFAULT_PARAMS } from './params';
import OFFICIAL_200_PRESETS from './factoryPresets200.json';
import type { MiniloguePreset, MotionLane, PresetCategory, SequencerState, SynthParams } from './types';

type OfficialPreset = SynthParams & {
  slot: number;
  name: string;
  category: PresetCategory;
};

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
    resolution: 1,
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

const officialPresets = OFFICIAL_200_PRESETS as OfficialPreset[];

function repairPresetParams(params: SynthParams): SynthParams {
  const repaired = { ...params };

  if (!Number.isFinite(repaired.masterLevel) || repaired.masterLevel < 0.01) {
    repaired.masterLevel = DEFAULT_PARAMS.masterLevel;
  }

  const mixerSum =
    (Number.isFinite(repaired.mixVco1) ? repaired.mixVco1 : 0) +
    (Number.isFinite(repaired.mixVco2) ? repaired.mixVco2 : 0) +
    (Number.isFinite(repaired.mixMulti) ? repaired.mixMulti : 0);

  if (mixerSum < 0.002) {
    repaired.mixVco1 = DEFAULT_PARAMS.mixVco1;
    repaired.mixVco2 = repaired.multiMode === 0 ? 0 : DEFAULT_PARAMS.mixVco2;
  }

  if (!Number.isFinite(repaired.cutoff) || repaired.cutoff < 0.002) {
    repaired.cutoff = 0.002;
  }

  return repaired;
}

export const FACTORY_PRESETS: MiniloguePreset[] = officialPresets.map((preset) => {
  const { slot, name, category, ...synthParams } = preset;
  return {
    formatVersion: 1,
    id: `factory-${slot}`,
    slot,
    name,
    category,
    isFactory: true,
    favorite: slot <= 4,
    params: repairPresetParams({ ...DEFAULT_PARAMS, ...synthParams }),
    sequencer: createEmptySequencer(),
  };
});
