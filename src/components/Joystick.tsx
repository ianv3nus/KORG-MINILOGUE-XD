import React, { useRef, useState } from 'react';

interface JoystickProps {
  onChange: (x: number, y: number) => void;
  xValue: number;
  yValue: number;
}

export const Joystick: React.FC<JoystickProps> = ({ onChange, xValue, yValue }) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const updateFromEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = 1 - ((e.clientY - rect.top) / rect.height) * 2;
    const cx = Math.max(-1, Math.min(1, nx));
    const cy = Math.max(-1, Math.min(1, ny));
    onChange(cx, cy);
  };

  return (
    <div className="flex flex-col items-center justify-center select-none h-full px-1">
      <span className="xd-silkscreen text-[8px] text-[#8d95a4] mb-1">MOD +</span>
      <div
        ref={padRef}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          updateFromEvent(e);
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          updateFromEvent(e);
        }}
        onPointerUp={(e) => {
          if (!dragging) return;
          e.currentTarget.releasePointerCapture(e.pointerId);
          setDragging(false);
          onChange(0, 0);
        }}
        className="relative w-[56px] h-[56px] rounded-full bg-[#0d0e12] border border-[#30343e] shadow-[inset_0_4px_12px_rgba(0,0,0,0.95),0_1px_0_rgba(255,255,255,0.08)] cursor-grab active:cursor-grabbing touch-none flex items-center justify-center"
        title="Joystick 2 ejes (X: Pitch Bend · Y: Modulación)"
      >
        {/* Crosshair guide */}
        <div className="absolute inset-x-2.5 h-[1px] bg-[#2a2e38]" />
        <div className="absolute inset-y-2.5 w-[1px] bg-[#2a2e38]" />

        {/* Spring-loaded stick cap */}
        <div
          className="w-[28px] h-[28px] rounded-full xd-knob-body border border-[#444956] pointer-events-none flex items-center justify-center"
          style={{
            transform: `translate(${xValue * 13}px, ${-yValue * 13}px)`,
            transition: dragging ? 'none' : 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <div className="w-[12px] h-[12px] rounded-full bg-[#15171c] border border-[#3d424f]" />
        </div>
      </div>
      <div className="flex items-center justify-between w-[56px] mt-0.5">
        <span className="xd-silkscreen text-[7.5px] text-[#7b8391]">−BEND</span>
        <span className="xd-silkscreen text-[7.5px] text-[#7b8391]">+</span>
      </div>
    </div>
  );
};
