"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Send, Volume2, VolumeX } from "lucide-react";

type SpeechAlternativeLike = { transcript: string };
type SpeechResultLike = { isFinal: boolean; length: number; [index: number]: SpeechAlternativeLike };
type SpeechEventLike = { resultIndex: number; results: ArrayLike<SpeechResultLike> };
type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

type Message = { role: "user" | "assistant"; content: string };

export default function VoiceConsole() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [transcript, setTranscript] = useState("");
  const [listening, setListening] = useState(false);
  const [sending, setSending] = useState(false);
  const [speakResponses, setSpeakResponses] = useState(true);
  const [error, setError] = useState("");
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => () => {
    recognitionRef.current?.abort();
    window.speechSynthesis?.cancel();
  }, []);

  function startListening() {
    setError("");
    const speechWindow = window as SpeechWindow;
    const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setError("Speech recognition is not supported in this browser. Use a current version of Chrome or Edge.");
      return;
    }
    if (!window.isSecureContext) {
      setError("Microphone access requires HTTPS or localhost.");
      return;
    }

    try {
      const recognition = new Recognition();
      recognition.lang = "bn-BD";
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.onresult = (event) => {
        const parts: string[] = [];
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          if (event.results[i].isFinal) parts.push(event.results[i][0].transcript);
        }
        if (parts.length) setTranscript((current) => [current, ...parts].filter(Boolean).join(" ").trim());
      };
      recognition.onerror = (event) => {
        setError(event.error === "not-allowed"
          ? "Microphone permission was denied. Allow microphone access in your browser settings."
          : "Speech recognition stopped. You can type the message instead.");
      };
      recognition.onend = () => setListening(false);
      recognitionRef.current = recognition;
      setListening(true);
      recognition.start();
    } catch {
      setListening(false);
      setError("Could not start microphone recognition. Check browser permission and try again.");
    }
  }

  function stopListening() {
    recognitionRef.current?.stop();
    setListening(false);
  }

  async function sendTranscript() {
    const content = transcript.trim();
    if (!content || sending) return;
    const nextMessages = [...messages, { role: "user" as const, content }];
    setMessages(nextMessages);
    setTranscript("");
    setSending(true);
    setError("");

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId: "core", messages: nextMessages.slice(-12) }),
      });
      const data = await response.json() as { message?: string; error?: string };
      if (!response.ok || !data.message) {
        setError(data.error || "DARKO could not complete the request.");
        return;
      }
      setMessages([...nextMessages, { role: "assistant", content: data.message }]);
      if (speakResponses && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(data.message);
        utterance.lang = "bn-BD";
        window.speechSynthesis.speak(utterance);
      }
    } catch {
      setError("Connection failed. Try again.");
    } finally {
      setSending(false);
    }
  }

  function stopSpeaking() {
    window.speechSynthesis?.cancel();
  }

  return (
    <section className="overflow-hidden rounded-3xl border border-[var(--line)] bg-[var(--panel)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] p-5">
        <div><div className="text-sm font-semibold">Voice session</div><p className="mt-1 text-xs text-slate-500">Bangla speech input · DARKO CORE</p></div>
        <label className="flex items-center gap-2 text-xs text-slate-400"><input type="checkbox" checked={speakResponses} onChange={(event) => setSpeakResponses(event.target.checked)} /> Speak replies</label>
      </div>
      <div className="space-y-4 p-5 sm:p-7">
        <div className="grid min-h-40 place-items-center rounded-2xl border border-[var(--line)] bg-slate-950/40 p-6 text-center">
          <div><div className={listening ? "mx-auto grid size-16 place-items-center rounded-full bg-rose-400/15 text-rose-200 ring-1 ring-rose-300/40" : "mx-auto grid size-16 place-items-center rounded-full bg-cyan-300/10 text-cyan-200 ring-1 ring-cyan-200/20"}><Mic size={27} /></div><p className="mt-4 text-sm font-medium">{listening ? "Listening… speak now" : sending ? "DARKO is thinking…" : "Microphone is off"}</p><p className="mt-1 text-xs text-slate-500">Microphone starts only after you press the button.</p></div>
        </div>
        <div className="flex flex-wrap gap-2">
          {listening ? <button type="button" onClick={stopListening} className="inline-flex items-center gap-2 rounded-xl border border-rose-300/30 bg-rose-300/10 px-4 py-3 text-sm text-rose-100"><MicOff size={16} /> Stop listening</button> : <button type="button" onClick={startListening} disabled={sending} className="inline-flex items-center gap-2 rounded-xl bg-cyan-200 px-4 py-3 text-sm font-semibold text-slate-950 disabled:opacity-40"><Mic size={16} /> Start microphone</button>}
          <button type="button" onClick={stopSpeaking} className="inline-flex items-center gap-2 rounded-xl border border-[var(--line)] px-4 py-3 text-sm text-slate-300"><VolumeX size={16} /> Stop audio</button>
          <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-slate-500">{speakResponses ? <Volume2 size={13} /> : <VolumeX size={13} />} {speakResponses ? "Voice replies on" : "Voice replies off"}</span>
        </div>
        <label className="block text-xs font-medium text-slate-400" htmlFor="voice-transcript">Review transcript before sending</label>
        <textarea id="voice-transcript" value={transcript} onChange={(event) => setTranscript(event.target.value)} maxLength={4000} rows={3} placeholder="Your recognized speech will appear here. You can edit it before sending." className="w-full resize-y rounded-2xl border border-[var(--line)] bg-slate-950/50 p-4 text-sm leading-6 text-white outline-none placeholder:text-slate-600" />
        <button type="button" onClick={sendTranscript} disabled={!transcript.trim() || sending || transcript.length > 4000} className="inline-flex items-center gap-2 rounded-xl bg-cyan-200 px-5 py-3 text-sm font-semibold text-slate-950 disabled:opacity-40"><Send size={16} /> Send to DARKO</button>
        {error && <p role="alert" className="rounded-xl border border-amber-300/20 bg-amber-300/10 p-3 text-sm text-amber-100">{error}</p>}
        <div className="space-y-3 border-t border-[var(--line)] pt-5">
          {messages.map((message, index) => <div key={index} className={message.role === "user" ? "ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-cyan-200 px-4 py-3 text-sm leading-6 text-slate-950" : "mr-auto max-w-[90%] whitespace-pre-wrap rounded-2xl rounded-bl-sm border border-[var(--line)] bg-black/20 px-4 py-3 text-sm leading-6 text-slate-200"}>{message.content}</div>)}
        </div>
      </div>
      <div className="border-t border-[var(--line)] bg-black/10 p-4 text-[11px] leading-5 text-slate-500">
        Privacy: DARKO does not record or store microphone audio. Browser speech recognition may process audio through the browser&apos;s speech provider. Review the transcript before sending; sent text is processed by the configured AI provider. This feature performs no external actions.
      </div>
    </section>
  );
}
