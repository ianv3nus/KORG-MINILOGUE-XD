import React, { useCallback, useRef } from 'react';

interface KnobProps {
  label: string;
  subLabel?: string;
  value: number;
  min?: number;
  max?: number;
  defaultValue?: number;
  size?: 'sm' | 'md' | 'lg';
  bipolar?: boolean;
  step?: number;
  motionActive?: boolean;
  valueText?: string;
  onChange: (value: number) => void;
  onInteractStart?: () => void;
  onInteractEnd?: () => void;
}

const SIZE_MAP = {
  sm: 30,
  md: 36,
  lg: 48,
};

export const Knob: React.FC<KnobProps> = ({
  label,
  subLabel,
  value,
  min = 0,
  max = 1,
  defaultValue,
  size = 'md',
  bipolar = false,
  step,
  motionActive = false,
  onChange,
  onInteractStart,
  onInteractEnd,
}) => {
  const dragRef = useRef<{ startY: number; startVal: number; moved: boolean } | null>(null);
  const px = SIZE_MAP[size];
  const norm = Math.max(0, Math.min(1, (value - min) / (max - min || 1)));
  // Authentic hardware potentiometer sweep: -135° to +135°
  const angle = -135 + norm * 270;

  const clampAndStep = useCallback(
    (raw: number) => {
      let v = Math.max(min, Math.min(max, raw));
      if (step && step > 0) {
        v = Math.round(v / step) * step;
        v = Math.max(min, Math.min(max, v));
      }
      return v;
    },
    [min, max, step]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startVal: value, moved: false };
    onInteractStart?.();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dy = dragRef.current.startY - e.clientY;
    if (Math.abs(dy) > 1) dragRef.current.moved = true;
    const sensitivity = e.shiftKey ? 480 : 155;
    const delta = (dy / sensitivity) * (max - min);
    onChange(clampAndStep(dragRef.current.startVal + delta));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      dragRef.current = null;
      onInteractEnd?.();
    }
  };

  const handleDoubleClick = () => {
    if (defaultValue !== undefined) {
      onChange(clampAndStep(defaultValue));
    } else if (bipolar) {
      onChange(clampAndStep((min + max) * 0.5));
    } else {
      onChange(clampAndStep(min));
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.shiftKey ? 0.005 : 0.025;
    const dir = e.deltaY < 0 ? 1 : -1;
    onChange(clampAndStep(value + dir * (max - min) * factor));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const inc = step ?? (max - min) * (e.shiftKey ? 0.01 : 0.04);
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(clampAndStep(value + inc));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(clampAndStep(value - inc));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(max);
    }
  };

  // Precompute subtle dial tick angles
  const tickAngles = [-135, -108, -81, -54, -27, 0, 27, 54, 81, 108, 135];
  const radius = px / 2 + 6;
  const svgSize = (radius + 6) * 2;
  const center = svgSize / 2;

  return (
    <div className="flex flex-col items-center select-none group">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Number(value.toFixed(3))}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        onWheel={handleWheel}
        onKeyDown={handleKeyDown}
        className="relative flex items-center justify-center cursor-ns-resize touch-none outline-none focus-visible:ring-2 focus-visible:ring-[#e05434] focus-visible:ring-offset-1 focus-visible:ring-offset-[#15171c] rounded-full"
        style={{ width: svgSize, height: svgSize }}
        title={`${label} (arrastrar vertical · Shift fino · doble clic reset)`}
      >
        {/* Crisp silkscreen calibration ticks */}
        <svg
          width={svgSize}
          height={svgSize}
          viewBox={`0 0 ${svgSize} ${svgSize}`}
          className="absolute inset-0 pointer-events-none"
        >
          {tickAngles.map((deg, idx) => {
            const rad = ((deg - 90) * Math.PI) / 180;
            const inner = radius - 2.5;
            const outer = idx === 0 || idx === 5 || idx === 10 ? radius + 2.5 : radius + 0.5;
            const x1 = center + Math.cos(rad) * inner;
            const y1 = center + Math.sin(rad) * inner;
            const x2 = center + Math.cos(rad) * outer;
            const y2 = center + Math.sin(rad) * outer;
            const isActive = bipolar
              ? (norm >= 0.5 ? deg >= 0 && deg <= angle : deg <= 0 && deg >= angle)
              : deg <= angle;
            return (
              <line
                key={deg}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={
                  motionActive && isActive
                    ? '#e85e38'
                    : idx === 0 || idx === 5 || idx === 10
                    ? 'rgba(230,234,242,0.72)'
                    : 'rgba(200,206,216,0.34)'
                }
                strokeWidth={idx === 0 || idx === 5 || idx === 10 ? 1.4 : 1}
                strokeLinecap="round"
              />
            );
          })}
        </svg>

        {/* Knurled metallic cylinder */}
        <div
          className="xd-knob-body relative rounded-full flex items-center justify-center transition-shadow duration-150 group-hover:shadow-[0_4px_12px_rgba(0,0,0,0.85),0_0_0_1px_rgba(255,255,255,0.14)]"
          style={{ width: px, height: px }}
        >
          {/* Inner brushed cap */}
          <div
            className="xd-knob-cap relative rounded-full flex items-center justify-center"
            style={{ width: px - 6, height: px - 6 }}
          >
            {/* Rotating indicator needle */}
            <div
              className="absolute inset-0 flex justify-center pointer-events-none"
              style={{ transform: `rotate(${angle}deg)` }}
            >
              <div
                className="rounded-full mt-[2px]"
                style={{
                  width: size === 'lg' ? 3 : 2.2,
                  height: size === 'lg' ? 14 : 9,
                  backgroundColor: motionActive ? '#ff6a42' : '#eef1f6',
                  boxShadow: motionActive ? '0 0 6px rgba(255,95,55,0.8)' : '0 0 1px rgba(0,0,0,0.9)',
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Hardware silkscreen label */}
      <span className="xd-silkscreen text-[9px] leading-tight text-[#d2d6de] tracking-[0.07em] mt-0.5 whitespace-nowrap">
        {label}
      </span>
      {subLabel && (
        <span className="xd-silkscreen text-[8px] leading-none text-[#7b8391] mt-[1px] whitespace-nowrap">
          {subLabel}
        </span>
      )}
    </div>
  );
};
