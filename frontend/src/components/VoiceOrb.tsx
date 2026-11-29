"use client";

import { Mic, MicOff, Volume2, Loader2 } from "lucide-react";

type Mode = "idle" | "listening" | "speaking" | "analyzing";

export function VoiceOrb({
  mode,
  amplitude = 0,
  label,
  onMicToggle,
  micOn = false,
}: {
  mode: Mode;
  amplitude?: number;
  label?: string;
  onMicToggle?: () => void;
  micOn?: boolean;
}) {
  const scale = 1 + Math.min(0.22, amplitude * 0.25);

  const ringColor =
    mode === "listening"
      ? "border-emerald-500 bg-emerald-50 text-emerald-700"
      : mode === "speaking"
        ? "border-indigo-600 bg-indigo-50 text-indigo-700"
        : mode === "analyzing"
          ? "border-amber-500 bg-amber-50 text-amber-700"
          : "border-slate-300 bg-white text-slate-800";

  return (
    <div className="relative flex flex-col items-center justify-center gap-3 py-2">
      <button
        type="button"
        onClick={onMicToggle}
        style={{ transform: `scale(${scale})` }}
        aria-label={micOn ? "Mute microphone" : "Unmute microphone"}
        className={`relative flex h-24 w-24 items-center justify-center rounded-full border-2 shadow-md transition duration-150 ${ringColor}`}
      >
        {mode === "analyzing" ? (
          <Loader2 className="h-8 w-8 animate-spin" />
        ) : mode === "speaking" ? (
          <Volume2 className="h-8 w-8" />
        ) : micOn ? (
          <Mic className="h-8 w-8 text-emerald-600" />
        ) : (
          <MicOff className="h-8 w-8 text-slate-500" />
        )}
      </button>

      <div className="text-center">
        <div className="text-xs font-semibold text-slate-700">
          {label || (micOn ? "Microphone Active" : "Mic Off")}
        </div>
        <button
          type="button"
          onClick={onMicToggle}
          className="mt-2 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
        >
          {micOn ? "Mute Mic" : "Mic Off"}
        </button>
      </div>
    </div>
  );
}
