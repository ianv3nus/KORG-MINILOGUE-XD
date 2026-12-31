import { FACTORY_PRESETS, createEmptySequencer } from './factoryPresets';
import { DEFAULT_PARAMS } from './params';
import type { MiniloguePreset } from './types';

const STORAGE_KEY = 'minilogue_xd_user_presets_v1';
const FAV_KEY = 'minilogue_xd_favorites_v1';

export function clonePreset(p: MiniloguePreset): MiniloguePreset {
  return {
    ...p,
    params: { ...p.params },
    sequencer: {
      ...p.sequencer,
      steps: p.sequencer.steps.map((s) => ({ ...s, notes: [...s.notes] })),
      motionLanes: p.sequencer.motionLanes.map((l) => ({ ...l, values: [...l.values] })),
    },
  };
}

export function loadUserPresets(): MiniloguePreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x) => x && x.params && x.name);
  } catch {
    return [];
  }
}

export function saveUserPresets(presets: MiniloguePreset[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota errors safely
  }
}

export function loadFavoriteIds(): Set<string> {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    if (!raw) return new Set(FACTORY_PRESETS.filter((p) => p.favorite).map((p) => p.id));
    return new Set(JSON.parse(raw));
  } catch {
    return new Set();
  }
}

export function saveFavoriteIds(favs: Set<string>): void {
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(Array.from(favs)));
  } catch {
    // Ignore
  }
}

export function exportPresetJson(preset: MiniloguePreset): string {
  return JSON.stringify(
    {
      schema: 'minilogue-xd-preset',
      formatVersion: 1,
      exportedAt: new Date().toISOString(),
      preset: clonePreset(preset),
    },
    null,
    2
  );
}

export function importPresetJson(jsonText: string, nextSlot: number): MiniloguePreset | null {
  try {
    const data = JSON.parse(jsonText);
    const src = data.preset ?? data;
    if (!src || !src.params) return null;
    return {
      formatVersion: 1,
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      slot: nextSlot,
      name: String(src.name || 'Imported').slice(0, 18),
      category: src.category || 'Poly',
      isFactory: false,
      favorite: false,
      params: { ...DEFAULT_PARAMS, ...src.params },
      sequencer: src.sequencer ?? createEmptySequencer(),
    };
  } catch {
    return null;
  }
}
