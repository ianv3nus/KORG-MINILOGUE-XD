import React from 'react';
import { MULTI_MODE_NAMES, getMultiTypeLabel } from '../synth/params';

interface MultiDisplayProps {
  mode: number;
  type: number;
  shape: number;
  onPrev: () => void;
  onNext: () => void;
}

export const MultiDisplay: React.FC<MultiDisplayProps> = ({
  mode,
  type,
  shape,
  onPrev,
  onNext,
}) => {
  const typeText = getMultiTypeLabel(mode, type);
  const modeText = MULTI_MODE_NAMES[mode % 3];

  return (
    <div className="flex flex-col items-center select-none w-full">
      <div className="xd-multi-display w-full h-[32px] rounded-[3px] px-2 flex flex-col justify-center items-center">
        <span className="xd-mono text-[12px] font-semibold tracking-[0.14em] text-[#ff7357] leading-none [text-shadow:0_0_8px_rgba(255,82,45,0.65)]">
          {typeText}
        </span>
        <span className="xd-mono text-[7px] tracking-[0.12em] text-[#b35c4a] leading-none mt-0.5">
          {modeText} · SHP {Math.round(shape * 100)}
        </span>
      </div>
      <div className="flex items-center gap-1 mt-1 w-full">
        <button
          type="button"
          onClick={onPrev}
          className="flex-1 h-[19px] rounded-[2px] bg-[#22252d] border border-[#3a3f4a] text-[9px] xd-mono text-[#d6dae2] hover:bg-[#2d313b] active:scale-[0.97] transition cursor-pointer"
          aria-label="Tipo Multi Engine anterior"
        >
          ◀
        </button>
        <button
          type="button"
          onClick={onNext}
          className="flex-1 h-[19px] rounded-[2px] bg-[#22252d] border border-[#3a3f4a] text-[9px] xd-mono text-[#d6dae2] hover:bg-[#2d313b] active:scale-[0.97] transition cursor-pointer"
          aria-label="Tipo Multi Engine siguiente"
        >
          ▶
        </button>
      </div>
    </div>
  );
};
