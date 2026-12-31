import React from 'react';

interface ToggleSwitchProps {
  label: string;
  options: readonly string[]; // 2, 3, or 4 options (index 0 = bottom, last = top)
  value: number;
  onChange: (idx: number) => void;
  compact?: boolean;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  label,
  options,
  value,
  onChange,
  compact = false,
}) => {
  const count = options.length;
  const clamped = Math.max(0, Math.min(count - 1, Math.round(value)));
  // Visual order: top is highest index, bottom is 0 (matches Korg hardware switches)
  const displayRows = [...options].map((text, idx) => ({ text, idx })).reverse();
  const ratio = count > 1 ? clamped / (count - 1) : 0;
  const leverY = (1 - ratio) * 100; // 0% = top, 100% = bottom

  const handleCycle = () => {
    onChange((clamped + 1) % count);
  };

  return (
    <div className="flex flex-col items-center select-none">
      <div className="flex items-center gap-1.5">
        {/* Vertical metallic switch housing */}
        <button
          type="button"
          onClick={handleCycle}
          aria-label={`${label}: ${options[clamped]}`}
          className={`relative rounded-[4px] bg-[#0b0c0f] border border-[#323640] shadow-[inset_0_2px_4px_rgba(0,0,0,0.9),0_1px_0_rgba(255,255,255,0.08)] flex flex-col justify-between p-[2px] cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#e05434] ${
            compact ? 'w-[13px] h-[26px]' : 'w-[15px] h-[32px]'
          }`}
          title={`${label} — clic para cambiar (${options[clamped]})`}
        >
          {/* Silver metallic lever tab */}
          <span
            className="absolute left-[1px] right-[1px] h-[9px] rounded-[2px] transition-transform duration-150 ease-out"
            style={{
              background: 'linear-gradient(180deg, #e5e8ef 0%, #9fa6b4 45%, #5b616e 100%)',
              boxShadow: '0 2px 3px rgba(0,0,0,0.85), inset 0 1px 0 rgba(255,255,255,0.8)',
              top: '2px',
              transform: `translateY(${(leverY / 100) * (compact ? 11 : 17)}px)`,
            }}
          />
        </button>

        {/* Option silkscreen ticks */}
        <div
          className={`flex flex-col justify-between ${compact ? 'h-[26px]' : 'h-[32px]'} py-[0px]`}
        >
          {displayRows.map((opt) => (
            <button
              key={opt.idx}
              type="button"
              onClick={() => onChange(opt.idx)}
              className={`xd-silkscreen text-left leading-none cursor-pointer transition-colors whitespace-nowrap ${
                compact ? 'text-[7.5px]' : 'text-[8px]'
              } ${
                opt.idx === clamped
                  ? 'text-[#f2f4f8] font-semibold'
                  : 'text-[#6c7382] hover:text-[#b0b7c4]'
              }`}
            >
              {opt.text}
            </button>
          ))}
        </div>
      </div>

      <span className="xd-silkscreen text-[8.5px] text-[#cfd4dd] tracking-[0.07em] mt-1 whitespace-nowrap">
        {label}
      </span>
    </div>
  );
};
