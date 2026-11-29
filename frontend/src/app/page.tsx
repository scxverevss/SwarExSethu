"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Mic,
  Volume2,
  ShieldAlert,
  Send,
  Activity,
  PhoneCall,
  ArrowUpRight,
  RefreshCw,
  Users,
  Sparkles,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { VoiceOrb } from "@/components/VoiceOrb";
import { StatusPill } from "@/components/StatusPill";
import { MedicationPills } from "@/components/MedicationPills";
import { UrgentEscalationCard } from "@/components/UrgentEscalationCard";
import { WindDown } from "@/components/WindDown";
import { BottomLanguageBar } from "@/components/BottomLanguageBar";
import { UI_COPY, UiLang } from "@/lib/i18n";
import { api } from "@/lib/api";

type Mode = "idle" | "listening" | "speaking" | "analyzing";

interface MedPill {
  id: number;
  name: string;
  dosage: string;
  time_slot: string;
  spoken_alias: string;
  checked: boolean;
}

const DEFAULT_RAGAS = [
  { key: "yaman", name: "Raga Yaman", bpm: 58 },
  { key: "bhairavi", name: "Raga Bhairavi", bpm: 52 },
  { key: "bihag", name: "Raga Bihag", bpm: 60 },
];

export default function Home() {
  const [uiLang, setUiLang] = useState<UiLang>("en");
  const t = UI_COPY[uiLang];

  const [profiles, setProfiles] = useState<any[]>([]);
  const [loadingProfiles, setLoadingProfiles] = useState(true);
  const [selectedProfileId, setSelectedProfileId] = useState<number | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [session, setSession] = useState<any>(null);
  const [turns, setTurns] = useState<any[]>([]);
  const [mode, setMode] = useState<Mode>("idle");
  const [assistantText, setAssistantText] = useState("");
  const [elderTranscript, setElderTranscript] = useState("");
  const [finalTranscript, setFinalTranscript] = useState("");
  const [draftUtterance, setDraftUtterance] = useState("");
  const [volume, setVolume] = useState(0);
  const [snr, setSnr] = useState(0);
  const [inputSource, setInputSource] = useState<string>("wispr_flow");
  const [meds, setMeds] = useState<MedPill[]>([]);
  const [escalation, setEscalation] = useState<{
    active: boolean;
    instruction: string;
    emergencyContact: string;
  } | null>(null);
  const [voiceLang, setVoiceLang] = useState("en");
  const [summary, setSummary] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [error, setError] = useState("");
  const [ragas, setRagas] = useState<any[]>(DEFAULT_RAGAS);
  const [windDownActive, setWindDownActive] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const recognitionRef = useRef<any>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const loadProfiles = useCallback(async () => {
    setLoadingProfiles(true);
    try {
      const ps = await api.listProfiles();
      const list = Array.isArray(ps) ? ps : [];
      setProfiles(list);
      setError("");
      const savedId =
        typeof window !== "undefined"
          ? Number(localStorage.getItem("swar_active_profile_id") || 0)
          : 0;
      if (savedId && list.some((p) => p.id === savedId)) {
        setSelectedProfileId(savedId);
      } else if (list.length && !selectedProfileId) {
        setSelectedProfileId(list[0].id);
      }
    } catch (e: any) {
      setProfiles([]);
      setError(e?.message || "Unable to load profiles right now.");
    } finally {
      setLoadingProfiles(false);
    }
  }, [selectedProfileId]);

  useEffect(() => {
    loadProfiles();
    api
      .listRagas()
      .then((list) => {
        if (Array.isArray(list) && list.length) setRagas(list);
      })
      .catch(() => {});
  }, [loadProfiles]);

  const selectProfile = useCallback(
    (id: number) => {
      const cleanId = id || null;
      setSelectedProfileId(cleanId);
      if (typeof window !== "undefined" && cleanId) {
        localStorage.setItem("swar_active_profile_id", String(cleanId));
      }
      const p = profiles.find((x) => x.id === cleanId) || null;
      setProfile(p);
      setVoiceLang(p?.preferred_language || "en");
      setSession(null);
      setTurns([]);
      setAssistantText("");
      setElderTranscript("");
      setFinalTranscript("");
      setEscalation(null);
      setSummary("");
    },
    [profiles]
  );

  useEffect(() => {
    if (selectedProfileId) {
      const p = profiles.find((x) => x.id === selectedProfileId) || null;
      setProfile(p);
      setVoiceLang(p?.preferred_language || "en");
    }
  }, [selectedProfileId, profiles]);

  const browserSpeak = useCallback((text: string, lang: string) => {
    if (!("speechSynthesis" in window)) {
      setMode("idle");
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === "en" ? "en-IN" : `${lang}-IN`;
    u.rate = 0.95;
    u.onend = () => setMode("idle");
    u.onerror = () => setMode("idle");
    window.speechSynthesis.speak(u);
  }, []);

  const speakText = useCallback(
    async (text: string, lang: string) => {
      if (!text) return;
      if (windDownActive) setWindDownActive(false);
      setMode("speaking");
      try {
        const blob = await api.synthesizeSpeech(text, lang);
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.onended = () => {
          URL.revokeObjectURL(url);
          setMode("idle");
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          browserSpeak(text, lang);
        };
        await audio.play();
      } catch {
        browserSpeak(text, lang);
      }
    },
    [browserSpeak, windDownActive]
  );

  const ensureSession = useCallback(async () => {
    if (session?.id) return session;
    const activeProfileId = selectedProfileId || profiles[0]?.id;
    if (!activeProfileId) {
      setError("Please create or select an elder profile first on the Profiles page.");
      return null;
    }
    const started = await api.startSession(activeProfileId);
    setSession(started);
    setTurns([]);
    setAssistantText(started.reply_text || "");
    setVoiceLang(started.language || voiceLang);
    setMeds(
      (started.medications_to_confirm || []).map((m: any) => ({
        id: m.id,
        name: m.name,
        dosage: m.dosage,
        time_slot: m.time_slot,
        spoken_alias: m.spoken_alias,
        checked: false,
      }))
    );
    return started;
  }, [session, selectedProfileId, profiles, voiceLang]);

  const startSession = useCallback(async () => {
    const activeProfileId = selectedProfileId || profiles[0]?.id;
    if (!activeProfileId) {
      setError("Please create or select an elder profile first.");
      return;
    }
    setMode("analyzing");
    setError("");
    try {
      const started = await api.startSession(activeProfileId);
      setSession(started);
      setTurns([]);
      setAssistantText(started.reply_text || "");
      setVoiceLang(started.language || voiceLang);
      setMeds(
        (started.medications_to_confirm || []).map((m: any) => ({
          id: m.id,
          name: m.name,
          dosage: m.dosage,
          time_slot: m.time_slot,
          spoken_alias: m.spoken_alias,
          checked: false,
        }))
      );
      if (started.reply_text) {
        await speakText(started.reply_text, started.language || voiceLang);
      }
      setMode("idle");
    } catch (e: any) {
      setError(e?.message || "Could not start check-in");
      setMode("idle");
    }
  }, [selectedProfileId, profiles, voiceLang, speakText]);

  const toggleMed = useCallback((id: number, taken: boolean) => {
    setMeds((prev) => prev.map((m) => (m.id === id ? { ...m, checked: taken } : m)));
    api.checkInMedication(id, taken).catch(() => {});
  }, []);

  const acknowledgeEscalation = useCallback(() => {
    setEscalation(null);
    if (session?.id) {
      api.listTurns(session.id).then(setTurns).catch(() => {});
    }
  }, [session?.id]);

  const sendMessage = useCallback(
    async (text: string, confidence?: number, lang?: string) => {
      const clean = text.trim();
      if (!clean) return;
      setError("");
      setMode("analyzing");
      setElderTranscript(clean);
      setFinalTranscript((p) => (p ? `${p} ${clean}` : clean));
      try {
        const activeSession = await ensureSession();
        if (!activeSession?.id) {
          setMode("idle");
          return;
        }
        const out = await api.sendMessage(activeSession.id, {
          text: clean,
          asr_confidence: confidence ?? 0.96,
          snr_db: snr || 28,
          language: lang || voiceLang,
          input_source: inputSource,
        });
        setAssistantText(out.reply_text || "");
        setVoiceLang(out.language || voiceLang);
        setSummary(out.summary || "");
        if (out.escalation) {
          setEscalation({
            active: true,
            instruction: out.escalation.instruction,
            emergencyContact:
              out.escalation.call_emergency || profile?.emergency_contact || "112",
          });
        }
        try {
          setTurns(await api.listTurns(activeSession.id));
        } catch {}
        if (out.reply_text) {
          await speakText(out.reply_text, out.language || voiceLang);
        } else {
          setMode("idle");
        }
      } catch (e: any) {
        setError(e?.message || "Could not send message");
        setMode("idle");
      }
    },
    [ensureSession, voiceLang, snr, profile, inputSource, speakText]
  );

  const handleTranscribe = useCallback(
    async (blob: Blob) => {
      setMode("analyzing");
      const spokenFallback = (elderTranscript || finalTranscript || "").trim();
      try {
        const asr = await api.transcribeAudio(blob, voiceLang);
        const asrText = (asr?.transcript || "").trim();
        const hasAsrConfidence = typeof asr?.confidence === "number" && asr.confidence > 0;
        const transcript = asrText && (hasAsrConfidence || !spokenFallback) ? asrText : spokenFallback;
        const effectiveConf = transcript === spokenFallback && !hasAsrConfidence ? 0.88 : (asr?.confidence ?? 0.9);
        if (transcript) {
          await sendMessage(transcript, effectiveConf, voiceLang || asr?.language || "en");
        } else {
          setError("No speech detected or transcription returned empty. Try typing or speaking closer to the mic.");
          setMode("idle");
        }
      } catch (e: any) {
        if (spokenFallback) {
          await sendMessage(spokenFallback, 0.88, voiceLang);
        } else {
          setError(e?.message || "Audio transcription failed. Check backend/CORS or type your message below.");
          setMode("idle");
        }
      }
    },
    [sendMessage, voiceLang, elderTranscript, finalTranscript]
  );

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }, []);

  const startRecording = useCallback(async () => {
    setError("");
    setElderTranscript("");
    if (windDownActive) setWindDownActive(false);
    setMode("listening");
    setIsRecording(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        analyserRef.current = analyser;
        const data = new Uint8Array(analyser.frequencyBinCount);
        const meter = () => {
          analyser.getByteFrequencyData(data);
          const avg = data.length
            ? data.reduce((a: number, b: number) => a + b, 0) / data.length
            : 0;
          const safeAvg = Number.isFinite(avg) ? avg : 0;
          setVolume(Math.min(1, Math.max(0, safeAvg / 160)));
          setSnr(Math.min(60, Math.max(0, (safeAvg - 40) / 2)));
          if (streamRef.current) {
            rafRef.current = requestAnimationFrame(meter);
          }
        };
        rafRef.current = requestAnimationFrame(meter);
      }
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      const rec = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = rec;
      const chunks: Blob[] = [];
      rec.ondataavailable = (e: any) => {
        if (e.data && e.data.size) chunks.push(e.data);
      };
      rec.onstop = async () => {
        setIsRecording(false);
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
          try {
            await audioCtxRef.current.close();
          } catch {}
        }
        audioCtxRef.current = null;
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
        setVolume(0);
        setSnr(0);
        const blob = new Blob(chunks, { type: mimeType || "audio/webm" });
        await handleTranscribe(blob);
      };
      rec.start(200);
    } catch (e: any) {
      setError("Microphone access failed: " + (e?.message || String(e)));
      setMode("idle");
      setIsRecording(false);
    }
  }, [handleTranscribe, windDownActive]);

  const handleMicToggle = useCallback(async () => {
    if (isRecording) {
      stopRecording();
      return;
    }
    if (!session?.id) {
      await ensureSession();
    }
    startRecording();
  }, [session?.id, ensureSession, isRecording, startRecording, stopRecording]);

  useEffect(() => {
    if (!isRecording) return;
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    const rec = new SpeechRecognition();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = voiceLang === "en" ? "en-IN" : `${voiceLang}-IN`;
    recognitionRef.current = rec;
    rec.onresult = (e: any) => {
      let finalChunk = "";
      let interimChunk = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const chunk = e.results[i][0].transcript;
        if (e.results[i].isFinal) {
          finalChunk += ` ${chunk.trim()}`;
        } else {
          interimChunk += chunk;
        }
      }
      if (finalChunk.trim()) {
        setFinalTranscript((p) => (p ? `${p} ${finalChunk.trim()}` : finalChunk.trim()));
      }
      const combined = `${finalChunk} ${interimChunk}`.trim();
      if (combined) {
        setElderTranscript(combined);
      }
    };
    rec.onend = () => {
      if (isRecording) {
        try {
          rec.start();
        } catch {}
      }
    };
    try {
      rec.start();
    } catch {}
    return () => {
      try {
        rec.stop();
      } catch {}
      recognitionRef.current = null;
    };
  }, [isRecording, voiceLang]);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 pt-8 sm:px-6">
        <section className="glass-card p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                {t.badge}
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                {t.title}
              </h1>
              <p className="mt-1 text-sm text-slate-600">{t.subtitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200 bg-slate-50/90 p-3">
              <div className="min-w-[200px]">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {t.elderProfile}
                </span>
                <select
                  value={selectedProfileId ?? ""}
                  onChange={(e) => selectProfile(Number(e.target.value))}
                  className="w-full"
                >
                  <option value="">
                    {loadingProfiles ? "..." : profiles.length ? t.selectProfile : t.noProfile}
                  </option>
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.elder_name} ({p.age}y)
                    </option>
                  ))}
                </select>
              </div>

              <Link href="/profile" className="secondary h-[38px] whitespace-nowrap text-xs sm:text-sm">
                <Users className="mr-1.5 h-3.5 w-3.5 text-indigo-600" /> {t.profilesBtn}
              </Link>

              <button
                type="button"
                onClick={loadProfiles}
                disabled={loadingProfiles}
                className="secondary h-[38px] whitespace-nowrap text-xs sm:text-sm"
              >
                <RefreshCw className={`mr-1.5 h-3.5 w-3.5 text-slate-600 ${loadingProfiles ? "animate-spin" : ""}`} />
                {t.refreshBtn}
              </button>
            </div>
          </div>

          {error && (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-700">
              <span>{error}</span>
              <button type="button" onClick={() => setError("")} className="shrink-0 font-semibold underline">
                Close
              </button>
            </div>
          )}
        </section>

        <section className="glass-card p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <h2 className="text-xl font-bold text-slate-900">{t.voiceAgentTitle}</h2>
              <p className="mt-0.5 text-sm text-slate-600">{t.voiceAgentSubtitle}</p>
            </div>

            {profile ? (
              <div className="flex items-center gap-2.5">
                <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
                  {profile.elder_name} · {profile.age}y
                </span>
                <button
                  type="button"
                  onClick={startSession}
                  disabled={!!session || escalation?.active || mode === "analyzing"}
                  className="primary"
                >
                  {session ? t.activeSession : t.startCheckIn}
                </button>
              </div>
            ) : (
              <Link href="/profile" className="primary whitespace-nowrap">
                {t.openProfiles} <ArrowUpRight className="ml-1 h-4 w-4" />
              </Link>
            )}
          </div>

          {escalation?.active ? (
            <div className="mt-6">
              <UrgentEscalationCard
                instruction={escalation.instruction}
                emergencyContact={profile?.emergency_contact || "112"}
                onCallEmergency={() => {
                  const num = escalation.emergencyContact || profile?.emergency_contact || "112";
                  location.href = `tel:${num}`;
                }}
                onAcknowledge={acknowledgeEscalation}
              />
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              <div className="flex flex-col items-center rounded-2xl border border-slate-200/80 bg-slate-50/80 p-6 lg:col-span-5">
                <VoiceOrb
                  mode={mode}
                  amplitude={volume}
                  label={
                    mode === "idle"
                      ? profile
                        ? t.tapToSpeak
                        : t.startToBegin
                      : mode
                  }
                  onMicToggle={handleMicToggle}
                  micOn={isRecording}
                />

                <div className="mt-5 flex w-full max-w-xs items-center gap-3 text-xs text-slate-500">
                  <span>Voice</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-75"
                      style={{ width: `${Math.round(volume * 100)}%` }}
                    />
                  </div>
                  <span className="font-mono text-[11px]">{Math.round(snr)} dB</span>
                </div>

                <div className="mt-4 inline-flex items-center rounded-xl border border-slate-200 bg-white p-1">
                  <button
                    type="button"
                    onClick={() => setInputSource("wispr_flow")}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                      inputSource === "wispr_flow"
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Wispr Flow
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputSource("mic_whisper")}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                      inputSource === "mic_whisper"
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Microphone
                  </button>
                </div>
              </div>

              <div className="space-y-4 lg:col-span-7">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
                  <div className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-500">
                    {t.elderSpoke}
                  </div>
                  <div className="elder-text">
                    {elderTranscript || finalTranscript || t.waitingVoice}
                  </div>
                </div>

                {assistantText && (
                  <div className="rounded-2xl border border-indigo-200 bg-indigo-50/55 p-4 sm:p-5">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-indigo-900">
                        {t.companionReply}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakText(assistantText, voiceLang)}
                        className="secondary py-1 px-2.5 text-xs"
                      >
                        <Volume2 className="mr-1 h-3.5 w-3.5 text-indigo-600" /> {t.replay}
                      </button>
                    </div>
                    <div className="elder-text">{assistantText}</div>
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!draftUtterance.trim()) return;
                    const text = draftUtterance;
                    setDraftUtterance("");
                    sendMessage(text, 0.98, voiceLang);
                  }}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <input
                    value={draftUtterance}
                    onChange={(e) => setDraftUtterance(e.target.value)}
                    placeholder="Type or dictate with Wispr Flow..."
                    className="flex-1"
                  />
                  <button
                    type="submit"
                    disabled={!draftUtterance.trim() || mode === "analyzing"}
                    className="primary shrink-0 text-xs sm:text-sm"
                  >
                    <Send className="mr-1.5 h-3.5 w-3.5" /> Send
                  </button>
                </form>

                {meds.length > 0 && (
                  <div className="pt-1">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        {t.medCheckOff}
                      </span>
                      <span className="text-xs text-slate-500">
                        {meds.filter((m) => m.checked).length}/{meds.length}
                      </span>
                    </div>
                    <MedicationPills meds={meds} onToggle={toggleMed} />
                  </div>
                )}

                {summary && (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                    <div className="mb-1 text-xs font-bold uppercase tracking-wider text-emerald-900">
                      {t.summaryTitle}
                    </div>
                    <div className="text-sm leading-relaxed text-slate-800">{summary}</div>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <section className="glass-card space-y-4 p-5 sm:p-6 lg:col-span-8">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{t.careSummaryTitle}</h2>
              <p className="mt-0.5 text-sm text-slate-600">{t.careOverview}</p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-slate-50">
                <div className="flex h-36 items-center justify-center border-b border-indigo-100/80 bg-gradient-to-br from-indigo-50 via-white to-slate-50 px-4">
                  <svg viewBox="0 0 240 110" className="h-28 w-full max-w-[220px]" aria-hidden="true">
                    <circle cx="72" cy="42" r="18" fill="#c7d2fe" />
                    <path d="M44 88c2-15 14-24 28-24s26 9 28 24" fill="#4f46e5" opacity="0.85" />
                    <circle cx="164" cy="44" r="16" fill="#a7f3d0" />
                    <path d="M138 88c2-14 13-22 26-22s24 8 26 22" fill="#0d9488" opacity="0.85" />
                    <path d="M104 42h32M114 33l-10 9 10 9M126 33l10 9-10 9" stroke="#334155" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                  </svg>
                </div>
                <div className="p-3.5">
                  <div className="text-sm font-semibold text-slate-900">{t.careCheckinLabel}</div>
                  <p className="mt-0.5 text-xs text-slate-600">{t.careCheckinDesc}</p>
                </div>
              </div>
              <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-slate-50">
                <div className="flex h-36 items-center justify-center border-b border-emerald-100/80 bg-gradient-to-br from-emerald-50 via-white to-slate-50 px-4">
                  <svg viewBox="0 0 240 110" className="h-28 w-full max-w-[220px]" aria-hidden="true">
                    <rect x="52" y="28" width="64" height="54" rx="10" fill="#ffffff" stroke="#0d9488" strokeWidth="2.5" />
                    <path d="M84 43v24M72 55h24" stroke="#0d9488" strokeWidth="3" strokeLinecap="round" />
                    <rect x="134" y="34" width="54" height="20" rx="10" fill="#e0e7ff" stroke="#4f46e5" strokeWidth="2" />
                    <rect x="134" y="62" width="42" height="16" rx="8" fill="#d1fae5" stroke="#059669" strokeWidth="2" />
                  </svg>
                </div>
                <div className="p-3.5">
                  <div className="text-sm font-semibold text-slate-900">{t.careMedsLabel}</div>
                  <p className="mt-0.5 text-xs text-slate-600">{t.careMedsDesc}</p>
                </div>
              </div>
            </div>
          </section>

          <aside className="space-y-6 lg:col-span-4">
            <div className="glass-card space-y-4 p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="h-5 w-5 text-indigo-600" />
                  <h3 className="text-base font-bold text-slate-900">{t.safetyTitle}</h3>
                </div>
                <Link
                  href="/caregiver"
                  className="inline-flex items-center text-xs font-semibold text-indigo-700 hover:underline"
                >
                  Caregiver <ArrowUpRight className="ml-0.5 h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Turns</span>
                  <span className="font-semibold text-slate-800">{turns.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{t.emergencyLine}</span>
                  <a
                    href={`tel:${profile?.emergency_contact || "112"}`}
                    className="inline-flex items-center gap-1 font-semibold text-red-600 hover:underline"
                  >
                    <PhoneCall className="h-3 w-3" /> {profile?.emergency_contact || "112"}
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={mode === "analyzing"}
                  onClick={() =>
                    sendMessage("I took my morning medicine and slept well.", 0.98, "en")
                  }
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                >
                  {t.routineBtn}
                </button>
                <button
                  type="button"
                  disabled={mode === "analyzing"}
                  onClick={() =>
                    sendMessage(
                      "I am having severe chest pain and feeling very dizzy right now.",
                      0.98,
                      "en"
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                >
                  <ShieldAlert className="h-3 w-3" /> {t.urgentBtn}
                </button>
                <button
                  type="button"
                  disabled={!assistantText}
                  onClick={() => speakText(assistantText, voiceLang)}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-medium text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                >
                  <Mic className="h-3 w-3" /> {t.speakReplyBtn}
                </button>
              </div>
            </div>

            <WindDown
              ragas={ragas}
              active={windDownActive}
              onToggle={() => setWindDownActive((v) => !v)}
            />
          </aside>
        </div>
      </main>

      <BottomLanguageBar lang={uiLang} onChange={setUiLang} label={t.bottomLangHint} />
    </div>
  );
}
