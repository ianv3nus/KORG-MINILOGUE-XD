import React, { useEffect, useRef } from 'react';
import { synthEngine } from '../synth/audioEngine';
import { VOICE_MODE_NAMES } from '../synth/params';
import type { ActiveParamReadout } from '../synth/types';

interface OledDisplayProps {
  presetSlot: number;
  presetName: string;
  voiceMode: number;
  tempo: number;
  activeVoices: boolean[];
  audioReady: boolean;
  readout: ActiveParamReadout | null;
  onStartAudio: () => void;
}

export const OledDisplay: React.FC<OledDisplayProps> = ({
  presetSlot,
  presetName,
  voiceMode,
  tempo,
  activeVoices,
  audioReady,
  readout,
  onStartAudio,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const waveBufRef = useRef<Float32Array<ArrayBuffer>>(new Float32Array(new ArrayBuffer(512 * 4)));
  const audioReadyRef = useRef(audioReady);
  audioReadyRef.current = audioReady;
  const readoutRef = useRef(readout);
  readoutRef.current = readout;

  useEffect(() => {
    let raf = 0;
    let lastDraw = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      // Throttle oscilloscope refresh to ~30 fps to leave maximum headroom for low-latency audio
      if (now - lastDraw < 32) return;
      lastDraw = now;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Subtle OLED phosphor scanline grid
      ctx.strokeStyle = 'rgba(110, 180, 235, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.5);
      ctx.lineTo(w, h * 0.5);
      for (let gx = 1; gx < 4; gx++) {
        ctx.moveTo((w * gx) / 4, 0);
        ctx.lineTo((w * gx) / 4, h);
      }
      ctx.stroke();

      const buf = waveBufRef.current;
      const hasData = audioReadyRef.current && synthEngine.getWaveform(buf);

      // Trigger alignment on rising zero crossing
      let startIdx = 0;
      if (hasData) {
        for (let i = 1; i < 180; i++) {
          if (buf[i - 1] <= 0 && buf[i] > 0) {
            startIdx = i;
            break;
          }
        }
      }

      // Fast dual-stroke phosphor trace (no GPU-stalling shadowBlur)
      ctx.beginPath();
      const drawLen = 220;
      const scaleX = w / (drawLen - 1);
      const midY = h * 0.5;
      const ampY = h * 0.42;
      for (let i = 0; i < drawLen; i++) {
        const sample = hasData ? buf[startIdx + i] || 0 : 0;
        const clamped = sample > 0.56 ? 0.92 : sample < -0.56 ? -0.92 : sample * 1.65;
        const x = i * scaleX;
        const y = midY - clamped * ampY;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const hasReadout = Boolean(readoutRef.current);
      if (!hasReadout) {
        ctx.strokeStyle = 'rgba(112, 200, 255, 0.28)';
        ctx.lineWidth = 3.5;
        ctx.stroke();
      }
      ctx.strokeStyle = hasReadout ? 'rgba(165, 222, 255, 0.35)' : '#c7ecff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const paddedSlot = String(presetSlot).padStart(3, '0');

  return (
    <div
      onClick={() => {
        if (!audioReady) onStartAudio();
      }}
      className="xd-oled-screen relative w-full h-[58px] rounded-[4px] overflow-hidden px-2 py-1 flex flex-col justify-between cursor-pointer select-none"
      title={audioReady ? 'Osciloscopio OLED en tiempo real' : 'Haz clic para activar el motor de audio'}
    >
      {/* Top OLED line: program slot + voice mode + tempo */}
      <div className="relative z-10 flex items-center justify-between text-[9px] xd-mono text-[#a9ddff]/90 leading-none">
        <span className="font-semibold tracking-wider truncate max-w-[118px]">
          {paddedSlot} {presetName}
        </span>
        <span className="text-[#8ac8f2]/80 shrink-0 ml-1">
          {Math.round(tempo)}
        </span>
      </div>

      {/* Live Waveform Canvas */}
      <canvas
        ref={canvasRef}
        width={240}
        height={64}
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* Active Parameter Popup (mirrors real XD OLED parameter overlay) */}
      {readout && (
        <div className="relative z-20 self-center px-2 py-0.5 bg-[#040c14]/90 border border-[#72c4ff]/45 rounded-[2px] flex flex-col items-center">
          <span className="xd-mono text-[8px] tracking-widest text-[#88cbfa] leading-none">
            {readout.label}
          </span>
          <span className="xd-mono text-[12px] font-semibold text-[#e6f6ff] leading-tight mt-0.5">
            {readout.valueText}
          </span>
        </div>
      )}

      {/* Bottom OLED line: 4-voice indicators + mode */}
      <div className="relative z-10 flex items-center justify-between text-[8.5px] xd-mono leading-none">
        <div className="flex items-center gap-1">
          {activeVoices.map((on, i) => (
            <span
              key={i}
              className={`w-[7px] h-[4px] rounded-[1px] transition-colors duration-75 ${
                on ? 'bg-[#d8f3ff] shadow-[0_0_5px_#7cd0ff]' : 'bg-[#1c384e]'
              }`}
            />
          ))}
        </div>
        <span className="text-[#9fd8ff]/85 tracking-wider">
          {audioReady ? VOICE_MODE_NAMES[voiceMode & 3] : 'CLICK AUDIO'}
        </span>
      </div>
    </div>
  );
};
