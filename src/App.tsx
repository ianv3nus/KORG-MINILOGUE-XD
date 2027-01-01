import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, Power, SlidersHorizontal } from 'lucide-react';
import { MiniloguePanel } from './components/MiniloguePanel';
import { MidiSettingsDrawer } from './components/MidiSettingsDrawer';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { PresetDrawer } from './components/PresetDrawer';
import { synthEngine, type MidiDeviceInfo } from './synth/audioEngine';
import { FACTORY_PRESETS, createEmptySequencer } from './synth/factoryPresets';
import { DEFAULT_PARAMS, formatParamValue } from './synth/params';
import {
  clonePreset,
  exportPresetJson,
  importPresetJson,
  loadFavoriteIds,
  loadUserPresets,
  saveFavoriteIds,
  saveUserPresets,
} from './synth/presetStore';
import type {
  ActiveParamReadout,
  MiniloguePreset,
  ParamKey,
  PresetCategory,
  SequencerState,
  SynthParams,
} from './synth/types';

// Classic FL Studio "Typing keyboard to piano keyboard" layout (2+ octaves)
const KEY_TO_SEMI: Record<string, number> = {
  // Lower octave (baseOctave)
  KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyV: 5, KeyG: 6,
  KeyB: 7, KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11,
  Comma: 12, KeyL: 13, Period: 14, Semicolon: 15, Slash: 16,

  // Upper octave (baseOctave + 1)
  KeyQ: 12, Digit2: 13, KeyW: 14, Digit3: 15, KeyE: 16, KeyR: 17, Digit5: 18,
  KeyT: 19, Digit6: 20, KeyY: 21, Digit7: 22, KeyU: 23,
  KeyI: 24, Digit9: 25, KeyO: 26, Digit0: 27, KeyP: 28,
  BracketLeft: 29, Equal: 30, BracketRight: 31,
};

const PARAM_LABELS: Partial<Record<ParamKey, string>> = {
  masterLevel: 'MASTER',
  tempo: 'TEMPO',
  portamento: 'PORTAMENTO',
  voiceMode: 'VOICE MODE',
  voiceModeDepth: 'MODE DEPTH',
  vco1Wave: 'VCO1 WAVE',
  vco1Octave: 'VCO1 OCT',
  vco1Pitch: 'VCO1 PITCH',
  vco1Shape: 'VCO1 SHAPE',
  vco1Sync: 'SYNC',
  vco1Ring: 'RING',
  vco2Wave: 'VCO2 WAVE',
  vco2Octave: 'VCO2 OCT',
  vco2Pitch: 'VCO2 PITCH',
  vco2Shape: 'VCO2 SHAPE',
  crossModDepth: 'CROSS MOD',
  multiMode: 'MULTI MODE',
  multiType: 'MULTI TYPE',
  multiShape: 'MULTI SHAPE',
  mixVco1: 'MIX VCO1',
  mixVco2: 'MIX VCO2',
  mixMulti: 'MIX MULTI',
  cutoff: 'CUTOFF',
  resonance: 'RESONANCE',
  drive: 'DRIVE',
  keyTrack: 'KEY TRACK',
  ampAttack: 'AMP ATTACK',
  ampDecay: 'AMP DECAY',
  ampSustain: 'AMP SUSTAIN',
  ampRelease: 'AMP RELEASE',
  egAttack: 'EG ATTACK',
  egDecay: 'EG DECAY',
  egInt: 'EG INT',
  egTarget: 'EG TARGET',
  lfoWave: 'LFO WAVE',
  lfoMode: 'LFO MODE',
  lfoRate: 'LFO RATE',
  lfoInt: 'LFO INT',
  lfoTarget: 'LFO TARGET',
  modFxOn: 'MOD FX',
  modFxFamily: 'MOD FAMILY',
  modFxSubType: 'MOD TYPE',
  modFxTime: 'MOD TIME',
  modFxDepth: 'MOD DEPTH',
  modFxWet: 'MOD WET',
  delayOn: 'DELAY',
  delaySubType: 'DELAY TYPE',
  delayTime: 'DELAY TIME',
  delayDepth: 'DELAY FDBK',
  delayWet: 'DELAY WET',
  reverbOn: 'REVERB',
  reverbSubType: 'REVERB TYPE',
  reverbTime: 'REVERB TIME',
  reverbDepth: 'REVERB DAMP',
  reverbWet: 'REVERB WET',
};

export default function App() {
  const [userPresets, setUserPresets] = useState<MiniloguePreset[]>(() => loadUserPresets());
  const [favorites, setFavorites] = useState<Set<string>>(() => loadFavoriteIds());
  const allPresets = useMemo(() => [...FACTORY_PRESETS, ...userPresets], [userPresets]);

  const [activePreset, setActivePreset] = useState<MiniloguePreset>(() => clonePreset(FACTORY_PRESETS[0]));
  const [params, setParams] = useState<SynthParams>(() => ({ ...FACTORY_PRESETS[0].params }));
  const [sequencer, setSequencer] = useState<SequencerState>(() => clonePreset(FACTORY_PRESETS[0]).sequencer);

  // A/B compare buffer
  const [abSlot, setAbSlot] = useState<'A' | 'B'>('A');
  const abBufferRef = useRef<{ A: SynthParams; B: SynthParams }>({
    A: { ...FACTORY_PRESETS[0].params },
    B: { ...FACTORY_PRESETS[0].params },
  });

  // Live audio & hardware states
  const [audioReady, setAudioReady] = useState(false);
  const [activeVoices, setActiveVoices] = useState<boolean[]>([false, false, false, false]);
  const [activeNotes, setActiveNotes] = useState<Set<number>>(new Set());
  const [baseOctave, setBaseOctave] = useState(3);
  const [readout, setReadout] = useState<ActiveParamReadout | null>(null);
  const readoutTimerRef = useRef<number | null>(null);

  // Sequencer & Motion Sequence state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [motionEditMode, setMotionEditMode] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [selectedStep, setSelectedStep] = useState(0);

  // Drawers & Web MIDI
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [midiOpen, setMidiOpen] = useState(false);
  const [midiDevices, setMidiDevices] = useState<MidiDeviceInfo[]>([]);
  const [selectedMidiId, setSelectedMidiId] = useState('all');
  const [midiStatus, setMidiStatus] = useState('Pulsa "Conectar Web MIDI" para enlazar tu teclado controlador.');

  // Keep fresh refs for audio/sequencer callbacks
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const seqRef = useRef(sequencer);
  seqRef.current = sequencer;
  const stepRef = useRef(0);
  const isRecRef = useRef(isRecording);
  isRecRef.current = isRecording;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const heldNotesRef = useRef<Set<number>>(new Set());
  const arpIndexRef = useRef(0);
  const qwertyHeldRef = useRef<Map<string, number>>(new Map());

  const showReadout = useCallback((key: ParamKey, val: number, snapshot: SynthParams) => {
    const label = PARAM_LABELS[key] ?? key.toUpperCase();
    setReadout({
      key,
      label,
      valueText: formatParamValue(key, val, snapshot),
      normalized: Math.max(0, Math.min(1, val)),
    });
    if (readoutTimerRef.current) window.clearTimeout(readoutTimerRef.current);
    readoutTimerRef.current = window.setTimeout(() => setReadout(null), 1300);
  }, []);

  const handleStartAudio = useCallback(async () => {
    const ok = await synthEngine.ensureStarted(paramsRef.current);
    if (ok) {
      setAudioReady(true);
      synthEngine.pushAllParams(paramsRef.current);
    }
  }, []);

  const handleParamChange = useCallback(
    <K extends ParamKey>(key: K, value: SynthParams[K], fromAutomation = false) => {
      setParams((prev) => {
        const next = { ...prev, [key]: value };
        synthEngine.pushParam(key, value);
        abBufferRef.current[abSlot] = next;
        if (!fromAutomation) {
          showReadout(key, Number(value), next);
        }
        return next;
      });

      // Live Motion Sequence recording when REC + PLAY are active
      if (!fromAutomation && isRecRef.current && key !== 'tempo' && key !== 'masterLevel') {
        const stIdx = stepRef.current;
        const norm =
          key === 'egInt'
            ? (Number(value) + 1) * 0.5
            : key === 'vco1Pitch' || key === 'vco2Pitch'
            ? (Number(value) + 1200) / 2400
            : Number(value);
        setSequencer((prev) => {
          const lanes = prev.motionLanes.map((l) => ({ ...l, values: [...l.values] }));
          let targetIdx = lanes.findIndex((l) => l.paramKey === key);
          if (targetIdx === -1) targetIdx = lanes.findIndex((l) => l.paramKey === null);
          if (targetIdx === -1) return prev;
          lanes[targetIdx].paramKey = key;
          lanes[targetIdx].enabled = true;
          lanes[targetIdx].values[stIdx] = Math.max(0, Math.min(1, norm));
          return { ...prev, motionLanes: lanes };
        });
      }
    },
    [abSlot, showReadout]
  );

  // Bind AudioWorklet voice mask + Web MIDI callbacks
  useEffect(() => {
    synthEngine.onVoicesChange = (mask) => {
      setActiveVoices((prev) =>
        prev[0] === mask[0] && prev[1] === mask[1] && prev[2] === mask[2] && prev[3] === mask[3]
          ? prev
          : mask
      );
    };
    synthEngine.onMidiNote = (note, _vel, isOn) => {
      setActiveNotes((prev) => {
        const next = new Set(prev);
        if (isOn) next.add(note);
        else next.delete(note);
        return next;
      });
      if (isOn) heldNotesRef.current.add(note);
      else heldNotesRef.current.delete(note);
    };
    synthEngine.onMidiParam = (key, value) => {
      handleParamChange(key, value as SynthParams[typeof key], true);
    };
    synthEngine.onMidiDevices = (list) => {
      setMidiDevices(list);
      setMidiStatus(
        list.length > 0
          ? `${list.length} controlador(es) MIDI detectado(s).`
          : 'No se detectan controladores MIDI conectados.'
      );
    };
  }, [handleParamChange]);

  const handleNoteOn = useCallback(
    (note: number, vel = 0.85) => {
      setActiveNotes((prev) => {
        if (prev.has(note)) return prev;
        const next = new Set(prev);
        next.add(note);
        return next;
      });
      heldNotesRef.current.add(note);
      if (paramsRef.current.voiceMode !== 3 || !isPlayingRef.current) {
        const wasRunning = synthEngine.isRunning();
        synthEngine.noteOn(note, vel, paramsRef.current);
        if (!wasRunning) {
          setTimeout(() => {
            if (synthEngine.isRunning()) setAudioReady(true);
          }, 120);
        }
      } else if (!synthEngine.isRunning()) {
        synthEngine.ensureStarted(paramsRef.current).then((ok) => {
          if (ok) setAudioReady(true);
        });
      }

      // Step recording into selected step
      if (isRecRef.current && !isPlaying) {
        setSequencer((prev) => {
          const steps = prev.steps.map((s, i) => {
            if (i !== selectedStep) return s;
            const existing = s.notes.includes(note) ? s.notes : [...s.notes, note].slice(-4);
            return { ...s, active: true, notes: existing, velocity: vel };
          });
          return { ...prev, steps };
        });
      }
    },
    [isPlaying, selectedStep]
  );

  const handleNoteOff = useCallback((note: number) => {
    setActiveNotes((prev) => {
      const next = new Set(prev);
      next.delete(note);
      return next;
    });
    heldNotesRef.current.delete(note);
    if (paramsRef.current.voiceMode !== 3 || !isPlayingRef.current) {
      synthEngine.noteOff(note);
    }
  }, []);

  // Physical computer keyboard playing
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'ArrowLeft' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        setBaseOctave((o) => Math.max(1, o - 1));
        return;
      }
      if (e.code === 'ArrowRight' || e.code === 'NumpadAdd') {
        e.preventDefault();
        setBaseOctave((o) => Math.min(5, o + 1));
        return;
      }
      const semi = KEY_TO_SEMI[e.code];
      if (semi !== undefined) {
        const midi = (baseOctave + 1) * 12 + semi;
        qwertyHeldRef.current.set(e.code, midi);
        handleNoteOn(midi, 0.86);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      const midi = qwertyHeldRef.current.get(e.code);
      if (midi !== undefined) {
        qwertyHeldRef.current.delete(e.code);
        handleNoteOff(midi);
      }
    };
    const onBlur = () => {
      qwertyHeldRef.current.clear();
      heldNotesRef.current.clear();
      setActiveNotes(new Set());
      synthEngine.allNotesOff();
    };
    const onPanicKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        qwertyHeldRef.current.clear();
        heldNotesRef.current.clear();
        setActiveNotes(new Set());
        synthEngine.panic();
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keydown', onPanicKey);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keydown', onPanicKey);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [baseOctave, handleNoteOn, handleNoteOff]);

  // Real-time 16-step Polyphonic Sequencer + 4-Lane Motion Sequence + Arpeggiator
  useEffect(() => {
    if (!isPlaying) return;
    let cancelled = false;
    let timerId = 0;

    const tick = () => {
      if (cancelled) return;
      const seq = seqRef.current;
      const p = paramsRef.current;
      const len = Math.max(1, Math.min(16, seq.length));
      const idx = stepRef.current % len;
      setCurrentStep(idx);

      // Compute step duration in ms from BPM & resolution
      const beatMs = 60000 / Math.max(40, p.tempo);
      const baseMs =
        seq.resolution === 0
          ? beatMs / 2
          : seq.resolution === 2
          ? beatMs / 6
          : seq.resolution === 3
          ? beatMs / 8
          : beatMs / 4;
      const swingFactor = idx % 2 === 0 ? 1 + seq.swing : 1 - seq.swing;
      const stepMs = Math.max(30, baseMs * swingFactor);

      // Apply Motion Sequence lanes to real DSP params & visible knobs
      seq.motionLanes.forEach((lane) => {
        if (!lane.enabled || !lane.paramKey) return;
        const norm = lane.values[idx];
        if (norm === null || norm === undefined) return;
        const k = lane.paramKey;
        const realVal =
          k === 'egInt'
            ? norm * 2 - 1
            : k === 'vco1Pitch' || k === 'vco2Pitch'
            ? norm * 2400 - 1200
            : norm;
        handleParamChange(k, realVal as SynthParams[typeof k], true);
      });

      // Trigger Arpeggiator when in ARP/LATCH mode with held notes
      if (p.voiceMode === 3 && heldNotesRef.current.size > 0) {
        const sorted = Array.from(heldNotesRef.current).sort((a, b) => a - b);
        const note = sorted[arpIndexRef.current % sorted.length];
        arpIndexRef.current++;
        synthEngine.noteOn(note, 0.85, p);
        window.setTimeout(() => synthEngine.noteOff(note), stepMs * 0.62);
      } else {
        // Trigger polyphonic sequencer step
        const st = seq.steps[idx];
        if (st && st.active && st.notes.length > 0) {
          const gateMs = Math.max(25, stepMs * st.gate);
          st.notes.forEach((n) => synthEngine.noteOn(n, st.velocity, p));
          window.setTimeout(() => {
            st.notes.forEach((n) => synthEngine.noteOff(n));
          }, gateMs);
        }
      }

      stepRef.current = (idx + 1) % len;
      timerId = window.setTimeout(tick, stepMs);
    };

    tick();
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      synthEngine.allNotesOff();
    };
  }, [isPlaying, handleParamChange]);

  const applyPreset = useCallback((preset: MiniloguePreset) => {
    const cloned = clonePreset(preset);
    setActivePreset(cloned);
    setParams(cloned.params);
    setSequencer(cloned.sequencer);
    abBufferRef.current = { A: { ...cloned.params }, B: { ...cloned.params } };
    setAbSlot('A');
    stepRef.current = 0;
    setCurrentStep(0);
    synthEngine.allNotesOff();
    synthEngine.pushAllParams(cloned.params);
  }, []);

  const cyclePreset = (dir: -1 | 1) => {
    const idx = allPresets.findIndex((p) => p.id === activePreset.id);
    const nextIdx = (idx + dir + allPresets.length) % allPresets.length;
    applyPreset(allPresets[nextIdx]);
  };

  const handleSaveUserPreset = (name: string, category: PresetCategory) => {
    const nextSlot = 201 + userPresets.length;
    const newPreset: MiniloguePreset = {
      formatVersion: 1,
      id: `user-${Date.now()}`,
      slot: nextSlot,
      name,
      category,
      isFactory: false,
      favorite: false,
      params: { ...params },
      sequencer: clonePreset({ ...activePreset, sequencer }).sequencer,
    };
    const nextList = [...userPresets, newPreset];
    setUserPresets(nextList);
    saveUserPresets(nextList);
    setActivePreset(newPreset);
  };

  const handleDeleteUserPreset = (id: string) => {
    const nextList = userPresets.filter((p) => p.id !== id);
    setUserPresets(nextList);
    saveUserPresets(nextList);
  };

  const handleToggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      saveFavoriteIds(next);
      return next;
    });
  };

  const handleToggleAB = () => {
    const nextSlot = abSlot === 'A' ? 'B' : 'A';
    abBufferRef.current[abSlot] = { ...params };
    const loaded = { ...abBufferRef.current[nextSlot] };
    setAbSlot(nextSlot);
    setParams(loaded);
    synthEngine.pushAllParams(loaded);
  };

  const handleExportCurrent = () => {
    const json = exportPresetJson({
      ...activePreset,
      params,
      sequencer,
    });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activePreset.name.replace(/\s+/g, '_').toLowerCase()}.xdpreset.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (file: File) => {
    const text = await file.text();
    const imported = importPresetJson(text, 201 + userPresets.length);
    if (!imported) return;
    const nextList = [...userPresets, imported];
    setUserPresets(nextList);
    saveUserPresets(nextList);
    applyPreset(imported);
  };

  const motionParamKeys = useMemo(() => {
    const s = new Set<ParamKey>();
    sequencer.motionLanes.forEach((l) => {
      if (l.enabled && l.paramKey) s.add(l.paramKey);
    });
    return s;
  }, [sequencer.motionLanes]);

  return (
    <div className="min-h-screen md:h-dvh md:overflow-hidden bg-[#0b0c0f] text-[#e6e8ed] flex flex-col">
      {/* Slim 3-zone top utility bar */}
      <header className="w-full border-b border-[#1c1f27] bg-[#0f1014]/95 px-3 py-1.5 sm:px-5 sm:py-0 min-h-[42px] h-auto flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-1 sm:gap-4 shrink-0">
        <div className="order-1 flex items-center gap-3 min-w-0 flex-1 sm:flex-none">
          <span className="xd-section-label text-[17px] tracking-[0.14em] text-[#f2f4f8] whitespace-nowrap shrink-0">
            MILOGUE XD
          </span>
        </div>

        <nav className="order-3 sm:order-2 w-full sm:w-auto flex items-center justify-between sm:justify-center gap-1 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setPresetsOpen(true)}
            className="px-2.5 py-1 rounded-[3px] text-[11px] font-medium text-[#c9d0dc] hover:text-white hover:bg-[#1b1e26] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <FolderOpen size={13} /> Programas
          </button>
          <button
            type="button"
            onClick={() => setMidiOpen(true)}
            className="px-2.5 py-1 rounded-[3px] text-[11px] font-medium text-[#c9d0dc] hover:text-white hover:bg-[#1b1e26] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal size={13} /> MIDI y Afinación
          </button>
          <PWAInstallButton />
        </nav>

        <div className="order-2 sm:order-3 flex items-center shrink-0">
          <button
            type="button"
            onClick={handleStartAudio}
            className={`px-2.5 py-1 rounded-[3px] text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
              audioReady
                ? 'bg-[#1c2128] border border-[#323846] text-[#d6dce6]'
                : 'bg-[#d94d2c] hover:bg-[#e85c3b] text-white'
            }`}
          >
            <Power size={13} />
            {audioReady ? 'Audio activo' : 'Activar audio'}
          </button>
        </div>
      </header>

      {/* Main Hardware Instrument Viewport */}
      <main className="flex-1 flex flex-col justify-center py-1.5 md:py-1 overflow-y-auto md:overflow-hidden">
        <MiniloguePanel
          params={params}
          presetSlot={activePreset.slot}
          presetName={activePreset.name}
          activeVoices={activeVoices}
          activeNotes={activeNotes}
          audioReady={audioReady}
          readout={readout}
          baseOctave={baseOctave}
          sequencer={sequencer}
          currentStep={currentStep}
          selectedStep={selectedStep}
          isPlaying={isPlaying}
          isRecording={isRecording}
          motionEditMode={motionEditMode}
          motionParamKeys={motionParamKeys}
          onStartAudio={handleStartAudio}
          onParamChange={handleParamChange}
          onPrevPreset={() => cyclePreset(-1)}
          onNextPreset={() => cyclePreset(1)}
          onOpenPresets={() => setPresetsOpen(true)}
          onNoteOn={handleNoteOn}
          onNoteOff={handleNoteOff}
          onOctaveDown={() => setBaseOctave((o) => Math.max(1, o - 1))}
          onOctaveUp={() => setBaseOctave((o) => Math.min(5, o + 1))}
          onJoystickChange={(x, y) => {
            handleParamChange('pitchBend', x, true);
            handleParamChange('joystickY', y, true);
          }}
          onSelectStep={(idx) => setSelectedStep(idx)}
          onToggleStep={(idx) => {
            setSequencer((prev) => ({
              ...prev,
              steps: prev.steps.map((s, i) =>
                i === idx
                  ? {
                      ...s,
                      active: !s.active,
                      notes: !s.active && s.notes.length === 0 ? [60] : s.notes,
                    }
                  : s
              ),
            }));
          }}
          onPlayToggle={async () => {
            if (!audioReady) await handleStartAudio();
            stepRef.current = 0;
            setIsPlaying((p) => !p);
          }}
          onRecToggle={() => setIsRecording((r) => !r)}
          onRestStep={() => {
            setSequencer((prev) => ({
              ...prev,
              steps: prev.steps.map((s, i) => (i === selectedStep ? { ...s, active: false, notes: [] } : s)),
            }));
          }}
          onMotionToggle={() => setMotionEditMode((m) => !m)}
          onClearSeq={() => setSequencer(createEmptySequencer())}
          onUpdateSeqMeta={(patch) => setSequencer((prev) => ({ ...prev, ...patch }))}
          onToggleMotionLane={(li) => {
            setSequencer((prev) => ({
              ...prev,
              motionLanes: prev.motionLanes.map((l, i) => (i === li ? { ...l, enabled: !l.enabled } : l)),
            }));
          }}
          onToggleMotionSmooth={(li) => {
            setSequencer((prev) => ({
              ...prev,
              motionLanes: prev.motionLanes.map((l, i) => (i === li ? { ...l, smooth: !l.smooth } : l)),
            }));
          }}
          onClearMotionLane={(li) => {
            setSequencer((prev) => ({
              ...prev,
              motionLanes: prev.motionLanes.map((l, i) =>
                i === li ? { paramKey: null, enabled: false, smooth: true, values: Array(16).fill(null) } : l
              ),
            }));
          }}
          onUpdateStepGate={(si, gate) => {
            setSequencer((prev) => ({
              ...prev,
              steps: prev.steps.map((s, i) => (i === si ? { ...s, gate } : s)),
            }));
          }}
          onUpdateStepVel={(si, velocity) => {
            setSequencer((prev) => ({
              ...prev,
              steps: prev.steps.map((s, i) => (i === si ? { ...s, velocity } : s)),
            }));
          }}
        />
      </main>

      {/* Preset Library Drawer */}
      <PresetDrawer
        open={presetsOpen}
        onClose={() => setPresetsOpen(false)}
        presets={allPresets}
        activePresetId={activePreset.id}
        favorites={favorites}
        abSlot={abSlot}
        onSelectPreset={(p) => {
          applyPreset(p);
          setPresetsOpen(false);
        }}
        onSaveCurrent={handleSaveUserPreset}
        onDeleteUserPreset={handleDeleteUserPreset}
        onToggleFavorite={handleToggleFavorite}
        onToggleAB={handleToggleAB}
        onInitProgram={() => {
          const init = clonePreset(FACTORY_PRESETS[FACTORY_PRESETS.length - 1]);
          init.params = { ...DEFAULT_PARAMS, ...init.params };
          applyPreset(init);
        }}
        onExportCurrent={handleExportCurrent}
        onImportFile={handleImportFile}
      />

      {/* MIDI, Microtuning & Architecture Settings Drawer */}
      <MidiSettingsDrawer
        open={midiOpen}
        onClose={() => setMidiOpen(false)}
        params={params}
        sampleRate={synthEngine.getSampleRate()}
        midiDevices={midiDevices}
        selectedMidiId={selectedMidiId}
        midiStatus={midiStatus}
        onRequestMidi={async () => {
          await handleStartAudio();
          const list = await synthEngine.initWebMidi();
          setMidiDevices(list);
          setMidiStatus(
            list.length > 0
              ? `${list.length} controlador(es) MIDI conectado(s).`
              : 'No se detectaron dispositivos MIDI (o el navegador no admite Web MIDI).'
          );
        }}
        onSelectMidiDevice={(id) => {
          setSelectedMidiId(id);
          synthEngine.setSelectedMidiDevice(id);
        }}
        onParamChange={(k, v) => handleParamChange(k, v)}
      />

      <OfflineIndicator />
    </div>
  );
}
