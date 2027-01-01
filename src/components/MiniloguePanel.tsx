import React, { useState } from 'react';
import {
  DELAY_SUBTYPES,
  DRIVE_LABELS,
  EG_TARGET_NAMES,
  KEYTRACK_LABELS,
  LFO_MODE_NAMES,
  LFO_TARGET_NAMES,
  MOD_FX_FAMILIES,
  MOD_FX_SUBTYPES,
  MULTI_MODE_NAMES,
  OCTAVE_LABELS,
  REVERB_SUBTYPES,
  VOICE_MODE_NAMES,
  WAVE_NAMES,
} from '../synth/params';
import type { ActiveParamReadout, ParamKey, SequencerState, SynthParams } from '../synth/types';
import { Joystick } from './Joystick';
import { Keyboard } from './Keyboard';
import { Knob } from './Knob';
import { MultiDisplay } from './MultiDisplay';
import { OledDisplay } from './OledDisplay';
import { SequencerStrip } from './SequencerStrip';
import { ToggleSwitch } from './ToggleSwitch';

interface MiniloguePanelProps {
  params: SynthParams;
  presetSlot: number;
  presetName: string;
  activeVoices: boolean[];
  activeNotes: Set<number>;
  audioReady: boolean;
  readout: ActiveParamReadout | null;
  baseOctave: number;
  sequencer: SequencerState;
  currentStep: number;
  selectedStep: number;
  isPlaying: boolean;
  isRecording: boolean;
  motionEditMode: boolean;
  motionParamKeys: Set<ParamKey>;
  onStartAudio: () => void;
  onParamChange: <K extends ParamKey>(key: K, value: SynthParams[K]) => void;
  onPrevPreset: () => void;
  onNextPreset: () => void;
  onOpenPresets: () => void;
  onNoteOn: (note: number, vel: number) => void;
  onNoteOff: (note: number) => void;
  onOctaveDown: () => void;
  onOctaveUp: () => void;
  onJoystickChange: (x: number, y: number) => void;
  onSelectStep: (idx: number) => void;
  onToggleStep: (idx: number) => void;
  onPlayToggle: () => void;
  onRecToggle: () => void;
  onRestStep: () => void;
  onMotionToggle: () => void;
  onClearSeq: () => void;
  onUpdateSeqMeta: (patch: Partial<SequencerState>) => void;
  onToggleMotionLane: (laneIdx: number) => void;
  onToggleMotionSmooth: (laneIdx: number) => void;
  onClearMotionLane: (laneIdx: number) => void;
  onUpdateStepGate: (stepIdx: number, gate: number) => void;
  onUpdateStepVel: (stepIdx: number, vel: number) => void;
}

type MobileSection = 'osc' | 'filter' | 'fx' | 'seq';

const SectionFrame: React.FC<{ title: string; className?: string; children: React.ReactNode }> = ({
  title,
  className = '',
  children,
}) => (
  <div className={`relative flex flex-col px-2 pt-1.5 pb-1.5 border-t border-r border-white/[0.11] ${className}`}>
    <span className="xd-section-label text-[9.5px] text-[#e6eaf2]/90 tracking-[0.14em] mb-1 whitespace-nowrap">
      {title}
    </span>
    {children}
  </div>
);

export const MiniloguePanel: React.FC<MiniloguePanelProps> = (props) => {
  const { params, motionParamKeys, onParamChange } = props;
  const [mobileTab, setMobileTab] = useState<MobileSection>('osc');

  const multiMax = params.multiMode === 0 ? 4 : 16;
  const modSubs = MOD_FX_SUBTYPES[params.modFxFamily] ?? MOD_FX_SUBTYPES[0];
  const isMotion = (k: ParamKey) => motionParamKeys.has(k);

  const cycleMultiType = (dir: -1 | 1) => {
    const next = (Math.round(params.multiType) + dir + multiMax) % multiMax;
    onParamChange('multiType', next);
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-2 sm:px-3 pb-2 md:pb-1">
      {/* Main Hardware Enclosure with authentic rear oak wood rail & matte black aluminum face */}
      <div className="rounded-[6px] overflow-hidden border border-[#2a2d36] shadow-[0_18px_46px_rgba(0,0,0,0.75)]">
        {/* Authentic rear dark oak wood accent lip */}
        <div className="xd-wood-trim h-[7px] w-full border-b border-black/60" />

        {/* Mobile-only section selector (keeps 100% of controls accessible without hiding any feature) */}
        <div className="md:hidden grid grid-cols-4 bg-[#101216] border-b border-[#252932]">
          {([
            ['osc', 'VCO / Multi'],
            ['filter', 'Filtro / EG'],
            ['fx', 'Efectos'],
            ['seq', 'Sec. / Prog'],
          ] as [MobileSection, string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMobileTab(id)}
              className={`min-h-[44px] py-2.5 text-[10.5px] xd-silkscreen cursor-pointer border-b-2 transition ${
                mobileTab === id
                  ? 'border-[#e05232] text-white bg-[#1a1c23]'
                  : 'border-transparent text-[#858e9f]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Matte brushed black aluminum front panel */}
        <div className="xd-panel-surface w-full">
          {/* UPPER ROW: MASTER + PROGRAM/OLED | VCO 1 | VCO 2 | MULTI ENGINE */}
          <div className="grid grid-cols-1 md:grid-cols-12 border-b border-white/[0.08]">
            {/* MASTER & PROGRAM / OLED */}
            <SectionFrame
              title="MASTER · VOICE"
              className={`md:col-span-3 ${mobileTab !== 'osc' && mobileTab !== 'seq' ? 'hidden md:flex' : ''}`}
            >
              <div className="flex h-full flex-col justify-center gap-3">
                <div className="flex items-end justify-between gap-2 flex-wrap">
                  <Knob
                    label="MASTER"
                    value={params.masterLevel}
                    defaultValue={0.78}
                    size="md"
                    motionActive={isMotion('masterLevel')}
                    onChange={(v) => onParamChange('masterLevel', v)}
                  />
                  <Knob
                    label="TEMPO"
                    value={params.tempo}
                    min={56}
                    max={240}
                    step={1}
                    defaultValue={120}
                    size="sm"
                    onChange={(v) => onParamChange('tempo', v)}
                  />
                  <Knob
                    label="PORTA"
                    value={params.portamento}
                    defaultValue={0}
                    size="sm"
                    motionActive={isMotion('portamento')}
                    onChange={(v) => onParamChange('portamento', v)}
                  />
                  <Knob
                    label="DEPTH"
                    subLabel="MODE"
                    value={params.voiceModeDepth}
                    defaultValue={0.25}
                    size="sm"
                    motionActive={isMotion('voiceModeDepth')}
                    onChange={(v) => onParamChange('voiceModeDepth', v)}
                  />
                  <ToggleSwitch
                    label="VOICE"
                    options={VOICE_MODE_NAMES}
                    value={params.voiceMode}
                    compact
                    onChange={(v) => onParamChange('voiceMode', v)}
                  />
                </div>
              </div>
            </SectionFrame>

            {/* VCO 1 */}
            <SectionFrame
              title="VCO 1"
              className={`md:col-span-2 ${mobileTab !== 'osc' ? 'hidden md:flex' : ''}`}
            >
              <div className="flex items-center justify-around gap-2 mb-2">
                <ToggleSwitch
                  label="WAVE"
                  options={WAVE_NAMES}
                  value={params.vco1Wave}
                  onChange={(v) => onParamChange('vco1Wave', v)}
                />
                <ToggleSwitch
                  label="OCTAVE"
                  options={OCTAVE_LABELS}
                  value={params.vco1Octave}
                  compact
                  onChange={(v) => onParamChange('vco1Octave', v)}
                />
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => onParamChange('vco1Sync', params.vco1Sync > 0.5 ? 0 : 1)}
                    className={`px-2.5 py-1 rounded-[2px] border text-[9px] xd-silkscreen cursor-pointer transition flex items-center gap-1.5 ${
                      params.vco1Sync > 0.5
                        ? 'bg-[#2c1914] border-[#e85535] text-white'
                        : 'bg-[#191b22] border-[#313540] text-[#8d96a6]'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${params.vco1Sync > 0.5 ? 'bg-[#ff5c38]' : 'bg-[#3f4552]'}`} />
                    SYNC
                  </button>
                  <button
                    type="button"
                    onClick={() => onParamChange('vco1Ring', params.vco1Ring > 0.5 ? 0 : 1)}
                    className={`px-2.5 py-1 rounded-[2px] border text-[9px] xd-silkscreen cursor-pointer transition flex items-center gap-1.5 ${
                      params.vco1Ring > 0.5
                        ? 'bg-[#2c1914] border-[#e85535] text-white'
                        : 'bg-[#191b22] border-[#313540] text-[#8d96a6]'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${params.vco1Ring > 0.5 ? 'bg-[#ff5c38]' : 'bg-[#3f4552]'}`} />
                    RING
                  </button>
                </div>
              </div>
              <div className="flex items-end justify-around gap-2 mt-auto">
                <Knob
                  label="PITCH"
                  value={params.vco1Pitch}
                  min={-1200}
                  max={1200}
                  defaultValue={0}
                  bipolar
                  size="md"
                  motionActive={isMotion('vco1Pitch')}
                  onChange={(v) => onParamChange('vco1Pitch', v)}
                />
                <Knob
                  label="SHAPE"
                  value={params.vco1Shape}
                  defaultValue={0}
                  size="md"
                  motionActive={isMotion('vco1Shape')}
                  onChange={(v) => onParamChange('vco1Shape', v)}
                />
              </div>
            </SectionFrame>

            {/* VCO 2 */}
            <SectionFrame
              title="VCO 2"
              className={`md:col-span-2 ${mobileTab !== 'osc' ? 'hidden md:flex' : ''}`}
            >
              <div className="flex items-center justify-around gap-2 mb-2">
                <ToggleSwitch
                  label="WAVE"
                  options={WAVE_NAMES}
                  value={params.vco2Wave}
                  onChange={(v) => onParamChange('vco2Wave', v)}
                />
                <ToggleSwitch
                  label="OCTAVE"
                  options={OCTAVE_LABELS}
                  value={params.vco2Octave}
                  compact
                  onChange={(v) => onParamChange('vco2Octave', v)}
                />
                <Knob
                  label="CROSS"
                  subLabel="MOD"
                  value={params.crossModDepth}
                  defaultValue={0}
                  size="sm"
                  motionActive={isMotion('crossModDepth')}
                  onChange={(v) => onParamChange('crossModDepth', v)}
                />
              </div>
              <div className="flex items-end justify-around gap-2 mt-auto">
                <Knob
                  label="PITCH"
                  value={params.vco2Pitch}
                  min={-1200}
                  max={1200}
                  defaultValue={0}
                  bipolar
                  size="md"
                  motionActive={isMotion('vco2Pitch')}
                  onChange={(v) => onParamChange('vco2Pitch', v)}
                />
                <Knob
                  label="SHAPE"
                  value={params.vco2Shape}
                  defaultValue={0}
                  size="md"
                  motionActive={isMotion('vco2Shape')}
                  onChange={(v) => onParamChange('vco2Shape', v)}
                />
              </div>
            </SectionFrame>

            {/* MULTI ENGINE */}
            <SectionFrame
              title="MULTI ENGINE"
              className={`md:col-span-2 ${mobileTab !== 'osc' ? 'hidden md:flex' : ''}`}
            >
              <div className="flex flex-col items-center gap-2.5 h-full justify-between">
                <MultiDisplay
                  mode={params.multiMode}
                  type={params.multiType}
                  shape={params.multiShape}
                  onPrev={() => cycleMultiType(-1)}
                  onNext={() => cycleMultiType(1)}
                />
                <div className="flex items-center justify-around w-full gap-1">
                  <ToggleSwitch
                    label="MODE"
                    options={MULTI_MODE_NAMES}
                    value={params.multiMode}
                    compact
                    onChange={(v) => {
                      onParamChange('multiMode', v);
                      onParamChange('multiType', 0);
                    }}
                  />
                  <Knob
                    label="SHAPE"
                    value={params.multiShape}
                    defaultValue={0.35}
                    size="md"
                    motionActive={isMotion('multiShape')}
                    onChange={(v) => onParamChange('multiShape', v)}
                  />
                </div>
              </div>
            </SectionFrame>

            {/* PROGRAM DISPLAY */}
            <SectionFrame
              title="PROGRAM · VALUE"
              className={`md:col-span-3 border-r-0 ${mobileTab !== 'osc' && mobileTab !== 'seq' ? 'hidden md:flex' : ''}`}
            >
              <div className="flex h-full items-center gap-2">
                <div className="flex-1 min-w-0">
                  <OledDisplay
                    presetSlot={props.presetSlot}
                    presetName={props.presetName}
                    voiceMode={params.voiceMode}
                    tempo={params.tempo}
                    activeVoices={props.activeVoices}
                    audioReady={props.audioReady}
                    readout={props.readout}
                    onStartAudio={props.onStartAudio}
                  />
                </div>
                <div className="flex w-[64px] shrink-0 flex-col gap-1">
                  <button
                    type="button"
                    onClick={props.onOpenPresets}
                    className="w-full py-1.5 rounded-[2px] bg-[#21242c] border border-[#3a3f4b] text-[9.5px] xd-silkscreen text-[#eef1f6] hover:bg-[#2c303b] cursor-pointer"
                  >
                    LIST
                  </button>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={props.onPrevPreset}
                      className="flex-1 py-1.5 rounded-[2px] bg-[#1b1e25] border border-[#323642] text-[10px] xd-mono text-[#d4d9e3] hover:bg-[#272b35] cursor-pointer"
                      aria-label="Programa anterior"
                    >
                      ◀
                    </button>
                    <button
                      type="button"
                      onClick={props.onNextPreset}
                      className="flex-1 py-1.5 rounded-[2px] bg-[#1b1e25] border border-[#323642] text-[10px] xd-mono text-[#d4d9e3] hover:bg-[#272b35] cursor-pointer"
                      aria-label="Programa siguiente"
                    >
                      ▶
                    </button>
                  </div>
                </div>
              </div>
            </SectionFrame>
          </div>

          {/* MIDDLE ROW: MIXER | FILTER | AMP EG | EG | LFO | EFFECTS */}
          <div className="grid grid-cols-1 md:grid-cols-12 border-b border-white/[0.08]">
            {/* MIXER */}
            <SectionFrame
              title="MIXER"
              className={`md:col-span-2 ${mobileTab !== 'filter' ? 'hidden md:flex' : ''}`}
            >
              <div className="flex items-center justify-around gap-1 my-auto">
                <Knob
                  label="VCO 1"
                  value={params.mixVco1}
                  defaultValue={0.85}
                  size="sm"
                  motionActive={isMotion('mixVco1')}
                  onChange={(v) => onParamChange('mixVco1', v)}
                />
                <Knob
                  label="VCO 2"
                  value={params.mixVco2}
                  defaultValue={0.62}
                  size="sm"
                  motionActive={isMotion('mixVco2')}
                  onChange={(v) => onParamChange('mixVco2', v)}
                />
                <Knob
                  label="MULTI"
                  value={params.mixMulti}
                  defaultValue={0.18}
                  size="sm"
                  motionActive={isMotion('mixMulti')}
                  onChange={(v) => onParamChange('mixMulti', v)}
                />
              </div>
            </SectionFrame>

            {/* FILTER (hero oversized CUTOFF knob) */}
            <SectionFrame
              title="FILTER"
              className={`md:col-span-2 ${mobileTab !== 'filter' ? 'hidden md:flex' : ''}`}
            >
              <div className="flex items-center justify-around gap-1">
                <Knob
                  label="CUTOFF"
                  value={params.cutoff}
                  defaultValue={0.62}
                  size="lg"
                  motionActive={isMotion('cutoff')}
                  onChange={(v) => onParamChange('cutoff', v)}
                />
                <Knob
                  label="RESO"
                  value={params.resonance}
                  defaultValue={0.22}
                  size="md"
                  motionActive={isMotion('resonance')}
                  onChange={(v) => onParamChange('resonance', v)}
                />
              </div>
              <div className="flex items-center justify-around gap-2 mt-2">
                <ToggleSwitch
                  label="DRIVE"
                  options={DRIVE_LABELS}
                  value={params.drive}
                  compact
                  onChange={(v) => onParamChange('drive', v)}
                />
                <ToggleSwitch
                  label="KEYTRK"
                  options={KEYTRACK_LABELS}
                  value={params.keyTrack}
                  compact
                  onChange={(v) => onParamChange('keyTrack', v)}
                />
              </div>
            </SectionFrame>

            {/* AMP EG */}
            <SectionFrame
              title="AMP EG"
              className={`md:col-span-2 ${mobileTab !== 'filter' ? 'hidden md:flex' : ''}`}
            >
              <div className="grid grid-cols-2 gap-x-1 gap-y-0.5 place-items-center my-auto">
                <Knob label="ATTACK" value={params.ampAttack} defaultValue={0.02} size="sm" motionActive={isMotion('ampAttack')} onChange={(v) => onParamChange('ampAttack', v)} />
                <Knob label="DECAY" value={params.ampDecay} defaultValue={0.42} size="sm" motionActive={isMotion('ampDecay')} onChange={(v) => onParamChange('ampDecay', v)} />
                <Knob label="SUSTAIN" value={params.ampSustain} defaultValue={0.72} size="sm" motionActive={isMotion('ampSustain')} onChange={(v) => onParamChange('ampSustain', v)} />
                <Knob label="RELEASE" value={params.ampRelease} defaultValue={0.32} size="sm" motionActive={isMotion('ampRelease')} onChange={(v) => onParamChange('ampRelease', v)} />
              </div>
            </SectionFrame>

            {/* EG MOD */}
            <SectionFrame
              title="EG"
              className={`md:col-span-2 ${mobileTab !== 'filter' ? 'hidden md:flex' : ''}`}
            >
              <div className="grid grid-cols-2 gap-x-1 gap-y-0.5 place-items-center my-auto">
                <Knob label="ATTACK" value={params.egAttack} defaultValue={0.01} size="sm" motionActive={isMotion('egAttack')} onChange={(v) => onParamChange('egAttack', v)} />
                <Knob label="DECAY" value={params.egDecay} defaultValue={0.38} size="sm" motionActive={isMotion('egDecay')} onChange={(v) => onParamChange('egDecay', v)} />
                <Knob label="EG INT" value={params.egInt} min={-1} max={1} defaultValue={0.4} bipolar size="sm" motionActive={isMotion('egInt')} onChange={(v) => onParamChange('egInt', v)} />
                <ToggleSwitch label="TARGET" options={EG_TARGET_NAMES} value={params.egTarget} compact onChange={(v) => onParamChange('egTarget', v)} />
              </div>
            </SectionFrame>

            {/* LFO */}
            <SectionFrame
              title="LFO"
              className={`md:col-span-2 ${mobileTab !== 'filter' ? 'hidden md:flex' : ''}`}
            >
              <div className="flex items-center justify-around gap-1 mb-2">
                <ToggleSwitch label="WAVE" options={WAVE_NAMES} value={params.lfoWave} compact onChange={(v) => onParamChange('lfoWave', v)} />
                <ToggleSwitch label="MODE" options={LFO_MODE_NAMES} value={params.lfoMode} compact onChange={(v) => onParamChange('lfoMode', v)} />
                <ToggleSwitch label="TGT" options={LFO_TARGET_NAMES} value={params.lfoTarget} compact onChange={(v) => onParamChange('lfoTarget', v)} />
              </div>
              <div className="flex items-end justify-around gap-1 mt-auto">
                <Knob label="RATE" value={params.lfoRate} defaultValue={0.34} size="sm" motionActive={isMotion('lfoRate')} onChange={(v) => onParamChange('lfoRate', v)} />
                <Knob label="INT" value={params.lfoInt} min={-1} max={1} defaultValue={0} bipolar size="sm" motionActive={isMotion('lfoInt')} onChange={(v) => onParamChange('lfoInt', v)} />
              </div>
            </SectionFrame>

            {/* STEREO EFFECTS: MOD · DELAY · REVERB */}
            <SectionFrame
              title="EFFECTS"
              className={`md:col-span-2 border-r-0 ${mobileTab !== 'fx' ? 'hidden md:flex' : ''}`}
            >
              <div className="flex flex-col gap-1 text-[9px] xd-mono">
                {/* MOD FX */}
                <div className="flex flex-col gap-0.5 pb-1 border-b border-white/[0.07]">
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => onParamChange('modFxOn', params.modFxOn > 0.5 ? 0 : 1)}
                      className={`px-1.5 py-0.5 rounded-[2px] border text-[8.5px] xd-silkscreen cursor-pointer ${
                        params.modFxOn > 0.5
                          ? 'bg-[#2c1914] border-[#e85535] text-white'
                          : 'bg-[#171920] border-[#2e323d] text-[#788090]'
                      }`}
                    >
                      MOD {params.modFxOn > 0.5 ? 'ON' : 'OFF'}
                    </button>
                    <select
                      value={params.modFxFamily}
                      onChange={(e) => {
                        onParamChange('modFxFamily', Number(e.target.value));
                        onParamChange('modFxSubType', 0);
                      }}
                      className="bg-[#0e1014] border border-[#2d313d] rounded-[2px] px-1 py-0.5 text-[9px] text-[#dce1ea] outline-none"
                    >
                      {MOD_FX_FAMILIES.map((f, i) => <option key={f} value={i}>{f}</option>)}
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <select
                      value={params.modFxSubType}
                      onChange={(e) => onParamChange('modFxSubType', Number(e.target.value))}
                      className="flex-1 bg-[#0e1014] border border-[#2d313d] rounded-[2px] px-1 py-0.5 text-[9px] text-[#aeb6c6] outline-none"
                    >
                      {modSubs.map((s, i) => <option key={s} value={i}>{s}</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-3 gap-1 pt-0.5">
                    <label className="flex flex-col text-[8px] text-[#838b9b]">
                      <span>TIME</span>
                      <input type="range" min={0} max={1} step={0.01} value={params.modFxTime} onChange={(e) => onParamChange('modFxTime', Number(e.target.value))} className="accent-[#e05232] w-full" />
                    </label>
                    <label className="flex flex-col text-[8px] text-[#838b9b]">
                      <span>DPTH</span>
                      <input type="range" min={0} max={1} step={0.01} value={params.modFxDepth} onChange={(e) => onParamChange('modFxDepth', Number(e.target.value))} className="accent-[#e05232] w-full" />
                    </label>
                    <label className="flex flex-col text-[8px] text-[#838b9b]">
                      <span>WET</span>
                      <input type="range" min={0} max={1} step={0.01} value={params.modFxWet} onChange={(e) => onParamChange('modFxWet', Number(e.target.value))} className="accent-[#e05232] w-full" />
                    </label>
                  </div>
                </div>

                {/* DELAY */}
                <div className="flex flex-col gap-0.5 pb-1 border-b border-white/[0.07]">
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => onParamChange('delayOn', params.delayOn > 0.5 ? 0 : 1)}
                      className={`px-1.5 py-0.5 rounded-[2px] border text-[8.5px] xd-silkscreen cursor-pointer ${
                        params.delayOn > 0.5
                          ? 'bg-[#2c1914] border-[#e85535] text-white'
                          : 'bg-[#171920] border-[#2e323d] text-[#788090]'
                      }`}
                    >
                      DLY {params.delayOn > 0.5 ? 'ON' : 'OFF'}
                    </button>
                    <select
                      value={params.delaySubType}
                      onChange={(e) => onParamChange('delaySubType', Number(e.target.value))}
                      className="bg-[#0e1014] border border-[#2d313d] rounded-[2px] px-1 py-0.5 text-[9px] text-[#dce1ea] outline-none"
                    >
                      {DELAY_SUBTYPES.map((s, i) => <option key={s} value={i}>{s}</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-3 gap-1 pt-0.5">
                    <label className="flex flex-col text-[8px] text-[#838b9b]">
                      <span>TIME</span>
                      <input type="range" min={0} max={1} step={0.01} value={params.delayTime} onChange={(e) => onParamChange('delayTime', Number(e.target.value))} className="accent-[#e05232] w-full" />
                    </label>
                    <label className="flex flex-col text-[8px] text-[#838b9b]">
                      <span>FDBK</span>
                      <input type="range" min={0} max={1} step={0.01} value={params.delayDepth} onChange={(e) => onParamChange('delayDepth', Number(e.target.value))} className="accent-[#e05232] w-full" />
                    </label>
                    <label className="flex flex-col text-[8px] text-[#838b9b]">
                      <span>WET</span>
                      <input type="range" min={0} max={1} step={0.01} value={params.delayWet} onChange={(e) => onParamChange('delayWet', Number(e.target.value))} className="accent-[#e05232] w-full" />
                    </label>
                  </div>
                </div>

                {/* REVERB */}
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => onParamChange('reverbOn', params.reverbOn > 0.5 ? 0 : 1)}
                      className={`px-1.5 py-0.5 rounded-[2px] border text-[8.5px] xd-silkscreen cursor-pointer ${
                        params.reverbOn > 0.5
                          ? 'bg-[#2c1914] border-[#e85535] text-white'
                          : 'bg-[#171920] border-[#2e323d] text-[#788090]'
                      }`}
                    >
                      REV {params.reverbOn > 0.5 ? 'ON' : 'OFF'}
                    </button>
                    <select
                      value={params.reverbSubType}
                      onChange={(e) => onParamChange('reverbSubType', Number(e.target.value))}
                      className="bg-[#0e1014] border border-[#2d313d] rounded-[2px] px-1 py-0.5 text-[9px] text-[#dce1ea] outline-none"
                    >
                      {REVERB_SUBTYPES.map((s, i) => <option key={s} value={i}>{s}</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-3 gap-1 pt-0.5">
                    <label className="flex flex-col text-[8px] text-[#838b9b]">
                      <span>TIME</span>
                      <input type="range" min={0} max={1} step={0.01} value={params.reverbTime} onChange={(e) => onParamChange('reverbTime', Number(e.target.value))} className="accent-[#e05232] w-full" />
                    </label>
                    <label className="flex flex-col text-[8px] text-[#838b9b]">
                      <span>DAMP</span>
                      <input type="range" min={0} max={1} step={0.01} value={params.reverbDepth} onChange={(e) => onParamChange('reverbDepth', Number(e.target.value))} className="accent-[#e05232] w-full" />
                    </label>
                    <label className="flex flex-col text-[8px] text-[#838b9b]">
                      <span>WET</span>
                      <input type="range" min={0} max={1} step={0.01} value={params.reverbWet} onChange={(e) => onParamChange('reverbWet', Number(e.target.value))} className="accent-[#e05232] w-full" />
                    </label>
                  </div>
                </div>
              </div>
            </SectionFrame>
          </div>

          {/* SEQUENCER ROW */}
          <div className={`px-2.5 py-1.5 border-b border-white/[0.08] bg-[#13151a]/80 ${mobileTab !== 'seq' ? 'hidden md:block' : ''}`}>
            <SequencerStrip
              sequencer={props.sequencer}
              currentStep={props.currentStep}
              selectedStep={props.selectedStep}
              isPlaying={props.isPlaying}
              isRecording={props.isRecording}
              motionEditMode={props.motionEditMode}
              onSelectStep={props.onSelectStep}
              onToggleStep={props.onToggleStep}
              onPlayToggle={props.onPlayToggle}
              onRecToggle={props.onRecToggle}
              onRestStep={props.onRestStep}
              onMotionToggle={props.onMotionToggle}
              onClearSeq={props.onClearSeq}
              onUpdateSeqMeta={props.onUpdateSeqMeta}
              onToggleMotionLane={props.onToggleMotionLane}
              onToggleMotionSmooth={props.onToggleMotionSmooth}
              onClearMotionLane={props.onClearMotionLane}
              onUpdateStepGate={props.onUpdateStepGate}
              onUpdateStepVel={props.onUpdateStepVel}
            />
          </div>

          {/* LOWER PERFORMANCE DECK: JOYSTICK + 37-KEY SLIM KEYBOARD */}
          <div className="bg-[#0e0f13] px-2 py-1.5 flex items-center gap-2">
            <div className="flex shrink-0 border-r border-white/[0.08] pr-2 h-[96px] sm:h-[106px] items-center">
              <Joystick
                xValue={params.pitchBend}
                yValue={params.joystickY}
                onChange={props.onJoystickChange}
              />
            </div>
            <div className="flex-1 min-w-0">
              <Keyboard
                baseOctave={props.baseOctave}
                activeNotes={props.activeNotes}
                onNoteOn={props.onNoteOn}
                onNoteOff={props.onNoteOff}
                onOctaveDown={props.onOctaveDown}
                onOctaveUp={props.onOctaveUp}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
