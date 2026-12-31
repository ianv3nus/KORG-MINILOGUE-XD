import React, { useMemo, useRef } from 'react';
import { midiNoteToName } from '../synth/params';

interface KeyboardProps {
  baseOctave: number; // MIDI start octave (default 3 => C3 = 48 .. C6 = 84, 37 keys)
  activeNotes: Set<number>;
  onNoteOn: (midiNote: number, velocity: number) => void;
  onNoteOff: (midiNote: number) => void;
  onOctaveDown: () => void;
  onOctaveUp: () => void;
}

const WHITE_OFFSETS = new Set([0, 2, 4, 5, 7, 9, 11]);

export const Keyboard: React.FC<KeyboardProps> = React.memo(({
  baseOctave,
  activeNotes,
  onNoteOn,
  onNoteOff,
  onOctaveDown,
  onOctaveUp,
}) => {
  const startMidi = baseOctave * 12 + 12; // baseOctave 3 => 48 (C3)
  const pointerNotes = useRef<Map<number, number>>(new Map());

  const { whiteKeys, blackKeys } = useMemo(() => {
    const whites: number[] = [];
    const blacks: { note: number; leftPercent: number }[] = [];
    const totalKeys = 37; // Authentic 37-key minilogue xd slim-key range (C to C, 3 octaves)
    for (let i = 0; i < totalKeys; i++) {
      const m = startMidi + i;
      if (WHITE_OFFSETS.has(m % 12)) {
        whites.push(m);
      }
    }
    const whiteCount = whites.length; // 22 white keys
    let whiteIdx = -1;
    for (let i = 0; i < totalKeys; i++) {
      const m = startMidi + i;
      if (WHITE_OFFSETS.has(m % 12)) {
        whiteIdx++;
      } else {
        blacks.push({
          note: m,
          leftPercent: ((whiteIdx + 1) / whiteCount) * 100,
        });
      }
    }
    return { whiteKeys: whites, blackKeys: blacks };
  }, [startMidi]);

  const computeVel = (el: HTMLElement, clientY: number) => {
    const rect = el.getBoundingClientRect();
    const rel = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    return 0.32 + rel * 0.68;
  };

  const handleDown = (note: number, e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const vel = computeVel(e.currentTarget, e.clientY);
    pointerNotes.current.set(e.pointerId, note);
    onNoteOn(note, vel);
  };

  const handleUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const prev = pointerNotes.current.get(e.pointerId);
    if (prev !== undefined) {
      pointerNotes.current.delete(e.pointerId);
      onNoteOff(prev);
    }
  };

  return (
    <div className="flex flex-col gap-1 w-full select-none">
      {/* Slim octave bar for mobile & quick shift */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOctaveDown}
            className="px-2 py-0.5 text-[9.5px] xd-mono bg-[#1f2229] border border-[#323642] rounded-[2px] text-[#cfd4de] hover:bg-[#2a2e38] cursor-pointer"
          >
            OCT −
          </button>
          <span className="text-[10px] xd-mono text-[#9ca4b3]">
            {midiNoteToName(startMidi)}–{midiNoteToName(startMidi + 36)}
          </span>
          <button
            type="button"
            onClick={onOctaveUp}
            className="px-2 py-0.5 text-[9.5px] xd-mono bg-[#1f2229] border border-[#323642] rounded-[2px] text-[#cfd4de] hover:bg-[#2a2e38] cursor-pointer"
          >
            OCT +
          </button>
        </div>
        <span className="hidden sm:inline text-[9.5px] xd-mono text-[#6e7685]">
          Estilo FL Studio: Z–M / Q–P (negras: S,D,G,H,J · 2,3,5,6,7) · ←/→ octava
        </span>
      </div>

      {/* Scrollable container on narrow phones, full width on tablet/desktop */}
      <div className="overflow-x-auto xd-scroll">
        <div className="relative h-[86px] sm:h-[94px] xl:h-[110px] min-w-[660px] md:min-w-0 w-full flex rounded-[3px] overflow-hidden border border-[#0b0c0e] shadow-[0_6px_16px_rgba(0,0,0,0.65)] bg-[#0b0c0e]">
          {/* White keys */}
          {whiteKeys.map((note) => {
            const isAct = activeNotes.has(note);
            const isC = note % 12 === 0;
            return (
              <button
                key={note}
                type="button"
                aria-label={midiNoteToName(note)}
                onPointerDown={(e) => handleDown(note, e)}
                onPointerUp={handleUp}
                onPointerCancel={handleUp}
                onPointerLeave={handleUp}
                className={`xd-key-white relative flex-1 h-full border-r border-[#b5bac4] last:border-r-0 touch-none outline-none cursor-pointer flex items-end justify-center pb-1.5 ${
                  isAct ? 'is-active' : ''
                }`}
              >
                {isAct && (
                  <span className="absolute inset-x-0 bottom-0 h-[4px] bg-[#e0482b]" />
                )}
                {isC && (
                  <span className="text-[8.5px] xd-mono font-medium text-[#6f7785] pointer-events-none">
                    {midiNoteToName(note)}
                  </span>
                )}
              </button>
            );
          })}

          {/* Black keys */}
          {blackKeys.map(({ note, leftPercent }) => {
            const isAct = activeNotes.has(note);
            return (
              <button
                key={note}
                type="button"
                aria-label={midiNoteToName(note)}
                onPointerDown={(e) => handleDown(note, e)}
                onPointerUp={handleUp}
                onPointerCancel={handleUp}
                onPointerLeave={handleUp}
                style={{
                  left: `${leftPercent}%`,
                  width: `${(100 / whiteKeys.length) * 0.62}%`,
                }}
                className={`xd-key-black absolute top-0 -translate-x-1/2 h-[62%] z-10 rounded-b-[3px] touch-none outline-none cursor-pointer ${
                  isAct ? 'is-active' : ''
                }`}
              >
                {isAct && (
                  <span className="absolute inset-x-1 bottom-1 h-[3px] rounded-full bg-[#ff613f]" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});
