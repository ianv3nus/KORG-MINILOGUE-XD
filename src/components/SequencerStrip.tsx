import React from 'react';
import { midiNoteToName } from '../synth/params';
import type { SequencerState } from '../synth/types';

interface SequencerStripProps {
  sequencer: SequencerState;
  currentStep: number;
  selectedStep: number;
  isPlaying: boolean;
  isRecording: boolean;
  motionEditMode: boolean;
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

const RES_LABELS = ['1/8', '1/16', '1/16T', '1/32'];

export const SequencerStrip: React.FC<SequencerStripProps> = ({
  sequencer,
  currentStep,
  selectedStep,
  isPlaying,
  isRecording,
  motionEditMode,
  onSelectStep,
  onToggleStep,
  onPlayToggle,
  onRecToggle,
  onRestStep,
  onMotionToggle,
  onClearSeq,
  onUpdateSeqMeta,
  onToggleMotionLane,
  onToggleMotionSmooth,
  onClearMotionLane,
  onUpdateStepGate,
  onUpdateStepVel,
}) => {
  const step = sequencer.steps[selectedStep];

  return (
    <div className="relative flex flex-col gap-1.5 w-full select-none">
      {/* Main hardware transport + 16 step buttons row */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-2">
        {/* Transport buttons matching XD left side of sequencer */}
        <div className="flex items-center gap-1 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={onPlayToggle}
            className={`px-2.5 h-[30px] rounded-[3px] border xd-silkscreen text-[9.5px] font-semibold tracking-wider cursor-pointer transition whitespace-nowrap flex items-center gap-1.5 ${
              isPlaying
                ? 'bg-[#2a1714] border-[#e05232] text-[#ffdfd6] shadow-[0_0_10px_rgba(224,82,50,0.3)]'
                : 'bg-[#1c1e25] border-[#343944] text-[#cfd4de] hover:bg-[#252831]'
            }`}
          >
            <span className={`w-[5px] h-[5px] rounded-full ${isPlaying ? 'bg-[#ff5c38] shadow-[0_0_5px_#ff5c38]' : 'bg-[#484e5b]'}`} />
            {isPlaying ? 'STOP' : 'PLAY'}
          </button>

          <button
            type="button"
            onClick={onRecToggle}
            className={`px-2.5 h-[30px] rounded-[3px] border xd-silkscreen text-[9.5px] font-semibold tracking-wider cursor-pointer transition whitespace-nowrap flex items-center gap-1.5 ${
              isRecording
                ? 'bg-[#361313] border-[#f03e3e] text-[#ffe1e1] shadow-[0_0_10px_rgba(240,62,62,0.35)]'
                : 'bg-[#1c1e25] border-[#343944] text-[#cfd4de] hover:bg-[#252831]'
            }`}
            title="Activar grabación de notas y Motion Sequence"
          >
            <span className={`w-[5px] h-[5px] rounded-full ${isRecording ? 'bg-[#ff4242]' : 'bg-[#484e5b]'}`} />
            REC
          </button>

          <button
            type="button"
            onClick={onRestStep}
            className="px-2 h-[30px] rounded-[3px] bg-[#1c1e25] border border-[#343944] hover:bg-[#252831] xd-silkscreen text-[9px] text-[#c7cdd8] cursor-pointer whitespace-nowrap"
            title="Limpiar paso seleccionado (Rest)"
          >
            REST
          </button>

          <button
            type="button"
            onClick={onMotionToggle}
            className={`px-2 h-[30px] rounded-[3px] border xd-silkscreen text-[9px] cursor-pointer transition whitespace-nowrap ${
              motionEditMode
                ? 'bg-[#2a1f12] border-[#e89835] text-[#ffe8c2]'
                : 'bg-[#1c1e25] border-[#343944] text-[#c7cdd8] hover:bg-[#252831]'
            }`}
            title="Mostrar/editar las 4 pistas Motion Sequence"
          >
            MOTION
          </button>
        </div>

        {/* 16 Authentic Illuminated Step Buttons */}
        <div className="grid grid-cols-8 sm:grid-cols-16 gap-1 flex-1">
          {sequencer.steps.map((st, idx) => {
            const isOutOfLen = idx >= sequencer.length;
            const isPlayhead = isPlaying && currentStep === idx;
            const isSelected = selectedStep === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  onSelectStep(idx);
                  if (isSelected) onToggleStep(idx);
                }}
                onDoubleClick={() => onToggleStep(idx)}
                className={`relative h-[32px] sm:h-[30px] rounded-[2px] border flex flex-col items-center justify-between py-[3px] cursor-pointer transition outline-none focus-visible:ring-1 focus-visible:ring-[#ff6342] ${
                  isOutOfLen
                    ? 'bg-[#101115] border-[#20232a] opacity-40'
                    : isPlayhead
                    ? 'bg-[#2e201b] border-[#ff6b45] shadow-[0_0_8px_rgba(255,107,69,0.4)]'
                    : isSelected
                    ? 'bg-[#232630] border-[#8b96ab]'
                    : st.active
                    ? 'bg-[#1f2128] border-[#4d5361]'
                    : 'bg-[#15171c] border-[#2a2d36] hover:border-[#424754]'
                }`}
                title={`Paso ${idx + 1}${st.notes.length ? ` · ${st.notes.map(midiNoteToName).join(' ')}` : ' · vacío'} (clic para seleccionar, doble clic para activar/desactivar)`}
              >
                {/* Authentic horizontal LED slit at top of button */}
                <span
                  className={`w-[16px] h-[3px] rounded-full ${
                    isPlayhead
                      ? 'bg-[#ff9473] shadow-[0_0_6px_#ff5a36]'
                      : st.active
                      ? 'bg-[#e0482b] shadow-[0_0_4px_rgba(224,72,43,0.75)]'
                      : 'bg-[#2b2e38]'
                  }`}
                />
                <span className="xd-mono text-[9.5px] leading-none text-[#aeb6c4]">
                  {idx + 1}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact inline Sequencer & Step Inspector bar */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-1.5 border-t border-[#252831] text-[10px] xd-mono text-[#aeb5c3]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[#788090]">LEN</span>
            <select
              value={sequencer.length}
              onChange={(e) => onUpdateSeqMeta({ length: Number(e.target.value) })}
              className="bg-[#121418] border border-[#2d313b] rounded-[2px] px-1.5 py-0.5 text-[#e1e5ed] outline-none"
            >
              {Array.from({ length: 16 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[#788090]">RES</span>
            <select
              value={sequencer.resolution}
              onChange={(e) => onUpdateSeqMeta({ resolution: Number(e.target.value) })}
              className="bg-[#121418] border border-[#2d313b] rounded-[2px] px-1.5 py-0.5 text-[#e1e5ed] outline-none"
            >
              {RES_LABELS.map((l, i) => (
                <option key={l} value={i}>{l}</option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-1.5">
            <span className="text-[#788090]">SWING</span>
            <input
              type="range"
              min={-0.3}
              max={0.3}
              step={0.01}
              value={sequencer.swing}
              onChange={(e) => onUpdateSeqMeta({ swing: Number(e.target.value) })}
              className="w-[62px] accent-[#e05232]"
            />
            <span className="w-[34px] text-right">{Math.round(sequencer.swing * 100)}%</span>
          </label>
        </div>

        {/* Selected Step Poly Note & Gate/Velocity */}
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[#d6dbe5]">
            P{String(selectedStep + 1).padStart(2, '0')}:{' '}
            <strong className="text-[#ff8f70] font-medium">
              {step?.notes.length ? step.notes.map(midiNoteToName).join(' ') : '—'}
            </strong>
          </span>

          <label className="flex items-center gap-1">
            <span className="text-[#788090]">GATE</span>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={step?.gate ?? 0.65}
              onChange={(e) => onUpdateStepGate(selectedStep, Number(e.target.value))}
              className="w-[52px] accent-[#e05232]"
            />
          </label>

          <label className="flex items-center gap-1">
            <span className="text-[#788090]">VEL</span>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={step?.velocity ?? 0.85}
              onChange={(e) => onUpdateStepVel(selectedStep, Number(e.target.value))}
              className="w-[52px] accent-[#e05232]"
            />
          </label>

          <button
            type="button"
            onClick={onClearSeq}
            className="text-[9.5px] text-[#8d96a6] hover:text-[#ff7b5e] cursor-pointer underline-offset-2 hover:underline"
          >
            LIMPIAR
          </button>
        </div>
      </div>

      {/* Expandable 4-Lane Motion Sequence Automation Inspector (floats above sequencer on desktop) */}
      {motionEditMode && (
        <div className="md:absolute md:bottom-[calc(100%+6px)] md:left-0 md:right-0 md:z-30 md:bg-[#111318]/95 md:backdrop-blur-md md:p-2.5 md:rounded-[4px] md:border md:border-[#343946] md:shadow-2xl grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 pt-2 border-t border-[#252831]">
          {sequencer.motionLanes.map((lane, laneIdx) => (
            <div
              key={laneIdx}
              className="rounded-[3px] bg-[#111317] border border-[#2a2e38] p-2 flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between text-[9.5px] xd-mono">
                <span className="text-[#cfd5e0]">
                  M{laneIdx + 1}:{' '}
                  <strong className={lane.paramKey ? 'text-[#f09a3e]' : 'text-[#5b6270]'}>
                    {lane.paramKey ? lane.paramKey.toUpperCase() : 'VACÍA'}
                  </strong>
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onToggleMotionLane(laneIdx)}
                    className={`px-1.5 py-0.5 rounded-[2px] border text-[8.5px] cursor-pointer ${
                      lane.enabled
                        ? 'bg-[#2b2012] border-[#e89835] text-[#ffd79e]'
                        : 'bg-[#1a1c22] border-[#303440] text-[#7c8494]'
                    }`}
                  >
                    {lane.enabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleMotionSmooth(laneIdx)}
                    className={`px-1.5 py-0.5 rounded-[2px] border text-[8.5px] cursor-pointer ${
                      lane.smooth
                        ? 'bg-[#1c232d] border-[#6189bd] text-[#bdd7fa]'
                        : 'bg-[#1a1c22] border-[#303440] text-[#7c8494]'
                    }`}
                    title="Interpolación suave entre pasos"
                  >
                    SM
                  </button>
                  <button
                    type="button"
                    onClick={() => onClearMotionLane(laneIdx)}
                    className="px-1 text-[#788090] hover:text-[#ff785a] cursor-pointer"
                    title="Borrar pista Motion"
                  >
                    ×
                  </button>
                </div>
              </div>
              {/* 16-step mini automation bar graph */}
              <div className="flex items-end gap-[2px] h-[30px] bg-[#0c0d11] p-[2px] rounded-[2px]">
                {lane.values.map((v, si) => {
                  const pct = v === null ? 0 : Math.max(8, Math.min(100, Math.round(v * 100)));
                  const isNow = isPlaying && currentStep === si;
                  return (
                    <div
                      key={si}
                      className="flex-1 h-full flex items-end bg-[#181b22] rounded-[1px] overflow-hidden"
                    >
                      {v !== null && (
                        <div
                          style={{ height: `${pct}%` }}
                          className={`w-full ${
                            isNow ? 'bg-[#ffbe6b]' : lane.enabled ? 'bg-[#e07d32]' : 'bg-[#49505e]'
                          }`}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
