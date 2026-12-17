"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Mic, MicOff, PhoneOff, Square, Volume2, VolumeX, Wifi, WifiOff } from "lucide-react";
import { cleanForSpeech, pickVoice, splitForSpeech, type VoiceLang } from "@/lib/voice";

type Phase = "idle" | "listening" | "thinking" | "speaking";
type Line = { id: number; role: "user" | "assistant"; text: string };
interface RecEvent { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }
interface Rec {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: RecEvent) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
  onspeechstart: (() => void) | null; onspeechend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type RecCtor = new () => Rec;
const getCtor = (): RecCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
const FATAL = new Set(["not-allowed", "service-not-allowed", "audio-capture", "language-not-supported"]);

export default function VoicePage() {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [lang, setLang] = useState<VoiceLang>("bn-BD");
  const [active, setActive] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [micMuted, setMicMuted] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [hearing, setHearing] = useState(false);
  const [interim, setInterim] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [online, setOnline] = useState(true);

  const activeRef = useRef(false);
  const busyRef = useRef(false);
  const micMutedRef = useRef(false);
  const voiceMutedRef = useRef(false);
  const langRef = useRef<VoiceLang>("bn-BD");
  const convRef = useRef<string | null>(null);
  const recRef = useRef<Rec | null>(null);
  const idRef = useRef(0);
  const listenRef = useRef<() => void>(() => {});
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setSupported(getCtor() !== null); setOnline(navigator.onLine); }, []);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [lines, interim]);
  useEffect(() => () => { activeRef.current = false; recRef.current?.abort(); window.speechSynthesis?.cancel(); }, []);

  const resume = useCallback(() => {
    busyRef.current = false;
    if (activeRef.current) { setPhase("listening"); window.setTimeout(() => listenRef.current(), 250); } else setPhase("idle");
  }, []);

  const speak = useCallback((text: string) => {
    const synth = window.speechSynthesis;
    if (!synth || voiceMutedRef.current) return resume();
    synth.cancel();
    const chunks = splitForSpeech(cleanForSpeech(text));
    if (chunks.length === 0) return resume();
    const voice = pickVoice(synth.getVoices(), langRef.current);
    if (!voice) setNotice(`No ${langRef.current === "bn-BD" ? "Bangla" : "English"} voice is installed on this device, so the default voice is used and pronunciation may be poor.`);
    setPhase("speaking");
    chunks.forEach((c, i) => {
      const u = new SpeechSynthesisUtterance(c);
      u.lang = langRef.current;
      if (voice) u.voice = voice;
      if (i === chunks.length - 1) { u.onend = () => resume(); u.onerror = () => resume(); }
      synth.speak(u);
    });
  }, [resume]);

  const send = useCallback(async (text: string) => {
    busyRef.current = true;
    setPhase("thinking");
    setLines((l) => [...l, { id: ++idRef.current, role: "user", text }]);
    try {
      const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: text, conversationId: convRef.current }) });
      const data = await res.json();
      if (data.conversationId) convRef.current = data.conversationId;
      if (!res.ok) { setError(data.error ?? "Something went wrong."); return resume(); }
      setError("");
      setLines((l) => [...l, { id: ++idRef.current, role: "assistant", text: data.reply }]);
      speak(data.reply);
    } catch {
      setError("Network error. Check your connection."); resume();
    }
  }, [resume, speak]);

  const listen = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor || !activeRef.current || micMutedRef.current || busyRef.current || recRef.current) return;
    const rec = new Ctor();
    rec.lang = langRef.current; rec.interimResults = true; rec.continuous = false;
    let finalText = "";
    rec.onspeechstart = () => setHearing(true);
    rec.onspeechend = () => setHearing(false);
    rec.onresult = (e) => {
      let interimText = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript; else interimText += r[0].transcript;
      }
      setInterim(interimText);
    };
    rec.onerror = (e) => {
      if (FATAL.has(e.error)) {
        activeRef.current = false; setActive(false); setPhase("idle");
        setError(e.error === "not-allowed" || e.error === "service-not-allowed" ? "Microphone access is blocked. Allow it in your browser settings and start again." : e.error === "audio-capture" ? "No microphone was found." : "This language is not supported by your browser's speech recognition.");
      } else if (e.error === "network") setError("Speech recognition lost its network connection.");
    };
    rec.onend = () => {
      recRef.current = null; setHearing(false); setInterim("");
      const text = finalText.trim();
      if (text && activeRef.current) void send(text);
      else if (activeRef.current && !busyRef.current && !micMutedRef.current) window.setTimeout(() => listenRef.current(), 300);
    };
    recRef.current = rec;
    try { rec.start(); setPhase("listening"); } catch { recRef.current = null; }
  }, [send]);
  useEffect(() => { listenRef.current = listen; }, [listen]);

  function start() {
    setError(""); setNotice("");
    activeRef.current = true; setActive(true); busyRef.current = false;
    window.speechSynthesis?.getVoices();
    listen();
  }
  function end() {
    activeRef.current = false; setActive(false); setPhase("idle"); setHearing(false); setInterim("");
    recRef.current?.abort(); recRef.current = null;
    window.speechSynthesis?.cancel(); busyRef.current = false;
  }
  function stopSpeaking() { if (phase === "speaking") { window.speechSynthesis.cancel(); resume(); } }
  function toggleMic() {
    const next = !micMuted; micMutedRef.current = next; setMicMuted(next);
    if (next) { recRef.current?.abort(); recRef.current = null; setHearing(false); setInterim(""); } else listen();
  }
  function toggleVoice() {
    const next = !voiceMuted; voiceMutedRef.current = next; setVoiceMuted(next);
    if (next && phase === "speaking") stopSpeaking();
  }

  const label = { idle: "Not in a session", listening: micMuted ? "Mic muted" : "Listening…", thinking: "DARKO is thinking…", speaking: "DARKO is speaking…" }[phase];
  const btn = "inline-flex items-center gap-2 rounded-xl border border-[var(--line)] px-4 py-2 text-sm text-slate-200 hover:bg-white/5 disabled:opacity-40";

  return (
    <main className="mx-auto max-w-3xl p-4 sm:p-6">
      <Link href="/" className="flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200"><ArrowLeft size={14} /> Dashboard</Link>
      <h1 className="mt-4 text-2xl font-semibold">Live voice</h1>
      <p className="mt-1 text-sm text-slate-400">Talk to DARKO in Bangla or English. It uses the same chat, agents and approval rules as the text chat.</p>

      {supported === false && <p role="alert" className="mt-4 rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-sm text-amber-100">Your browser does not support speech recognition. Use Chrome or Edge on Windows or Android, or use the text chat.</p>}
      {error && <p role="alert" className="mt-4 rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-sm text-amber-100">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl border border-cyan-200/20 bg-cyan-200/10 p-3 text-sm text-cyan-100">{notice}</p>}

      <section className="mt-6 rounded-3xl border border-[var(--line)] bg-[var(--panel)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2" aria-live="polite">
            <span className={`size-3 rounded-full ${hearing ? "animate-pulse bg-emerald-300" : phase === "listening" && !micMuted ? "bg-cyan-300" : phase === "speaking" ? "animate-pulse bg-violet-300" : "bg-slate-600"}`} />
            <span className="text-slate-300">{label}</span>
          </div>
          <div className="flex items-center gap-4 text-slate-400">
            <span className="inline-flex items-center gap-1">{micMuted || !active ? <MicOff size={13} /> : <Mic size={13} />} Mic {!active ? "off" : micMuted ? "muted" : "on"}</span>
            <span className="inline-flex items-center gap-1">{online ? <Wifi size={13} /> : <WifiOff size={13} />} {online ? "Online" : "Offline"}</span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {!active
            ? <button onClick={start} disabled={supported !== true || !online} className="inline-flex items-center gap-2 rounded-xl bg-cyan-200 px-5 py-2 text-sm font-semibold text-slate-950 disabled:opacity-40"><Mic size={16} /> Start session</button>
            : <button onClick={end} className="inline-flex items-center gap-2 rounded-xl bg-rose-300 px-5 py-2 text-sm font-semibold text-slate-950"><PhoneOff size={16} /> End session</button>}
          <button onClick={toggleMic} disabled={!active} className={btn}>{micMuted ? <MicOff size={15} /> : <Mic size={15} />} {micMuted ? "Unmute mic" : "Mute mic"}</button>
          <button onClick={toggleVoice} className={btn}>{voiceMuted ? <VolumeX size={15} /> : <Volume2 size={15} />} {voiceMuted ? "Unmute DARKO" : "Mute DARKO"}</button>
          <button onClick={stopSpeaking} disabled={phase !== "speaking"} className={btn}><Square size={14} /> Stop speaking</button>
          <select aria-label="Language" value={lang} disabled={active} onChange={(e) => { const v = e.target.value as VoiceLang; setLang(v); langRef.current = v; }} className="rounded-xl border border-[var(--line)] bg-black/20 px-3 py-2 text-sm">
            <option value="bn-BD">বাংলা</option><option value="en-US">English</option>
          </select>
        </div>

        <div className="mt-5 max-h-[45vh] min-h-40 space-y-3 overflow-y-auto" aria-label="Transcript">
          {lines.length === 0 && !interim && <p className="py-10 text-center text-sm text-slate-500">The transcript appears here.</p>}
          {lines.map((l) => <div key={l.id} className={l.role === "user" ? "flex justify-end" : "flex justify-start"}><div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm leading-6 ${l.role === "user" ? "bg-cyan-200/15 text-cyan-50" : "bg-black/25 text-slate-200"}`}>{l.text}</div></div>)}
          {interim && <div className="flex justify-end"><div className="max-w-[85%] rounded-2xl bg-cyan-200/5 px-4 py-2 text-sm italic text-slate-400">{interim}</div></div>}
          <div ref={endRef} />
        </div>
      </section>

      <ul className="mt-4 list-disc space-y-1 pl-5 text-xs text-slate-500">
        <li>Your browser&apos;s speech recognition may send audio to the browser maker&apos;s service (for example Google for Chrome).</li>
        <li>While DARKO speaks, the mic is paused so it does not hear itself. Use Stop speaking to interrupt it. Interrupting by voice needs the real-time mode, which is not built yet.</li>
        <li>Bangla speech depends on a Bangla voice being installed on your device. Voice sessions end when you leave this page or lock the screen; phone calls and background voice need a native app.</li>
      </ul>
    </main>
  );
}