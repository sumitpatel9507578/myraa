import React, { useEffect, useRef, useState } from 'react';
import { CompanionState } from '../types.ts';

type ResonanceShapeMode = 'field' | 'mandala' | 'aura';

interface EmotionalResonanceVisualizerProps {
  inputLevel: number;
  outputLevel: number;
  isUserActive: boolean;
  isCompanionActive: boolean;
  companionState?: CompanionState;
  themeColor: string;
  accentColor?: string;
  frequencyBins?: number[];
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: string, fallback: RGB = { r: 6, g: 182, b: 212 }): RGB {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r, g, b };
    }
  } else if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r, g, b };
    }
  }
  return fallback;
}

function rgba(c: RGB, alpha: number): string {
  return `rgba(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function lerpColor(a: RGB, b: RGB, t: number): RGB {
  const k = Math.max(0, Math.min(1, t));
  return {
    r: a.r + (b.r - a.r) * k,
    g: a.g + (b.g - a.g) * k,
    b: a.b + (b.b - a.b) * k,
  };
}

interface ResonanceMood {
  label: string;
  warmth: number; // 0..1
  energy: number; // 0..1
  clarity: number; // 0..1
}

function deriveEmotionalMood(
  bass: number,
  mid: number,
  treble: number,
  isUser: boolean,
  isCompanion: boolean,
  state?: CompanionState
): ResonanceMood {
  const energy = Math.min(1, bass * 0.35 + mid * 0.45 + treble * 0.25);

  if (state === 'interrupted') {
    return { label: 'Pivoting', warmth: 0.7, energy: 0.55, clarity: 0.85 };
  }
  if (state === 'thinking' || state === 'proactive') {
    return { label: 'Contemplative', warmth: 0.5, energy: 0.35, clarity: 0.75 };
  }
  if (!isUser && !isCompanion) {
    return { label: 'Attuned Stillness', warmth: 0.45, energy: 0.12, clarity: 0.5 };
  }
  if (treble > bass * 1.18 && treble > 0.28) {
    return { label: 'Luminous Spark', warmth: 0.4, energy, clarity: 0.92 };
  }
  if (bass > mid * 1.12 && bass > 0.3) {
    return { label: 'Grounded Warmth', warmth: 0.88, energy, clarity: 0.55 };
  }
  if (energy > 0.48) {
    return { label: 'Expressive Flow', warmth: 0.65, energy, clarity: 0.82 };
  }
  return {
    label: isUser ? 'Voice Resonance' : 'Harmonic Presence',
    warmth: 0.58,
    energy,
    clarity: 0.7,
  };
}

interface FloatingMote {
  xNorm: number;
  yOffset: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  bandIndex: number;
}

export const EmotionalResonanceVisualizer: React.FC<EmotionalResonanceVisualizerProps> = ({
  inputLevel,
  outputLevel,
  isUserActive,
  isCompanionActive,
  companionState = 'idle',
  themeColor,
  accentColor = '#ec4899',
  frequencyBins = [],
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [shapeMode, setShapeMode] = useState<ResonanceShapeMode>('field');
  const [moodLabel, setMoodLabel] = useState<string>('Attuned Stillness');
  const [bandReadout, setBandReadout] = useState<{ bass: number; mid: number; treble: number }>({
    bass: 0,
    mid: 0,
    treble: 0,
  });
  const [probe, setProbe] = useState<{ hz: number; amp: number } | null>(null);

  // Live prop ref so rAF loop runs smoothly at 60fps without restarting on every frame update
  const liveRef = useRef({
    inputLevel,
    outputLevel,
    isUserActive,
    isCompanionActive,
    companionState,
    themeColor,
    accentColor,
    frequencyBins,
    shapeMode,
  });

  liveRef.current = {
    inputLevel,
    outputLevel,
    isUserActive,
    isCompanionActive,
    companionState,
    themeColor,
    accentColor,
    frequencyBins,
    shapeMode,
  };

  const smoothedBinsRef = useRef<Float32Array>(new Float32Array(24));
  const hoverNormXRef = useRef<number | null>(null);
  const motesRef = useRef<FloatingMote[]>(
    Array.from({ length: 18 }).map((_, i) => ({
      xNorm: (i + 0.5) / 18,
      yOffset: (Math.random() - 0.5) * 18,
      vx: (Math.random() - 0.5) * 0.0008,
      vy: (Math.random() - 0.5) * 0.25,
      radius: 1.1 + Math.random() * 1.6,
      alpha: 0.25 + Math.random() * 0.45,
      bandIndex: Math.floor((i / 18) * 24),
    }))
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let animId = 0;
    let phase = 0;
    let lastMoodUpdate = 0;

    const render = (now: number) => {
      const {
        inputLevel: inLvl,
        outputLevel: outLvl,
        isUserActive: userActive,
        isCompanionActive: compActive,
        companionState: compState,
        themeColor: priHex,
        accentColor: accHex,
        frequencyBins: rawBins,
        shapeMode: mode,
      } = liveRef.current;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssWidth = canvas.clientWidth || 480;
      const cssHeight = canvas.clientHeight || 116;

      if (canvas.width !== Math.round(cssWidth * dpr) || canvas.height !== Math.round(cssHeight * dpr)) {
        canvas.width = Math.round(cssWidth * dpr);
        canvas.height = Math.round(cssHeight * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssWidth, cssHeight);

      const bins = smoothedBinsRef.current;
      const activeEnergy = compActive ? outLvl : userActive ? inLvl : 0;
      const isSpeakingOrListening = userActive || compActive;

      // Update smoothed 24-band spectrum
      for (let i = 0; i < 24; i++) {
        let target = 0;
        if (rawBins && rawBins.length > 0) {
          const idx = Math.min(rawBins.length - 1, Math.floor((i / 24) * rawBins.length));
          target = rawBins[idx] || 0;
        }
        if (target === 0 && isSpeakingOrListening) {
          const centerBell = Math.sin(((i + 0.5) / 24) * Math.PI);
          const waveMod = 0.65 + 0.35 * Math.sin(phase * 1.8 + i * 0.55);
          target = Math.min(1, activeEnergy * centerBell * waveMod * 1.15);
        } else if (!isSpeakingOrListening) {
          // Gentle breathing baseline when idle or thinking
          const breathAmp = compState === 'thinking' || compState === 'proactive' ? 0.14 : 0.055;
          target =
            breathAmp *
            (0.55 + 0.45 * Math.sin(phase * 0.7 + i * 0.38)) *
            Math.sin(((i + 0.5) / 24) * Math.PI);
        }
        const smoothing = target > bins[i] ? 0.34 : 0.14;
        bins[i] = bins[i] + (Math.max(0, Math.min(1, target)) - bins[i]) * smoothing;
      }

      // Compute 3 emotional spectral bands
      let bassSum = 0;
      let midSum = 0;
      let trebleSum = 0;
      for (let i = 0; i < 8; i++) bassSum += bins[i];
      for (let i = 8; i < 16; i++) midSum += bins[i];
      for (let i = 16; i < 24; i++) trebleSum += bins[i];

      const bass = bassSum / 8;
      const mid = midSum / 8;
      const treble = trebleSum / 8;

      const mood = deriveEmotionalMood(bass, mid, treble, userActive, compActive, compState);
      if (now - lastMoodUpdate > 140) {
        lastMoodUpdate = now;
        setMoodLabel(mood.label);
        setBandReadout({
          bass: Math.round(bass * 100),
          mid: Math.round(mid * 100),
          treble: Math.round(treble * 100),
        });
        if (hoverNormXRef.current !== null) {
          const hx = hoverNormXRef.current;
          const bIdx = Math.max(0, Math.min(23, Math.floor(hx * 24)));
          const approxHz = Math.round(80 * Math.pow(75, hx)); // ~80Hz -> 6000Hz log scale
          setProbe({ hz: approxHz, amp: Math.round(bins[bIdx] * 100) });
        }
      }

      // Palette synthesis:
      // Warm Bass: Emerald / Warm Amber; Mid Resonance: Companion Primary / Cyan; High Spark: Accent / Violet-Gold
      const emerald: RGB = { r: 16, g: 185, b: 129 };
      const amberGold: RGB = { r: 245, g: 158, b: 11 };
      const violetSpark: RGB = { r: 168, g: 85, b: 247 };
      const compPrimary = hexToRgb(priHex, { r: 6, g: 182, b: 212 });
      const compAccent = hexToRgb(accHex, { r: 236, g: 72, b: 153 });

      const lowColor = compActive
        ? lerpColor(compPrimary, emerald, 0.25)
        : lerpColor(emerald, amberGold, bass * 0.65);
      const midColor = userActive
        ? lerpColor({ r: 14, g: 165, b: 233 }, compPrimary, 0.45)
        : compPrimary;
      const highColor = lerpColor(
        compActive ? compAccent : violetSpark,
        amberGold,
        Math.max(0, treble - 0.55) * 1.4
      );

      const speed = reducedMotion ? 0.004 : 0.024 + mood.energy * 0.055;
      phase += speed;

      const cx = cssWidth / 2;
      const cy = cssHeight / 2;

      // Subtle reference axis hairline
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(16, cy);
      ctx.lineTo(cssWidth - 16, cy);
      ctx.stroke();

      if (mode === 'field') {
        // ============================================================
        // MODE 1: HARMONIC RESONANCE FIELD (Mirrored Organic Splines + Energy Ribbon + Crest Motes)
        // ============================================================
        const padX = 18;
        const spanW = cssWidth - padX * 2;
        const maxSwing = cssHeight * 0.41;

        const drawSplineWave = (
          ampScale: number,
          phaseOffset: number,
          freqShift: number,
          mirrorSign: 1 | -1,
          strokeGrad: CanvasGradient,
          fillGrad: CanvasGradient | null,
          lineWidth: number
        ) => {
          const pts: Array<{ x: number; y: number }> = [];
          const steps = 48;
          for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const x = padX + t * spanW;
            const binPos = t * 23;
            const b0 = Math.floor(binPos);
            const b1 = Math.min(23, b0 + 1);
            const frac = binPos - b0;
            const binVal = bins[b0] * (1 - frac) + bins[b1] * frac;

            const envelope = Math.pow(Math.sin(t * Math.PI), 0.72);
            const harmonic =
              Math.sin(t * Math.PI * (3 + freqShift) + phase + phaseOffset) * 0.35 +
              Math.cos(t * Math.PI * (6 - freqShift) - phase * 1.3 + phaseOffset) * 0.15;

            const displacement =
              (binVal * 0.85 + Math.abs(harmonic) * (0.12 + mood.energy * 0.38)) *
              envelope *
              maxSwing *
              ampScale;

            pts.push({
              x,
              y: cy + mirrorSign * displacement,
            });
          }

          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 0; i < pts.length - 1; i++) {
            const mx = (pts[i].x + pts[i + 1].x) / 2;
            const my = (pts[i].y + pts[i + 1].y) / 2;
            ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
          }
          ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);

          if (fillGrad) {
            ctx.save();
            ctx.lineTo(cssWidth - padX, cy);
            ctx.lineTo(padX, cy);
            ctx.closePath();
            ctx.fillStyle = fillGrad;
            ctx.fill();
            ctx.restore();
          }

          ctx.strokeStyle = strokeGrad;
          ctx.lineWidth = lineWidth;
          ctx.stroke();
        };

        const lineGrad = ctx.createLinearGradient(padX, 0, cssWidth - padX, 0);
        lineGrad.addColorStop(0, rgba(lowColor, 0.85));
        lineGrad.addColorStop(0.45, rgba(midColor, 0.95));
        lineGrad.addColorStop(1, rgba(highColor, 0.9));

        const topFill = ctx.createLinearGradient(0, cy - maxSwing, 0, cy);
        topFill.addColorStop(0, rgba(midColor, 0.28 + mood.energy * 0.18));
        topFill.addColorStop(1, rgba(lowColor, 0.02));

        const botFill = ctx.createLinearGradient(0, cy, 0, cy + maxSwing);
        botFill.addColorStop(0, rgba(highColor, 0.02));
        botFill.addColorStop(1, rgba(highColor, 0.24 + mood.energy * 0.16));

        // Subtle secondary harmonic silhouette
        drawSplineWave(0.68, 1.4, 1.2, -1, lineGrad, null, 1.1);
        drawSplineWave(0.68, 1.4, 1.2, 1, lineGrad, null, 1.1);

        // Primary symmetrical emotional resonance ribbon
        drawSplineWave(1.0, 0, 0, -1, lineGrad, topFill, 2.0);
        drawSplineWave(1.0, 0, 0, 1, lineGrad, botFill, 2.0);

        // Acoustic resonance particles riding the spectrum crests
        if (!reducedMotion) {
          motesRef.current.forEach((m) => {
            const bAmp = bins[m.bandIndex] || 0;
            m.xNorm += m.vx + (bAmp * 0.0009);
            if (m.xNorm > 1) m.xNorm = 0;
            if (m.xNorm < 0) m.xNorm = 1;

            const mx = padX + m.xNorm * spanW;
            const env = Math.sin(m.xNorm * Math.PI);
            const yWave = Math.sin(phase * 1.4 + m.bandIndex * 0.6) * (6 + bAmp * maxSwing * 0.85) * env;
            const my = cy + yWave;
            const moteColor =
              m.bandIndex < 8 ? lowColor : m.bandIndex < 16 ? midColor : highColor;
            const r = m.radius * (0.75 + bAmp * 1.4);

            ctx.beginPath();
            ctx.arc(mx, my, r, 0, Math.PI * 2);
            ctx.fillStyle = rgba(moteColor, 0.22 + bAmp * 0.72);
            ctx.fill();
          });
        }
      } else if (mode === 'mandala') {
        // ============================================================
        // MODE 2: RADIAL MANDALA GEOMETRY (24-Vertex Polar Acoustic Bloom)
        // ============================================================
        const baseR = Math.min(cssWidth, cssHeight) * 0.23;
        const maxExpand = Math.min(cssWidth, cssHeight) * 0.23;

        // Concentric outer acoustic ring
        ctx.beginPath();
        ctx.arc(cx, cy, baseR + maxExpand * (0.35 + bass * 0.6), 0, Math.PI * 2);
        ctx.strokeStyle = rgba(lowColor, 0.16 + bass * 0.35);
        ctx.lineWidth = 1;
        ctx.stroke();

        // Draw 2 counter-rotating harmonic polygons mapped to the 24 frequency bins
        const drawPolarShape = (
          vertexCount: number,
          rotation: number,
          scale: number,
          stroke: string,
          fill: string,
          lw: number
        ) => {
          const pts: Array<{ x: number; y: number }> = [];
          for (let i = 0; i < vertexCount; i++) {
            const angle = rotation + (i / vertexCount) * Math.PI * 2;
            const binIdx = i % 24;
            const amp = bins[binIdx];
            const ripple = Math.sin(angle * 4 + phase * 1.5) * (2 + treble * 6);
            const r = baseR * scale + amp * maxExpand * scale + ripple;
            pts.push({
              x: cx + Math.cos(angle) * r,
              y: cy + Math.sin(angle) * r,
            });
          }

          ctx.beginPath();
          const last = pts[pts.length - 1];
          const first = pts[0];
          ctx.moveTo((last.x + first.x) / 2, (last.y + first.y) / 2);
          for (let i = 0; i < pts.length; i++) {
            const next = pts[(i + 1) % pts.length];
            const mx = (pts[i].x + next.x) / 2;
            const my = (pts[i].y + next.y) / 2;
            ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
          }
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.strokeStyle = stroke;
          ctx.lineWidth = lw;
          ctx.stroke();
        };

        const outerGrad = ctx.createRadialGradient(cx, cy, baseR * 0.2, cx, cy, baseR + maxExpand);
        outerGrad.addColorStop(0, rgba(midColor, 0.26 + mood.energy * 0.22));
        outerGrad.addColorStop(1, rgba(highColor, 0.05));

        drawPolarShape(
          24,
          phase * 0.18,
          1.0,
          rgba(midColor, 0.88),
          outerGrad as unknown as string,
          1.8
        );
        drawPolarShape(
          16,
          -phase * 0.28,
          0.74,
          rgba(highColor, 0.72),
          rgba(lowColor, 0.14 + bass * 0.2),
          1.2
        );

        // Radial resonance spokes from core to dominant peaks
        for (let i = 0; i < 24; i += 2) {
          const amp = bins[i];
          if (amp < 0.18) continue;
          const angle = phase * 0.18 + (i / 24) * Math.PI * 2;
          const r1 = baseR * 0.35;
          const r2 = baseR + amp * maxExpand * 0.92;
          const spokeCol = i < 8 ? lowColor : i < 16 ? midColor : highColor;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
          ctx.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2);
          ctx.strokeStyle = rgba(spokeCol, 0.2 + amp * 0.5);
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      } else {
        // ============================================================
        // MODE 3: LIQUID EMOTIONAL AURA (Overlapping Organic Frequency Lobes)
        // ============================================================
        const bands: Array<{ val: number; color: RGB; freq: number; offset: number; widthScale: number }> = [
          { val: bass, color: lowColor, freq: 2.2, offset: 0, widthScale: 0.42 },
          { val: mid, color: midColor, freq: 3.1, offset: 2.1, widthScale: 0.36 },
          { val: treble, color: highColor, freq: 4.4, offset: 4.2, widthScale: 0.28 },
        ];

        bands.forEach((band, idx) => {
          const lobeW = cssWidth * (band.widthScale + band.val * 0.12);
          const lobeH = cssHeight * (0.22 + band.val * 0.26);
          const driftX = Math.sin(phase * 0.75 + band.offset) * (cssWidth * 0.14);
          const driftY = Math.cos(phase * 0.9 + band.offset) * 5;
          const lx = cx + driftX;
          const ly = cy + driftY;

          const pts: Array<{ x: number; y: number }> = [];
          const count = 20;
          for (let i = 0; i < count; i++) {
            const ang = (i / count) * Math.PI * 2;
            const binIdx = Math.min(23, idx * 8 + (i % 8));
            const bAmp = bins[binIdx];
            const morph =
              1 +
              0.18 * Math.sin(ang * band.freq + phase * 1.4 + band.offset) +
              bAmp * 0.42;
            pts.push({
              x: lx + Math.cos(ang) * lobeW * 0.5 * morph,
              y: ly + Math.sin(ang) * lobeH * morph,
            });
          }

          ctx.beginPath();
          const last = pts[pts.length - 1];
          const first = pts[0];
          ctx.moveTo((last.x + first.x) / 2, (last.y + first.y) / 2);
          for (let i = 0; i < pts.length; i++) {
            const next = pts[(i + 1) % pts.length];
            ctx.quadraticCurveTo(
              pts[i].x,
              pts[i].y,
              (pts[i].x + next.x) / 2,
              (pts[i].y + next.y) / 2
            );
          }
          ctx.closePath();

          const grad = ctx.createRadialGradient(lx, ly, 4, lx, ly, Math.max(lobeW * 0.5, lobeH));
          grad.addColorStop(0, rgba(band.color, 0.34 + band.val * 0.32));
          grad.addColorStop(1, rgba(band.color, 0.02));
          ctx.fillStyle = grad;
          ctx.fill();
          ctx.strokeStyle = rgba(band.color, 0.55 + band.val * 0.4);
          ctx.lineWidth = 1.4;
          ctx.stroke();
        });
      }

      // Hover crosshair frequency probe line
      if (hoverNormXRef.current !== null && mode === 'field') {
        const px = 18 + hoverNormXRef.current * (cssWidth - 36);
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.28)';
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(px, 10);
        ctx.lineTo(px, cssHeight - 10);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.restore();
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const normX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    hoverNormXRef.current = normX;
  };

  const handleMouseLeave = () => {
    hoverNormXRef.current = null;
    setProbe(null);
  };

  const isLive = isUserActive || isCompanionActive;

  return (
    <div className="w-full max-w-lg mx-auto select-none flex flex-col gap-1.5">
      {/* Top Resonance Control Row (Single-Line, Zero-Pill Discipline) */}
      <div className="flex items-center justify-between px-1 text-[11px]">
        <div className="flex items-center gap-2 text-slate-300 truncate">
          <span className="font-medium text-slate-200 whitespace-nowrap">Emotional Resonance</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span
            className={`whitespace-nowrap transition-colors duration-200 ${
              isUserActive
                ? 'text-emerald-400'
                : isCompanionActive
                ? 'text-cyan-300'
                : 'text-slate-400'
            }`}
          >
            {moodLabel}
          </span>
        </div>

        {/* Interactive Geometry Selector */}
        <div
          className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-900/90 border border-slate-800/90 shrink-0"
          role="tablist"
          aria-label="Resonance geometry mode"
        >
          {(
            [
              { id: 'field', label: 'Harmonic' },
              { id: 'mandala', label: 'Mandala' },
              { id: 'aura', label: 'Aura' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={shapeMode === opt.id}
              onClick={() => setShapeMode(opt.id)}
              className={`px-2.5 py-0.5 text-[10px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                shapeMode === opt.id
                  ? 'bg-slate-800 text-slate-100 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Dynamic Canvas Stage */}
      <div className="relative w-full h-[112px] rounded-2xl bg-slate-950/75 border border-slate-800/80 overflow-hidden backdrop-blur-md">
        <canvas
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          className="w-full h-full block cursor-crosshair"
          aria-label={`Emotional Resonance visualizer in ${shapeMode} mode, currently ${moodLabel}`}
        />

        {/* Hover Acoustic Frequency Probe Readout */}
        {probe && shapeMode === 'field' && (
          <div className="pointer-events-none absolute top-2 right-2.5 text-[10px] font-mono tabular-nums text-slate-300 bg-slate-950/85 border border-slate-800 px-2 py-0.5 rounded">
            {probe.hz} Hz · {probe.amp}%
          </div>
        )}
      </div>

      {/* Spectral Band Telemetry Row (Unboxed Tabular Typography) */}
      <div className="flex items-center justify-between px-1.5 text-[10px] font-mono tabular-nums text-slate-500">
        <span className={isLive && bandReadout.bass > 22 ? 'text-emerald-400 transition-colors' : ''}>
          Warmth (Bass) {bandReadout.bass}%
        </span>
        <span aria-hidden="true" className="text-slate-700">/</span>
        <span className={isLive && bandReadout.mid > 22 ? 'text-cyan-300 transition-colors' : ''}>
          Presence (Mid) {bandReadout.mid}%
        </span>
        <span aria-hidden="true" className="text-slate-700">/</span>
        <span className={isLive && bandReadout.treble > 22 ? 'text-violet-400 transition-colors' : ''}>
          Spark (High) {bandReadout.treble}%
        </span>
      </div>
    </div>
  );
};

interface DockWaveformCanvasProps {
  inputLevel: number;
  outputLevel: number;
  isUserActive: boolean;
  isCompanionActive: boolean;
  companionState?: CompanionState;
  frequencyBins?: number[];
}

export const DockWaveformCanvas: React.FC<DockWaveformCanvasProps> = ({
  inputLevel,
  outputLevel,
  isUserActive,
  isCompanionActive,
  companionState = 'idle',
  frequencyBins = [],
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const barCount = 52;
  const smoothedRef = useRef<Float32Array>(new Float32Array(barCount));

  const liveRef = useRef({
    inputLevel,
    outputLevel,
    isUserActive,
    isCompanionActive,
    companionState,
    frequencyBins,
  });

  liveRef.current = {
    inputLevel,
    outputLevel,
    isUserActive,
    isCompanionActive,
    companionState,
    frequencyBins,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let animId = 0;
    let phase = 0;

    const cyan: RGB = { r: 34, g: 211, b: 238 };
    const skyBlue: RGB = { r: 59, g: 130, b: 246 };
    const violet: RGB = { r: 168, g: 85, b: 247 };
    const magenta: RGB = { r: 232, g: 121, b: 249 };

    const draw = () => {
      const {
        inputLevel: inLvl,
        outputLevel: outLvl,
        isUserActive: uAct,
        isCompanionActive: cAct,
        companionState: state,
        frequencyBins: bins,
      } = liveRef.current;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = canvas.clientWidth || 320;
      const cssH = canvas.clientHeight || 42;
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssW, cssH);

      const isActive = uAct || cAct;
      const activeLevel = cAct ? outLvl : uAct ? inLvl : 0;
      phase += reducedMotion ? 0.008 : isActive ? 0.095 : 0.032;

      const smoothed = smoothedRef.current;
      const step = cssW / barCount;
      const barW = Math.max(2, Math.min(3.4, step * 0.52));
      const midY = cssH / 2;
      const maxHalfH = cssH * 0.44;

      for (let i = 0; i < barCount; i++) {
        const t = i / (barCount - 1); // 0..1 across width
        // Mirrored center bell envelope so center bars peak tall and ends taper gracefully
        const centerDist = Math.abs(t - 0.5) * 2; // 0 at center, 1 at ends
        const envelope = Math.pow(Math.max(0.08, Math.cos(centerDist * Math.PI * 0.48)), 1.35);

        let targetAmp = 0;
        if (isActive) {
          let binAmp = activeLevel;
          if (bins && bins.length > 0) {
            const symIdx = Math.floor(centerDist * (bins.length - 1));
            binAmp = Math.max(activeLevel * 0.5, bins[symIdx] || 0);
          }
          const ripple = 0.55 + 0.45 * Math.sin(phase * 1.45 - centerDist * 6.5 + i * 0.25);
          targetAmp = Math.min(1, (0.18 + binAmp * 1.05) * ripple) * envelope;
        } else {
          // Subtle living harmonic signature visible even at rest (matching mockup resting wave)
          const thinkBoost = state === 'thinking' || state === 'proactive' ? 1.55 : 1;
          const wave =
            0.42 +
            0.35 * Math.sin(phase + i * 0.42) +
            0.23 * Math.cos(phase * 1.3 - centerDist * 5);
          targetAmp = Math.min(0.82, wave * 0.52 * thinkBoost) * envelope;
        }

        const rate = targetAmp > smoothed[i] ? 0.36 : 0.16;
        smoothed[i] = smoothed[i] + (targetAmp - smoothed[i]) * rate;

        const halfH = Math.max(2, smoothed[i] * maxHalfH);
        const x = i * step + (step - barW) / 2;
        const y = midY - halfH;
        const h = halfH * 2;

        let col: RGB;
        if (t < 0.36) {
          col = lerpColor(cyan, skyBlue, t / 0.36);
        } else if (t < 0.66) {
          col = lerpColor(skyBlue, violet, (t - 0.36) / 0.3);
        } else {
          col = lerpColor(violet, magenta, (t - 0.66) / 0.34);
        }

        const alpha = isActive ? 0.8 + smoothed[i] * 0.2 : 0.62 + smoothed[i] * 0.35;
        ctx.fillStyle = rgba(col, alpha);
        ctx.beginPath();
        const radius = Math.min(barW / 2, halfH);
        ctx.roundRect(x, y, barW, h, radius);
        ctx.fill();
      }

      ctx.restore();
      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-[40px] block select-none"
      aria-label="Live voice audio waveform"
    />
  );
};

