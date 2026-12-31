import React from 'react';
import { X } from 'lucide-react';
import type { MidiDeviceInfo } from '../synth/audioEngine';
import { JOY_TARGETS, MICROTUNING_NAMES, NOTE_NAMES } from '../synth/params';
import type { ParamKey, SynthParams } from '../synth/types';

interface MidiSettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  params: SynthParams;
  sampleRate: number;
  midiDevices: MidiDeviceInfo[];
  selectedMidiId: string;
  midiStatus: string;
  onRequestMidi: () => void;
  onSelectMidiDevice: (id: string) => void;
  onParamChange: <K extends ParamKey>(key: K, value: SynthParams[K]) => void;
}

export const MidiSettingsDrawer: React.FC<MidiSettingsDrawerProps> = ({
  open,
  onClose,
  params,
  sampleRate,
  midiDevices,
  selectedMidiId,
  midiStatus,
  onRequestMidi,
  onSelectMidiDevice,
  onParamChange,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-[2px]">
      <div className="w-full max-w-[440px] h-full bg-[#13151a] border-l border-[#2a2e38] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#242832]">
          <div>
            <h2 className="xd-section-label text-[15px] text-[#f1f3f8]">MIDI, Afinación y Motor</h2>
            <p className="text-[11px] xd-mono text-[#7c8494]">
              AudioWorklet · {(sampleRate / 1000).toFixed(1)} kHz · 32-bit float
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-[3px] text-[#9aa2b2] hover:text-white hover:bg-[#22252e] cursor-pointer"
            aria-label="Cerrar configuración"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto xd-scroll p-4 flex flex-col gap-5 text-[12px]">
          {/* Web MIDI */}
          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h3 className="xd-section-label text-[12px] text-[#d9dde6]">Entrada MIDI</h3>
              <button
                type="button"
                onClick={onRequestMidi}
                className="px-2.5 py-1 rounded-[2px] bg-[#20242d] border border-[#353a47] text-[11px] text-[#e1e5ed] hover:bg-[#2a2f3a] cursor-pointer"
              >
                Conectar Web MIDI
              </button>
            </div>
            <p className="text-[11px] text-[#8890a0]">{midiStatus}</p>
            {midiDevices.length > 0 && (
              <select
                value={selectedMidiId}
                onChange={(e) => onSelectMidiDevice(e.target.value)}
                className="bg-[#0e1014] border border-[#2f3340] rounded-[3px] px-2.5 py-1.5 text-[#e4e8f0] outline-none"
              >
                <option value="all">Todos los controladores</option>
                {midiDevices.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            )}
          </section>

          {/* Microtuning & Transpose */}
          <section className="flex flex-col gap-2.5 pt-4 border-t border-[#20242e]">
            <h3 className="xd-section-label text-[12px] text-[#d9dde6]">Microafinación y Escalas</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[10.5px] text-[#838b9b]">Escala</span>
                <select
                  value={params.microtuningId}
                  onChange={(e) => onParamChange('microtuningId', Number(e.target.value))}
                  className="bg-[#0e1014] border border-[#2f3340] rounded-[3px] px-2 py-1.5 text-[#e4e8f0] outline-none"
                >
                  {MICROTUNING_NAMES.map((name, i) => (
                    <option key={name} value={i}>{name}</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10.5px] text-[#838b9b]">Tónica</span>
                <select
                  value={params.scaleKey}
                  onChange={(e) => onParamChange('scaleKey', Number(e.target.value))}
                  className="bg-[#0e1014] border border-[#2f3340] rounded-[3px] px-2 py-1.5 text-[#e4e8f0] outline-none"
                >
                  {NOTE_NAMES.map((n, i) => (
                    <option key={n} value={i}>{n}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[10.5px] text-[#838b9b] xd-mono">
                  Program Tuning ({params.programTuning >= 0 ? '+' : ''}{Math.round(params.programTuning)} ct)
                </span>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  step={1}
                  value={params.programTuning}
                  onChange={(e) => onParamChange('programTuning', Number(e.target.value))}
                  className="accent-[#e05232]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10.5px] text-[#838b9b] xd-mono">
                  Transpose ({params.transpose >= 0 ? '+' : ''}{params.transpose} st)
                </span>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={params.transpose}
                  onChange={(e) => onParamChange('transpose', Number(e.target.value))}
                  className="accent-[#e05232]"
                />
              </label>
            </div>
          </section>

          {/* Joystick & Performance */}
          <section className="flex flex-col gap-2.5 pt-4 border-t border-[#20242e]">
            <h3 className="xd-section-label text-[12px] text-[#d9dde6]">Joystick, LFO y Expresión</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[10.5px] text-[#838b9b]">Joystick Y+</span>
                <select
                  value={params.joyYPosTarget}
                  onChange={(e) => onParamChange('joyYPosTarget', Number(e.target.value))}
                  className="bg-[#0e1014] border border-[#2f3340] rounded-[3px] px-2 py-1.5 text-[#e4e8f0] outline-none"
                >
                  {JOY_TARGETS.map((t, i) => <option key={t} value={i}>{t}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10.5px] text-[#838b9b]">Joystick Y−</span>
                <select
                  value={params.joyYNegTarget}
                  onChange={(e) => onParamChange('joyYNegTarget', Number(e.target.value))}
                  className="bg-[#0e1014] border border-[#2f3340] rounded-[3px] px-2 py-1.5 text-[#e4e8f0] outline-none"
                >
                  {JOY_TARGETS.map((t, i) => <option key={t} value={i}>{t}</option>)}
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[10.5px] text-[#838b9b] xd-mono">
                  Filter Velocity ({Math.round(params.filterVelocity * 100)}%)
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={params.filterVelocity}
                  onChange={(e) => onParamChange('filterVelocity', Number(e.target.value))}
                  className="accent-[#e05232]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10.5px] text-[#838b9b]">Portamento Mode</span>
                <select
                  value={params.portamentoMode}
                  onChange={(e) => onParamChange('portamentoMode', Number(e.target.value))}
                  className="bg-[#0e1014] border border-[#2f3340] rounded-[3px] px-2 py-1.5 text-[#e4e8f0] outline-none"
                >
                  <option value={0}>Auto (Legato)</option>
                  <option value={1}>On (Siempre)</option>
                  <option value={2}>BPM Sync</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2.5 items-center">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={params.lfoKeySync > 0.5}
                  onChange={(e) => onParamChange('lfoKeySync', e.target.checked ? 1 : 0)}
                  className="accent-[#e05232]"
                />
                <span className="text-[11px] text-[#cfd5e0]">LFO Key Sync</span>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10.5px] text-[#838b9b] xd-mono">
                  Bend Range (±{params.pitchBendRange} st)
                </span>
                <input
                  type="range"
                  min={1}
                  max={12}
                  step={1}
                  value={params.pitchBendRange}
                  onChange={(e) => onParamChange('pitchBendRange', Number(e.target.value))}
                  className="accent-[#e05232]"
                />
              </label>
            </div>
          </section>

          {/* Multi Engine SHIFT / User Oscillator Params */}
          <section className="flex flex-col gap-2.5 pt-4 border-t border-[#20242e]">
            <h3 className="xd-section-label text-[12px] text-[#d9dde6]">Multi Engine · Ratio y User Params</h3>
            <label className="flex flex-col gap-1">
              <span className="text-[10.5px] text-[#838b9b] xd-mono">
                SHIFT + SHAPE / Ratio Offset ({Math.round(params.multiShiftShape * 100)}%)
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={params.multiShiftShape}
                onChange={(e) => onParamChange('multiShiftShape', Number(e.target.value))}
                className="accent-[#e05232]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[10.5px] text-[#838b9b] xd-mono">
                  USR P1 Detune ({Math.round(params.multiUserParam1 * 100)}%)
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={params.multiUserParam1}
                  onChange={(e) => onParamChange('multiUserParam1', Number(e.target.value))}
                  className="accent-[#e05232]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10.5px] text-[#838b9b] xd-mono">
                  USR P2 Harm ({Math.round(params.multiUserParam2 * 100)}%)
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={params.multiUserParam2}
                  onChange={(e) => onParamChange('multiUserParam2', Number(e.target.value))}
                  className="accent-[#e05232]"
                />
              </label>
            </div>
          </section>

          {/* Shared Multiplatform Architecture Reference */}
          <section className="flex flex-col gap-1.5 pt-4 border-t border-[#20242e] text-[11px] text-[#8f97a7] leading-relaxed">
            <h3 className="xd-section-label text-[12px] text-[#d9dde6]">Arquitectura Multiplataforma</h3>
            <p>
              El repositorio incluye el motor central C++20 (<span className="xd-mono text-[#c5ccd8]">/Core</span>) validado con pruebas unitarias nativas, más wrappers para JUCE 8 Standalone/VST3 (<span className="xd-mono text-[#c5ccd8]">/Desktop</span>), Emscripten WASM (<span className="xd-mono text-[#c5ccd8]">/Web/WASM</span>) y workflow CI (<span className="xd-mono text-[#c5ccd8]">.github/workflows</span>).
            </p>
            <p>
              En el navegador, el audio corre en un hilo dedicado mediante <span className="xd-mono text-[#c5ccd8]">AudioWorklet</span> con una réplica exacta del DSP C++20 y caché offline PWA.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
