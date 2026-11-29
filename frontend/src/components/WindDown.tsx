"use client";

import { useEffect, useRef } from "react";
import { Music, Play, Square } from "lucide-react";

interface RagaItem {
  key: string;
  name: string;
  bpm?: number;
  freqs?: number[];
}

const RAGA_FREQS: Record<string, number[]> = {
  yaman: [130.81, 196.0, 261.63, 329.63],
  bhairavi: [130.81, 196.0, 261.63, 311.13],
  bihag: [130.81, 196.0, 261.63, 329.63],
};

function safeNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === "number" && Number.isFinite(val) ? val : fallback;
  return Math.min(max, Math.max(min, n));
}

export function WindDown({
  ragas = [],
  active,
  onToggle,
  selectedKey = "yaman",
  onSelectRaga,
}: {
  ragas?: RagaItem[];
  active: boolean;
  onToggle: () => void;
  selectedKey?: string;
  onSelectRaga?: (key: string) => void;
}) {
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscillatorsRef = useRef<OscillatorNode[]>([]);
  const gainRef = useRef<GainNode | null>(null);

  useEffect(() => {
    const AudioCtx =
      typeof window !== "undefined"
        ? window.AudioContext || (window as any).webkitAudioContext
        : null;
    if (!AudioCtx) return;

    if (!active) {
      if (gainRef.current && audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        try {
          gainRef.current.gain.setTargetAtTime(0, audioCtxRef.current.currentTime, 0.08);
        } catch {}
      }
      oscillatorsRef.current.forEach((osc) => {
        try {
          osc.stop();
          osc.disconnect();
        } catch {}
      });
      oscillatorsRef.current = [];
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close().catch(() => {});
      }
      audioCtxRef.current = null;
      gainRef.current = null;
      return;
    }

    const ctx = new AudioCtx();
    audioCtxRef.current = ctx;

    const master = ctx.createGain();
    master.gain.value = safeNum(0.22, 0.2, 0, 1);
    master.connect(ctx.destination);
    gainRef.current = master;

    const currentRaga = ragas.find((r) => r.key === selectedKey) || ragas[0];
    const rawFreqs =
      (Array.isArray(currentRaga?.freqs) && currentRaga.freqs.length
        ? currentRaga.freqs
        : RAGA_FREQS[currentRaga?.key || selectedKey]) || RAGA_FREQS.yaman;

    const validFreqs = rawFreqs
      .map((f) => safeNum(f, 220, 40, 4000))
      .filter((f) => Number.isFinite(f));

    const createdOscs: OscillatorNode[] = [];
    validFreqs.forEach((freq, idx) => {
      if (ctx.state === "closed") return;
      const osc = ctx.createOscillator();
      const toneGain = ctx.createGain();
      osc.type = idx % 2 === 0 ? "sine" : "triangle";
      osc.frequency.value = safeNum(freq, 220, 40, 4000);
      toneGain.gain.value = safeNum(0.18 / Math.max(1, validFreqs.length), 0.05, 0, 0.5);
      osc.connect(toneGain);
      toneGain.connect(master);
      osc.start();
      createdOscs.push(osc);
    });

    oscillatorsRef.current = createdOscs;

    return () => {
      createdOscs.forEach((osc) => {
        try {
          osc.stop();
          osc.disconnect();
        } catch {}
      });
      oscillatorsRef.current = [];
      if (ctx.state !== "closed") {
        ctx.close().catch(() => {});
      }
      if (audioCtxRef.current === ctx) {
        audioCtxRef.current = null;
        gainRef.current = null;
      }
    };
  }, [active, ragas, selectedKey]);

  const list = ragas.length
    ? ragas
    : [
        { key: "yaman", name: "Raga Yaman" },
        { key: "bhairavi", name: "Raga Bhairavi" },
        { key: "bihag", name: "Raga Bihag" },
      ];

  return (
    <div className="glass-card space-y-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Music className="h-4 w-4 text-indigo-600" />
          <h3 className="text-base font-bold text-slate-900">Evening Wind-Down</h3>
        </div>
        <button type="button" onClick={onToggle} className="secondary py-1.5 px-3 text-xs">
          {active ? (
            <>
              <Square className="mr-1.5 h-3 w-3 text-red-600" /> Stop drone
            </>
          ) : (
            <>
              <Play className="mr-1.5 h-3 w-3 text-emerald-600" /> Play raga drone
            </>
          )}
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {list.map((r) => {
          const isSelected = (selectedKey || list[0]?.key) === r.key;
          return (
            <button
              key={r.key}
              type="button"
              onClick={() => onSelectRaga?.(r.key)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                isSelected
                  ? "border-indigo-300 bg-indigo-50 text-indigo-900"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {r.name}
            </button>
          );
        })}
      </div>

      <p className="text-xs leading-relaxed text-slate-500">
        Gentle tanpura-style harmonic drone that automatically pauses when SwarExSethu speaks or listens.
      </p>
    </div>
  );
}
