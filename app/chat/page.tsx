"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bot, LoaderCircle, Plus, Send } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Trace = { agent: string; tool: string; ok: boolean };
type Msg = { id: string; role: "user" | "assistant"; content: string; trace?: Trace[] };
type Conv = { id: string; title: string };

export default function ChatPage() {
  const clientRef = useRef<ReturnType<typeof createClient> | null>(null);
  const getSupabase = useCallback(() => (clientRef.current ??= createClient()), []);
  const [convs, setConvs] = useState<Conv[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const loadConvs = useCallback(async () => {
    const { data, error: e } = await getSupabase().from("conversations").select("id,title").order("updated_at", { ascending: false }).limit(50);
    if (e) setError("Could not load conversations. Have the database migrations been applied?");
    else setConvs(data ?? []);
  }, [getSupabase]);

  const open = useCallback(async (id: string | null) => {
    setActive(id);
    setError("");
    if (!id) return setMsgs([]);
    const { data } = await getSupabase().from("messages").select("id,role,content").eq("conversation_id", id).order("created_at");
    setMsgs((data as Msg[]) ?? []);
  }, [getSupabase]);

  useEffect(() => { void loadConvs(); }, [loadConvs]);
  useEffect(() => { const q = new URLSearchParams(window.location.search).get("q"); if (q) setInput(q.slice(0, 4000)); }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, busy]);

  async function send(ev: FormEvent) {
    ev.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setBusy(true);
    setError("");
    setMsgs((m) => [...m, { id: `tmp-${Date.now()}`, role: "user", content: text }]);
    setInput("");
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, conversationId: active }),
      });
      const data = await res.json();
      if (data.conversationId && !active) setActive(data.conversationId);
      if (!res.ok) setError(data.error ?? "Something went wrong.");
      else setMsgs((m) => [...m, { id: `a-${Date.now()}`, role: "assistant", content: data.reply, trace: data.trace }]);
      void loadConvs();
    } catch {
      setError("Network error. Your message may not have been sent.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto grid min-h-screen max-w-6xl gap-4 p-4 md:grid-cols-[260px_1fr]">
      <aside className="rounded-3xl border border-[var(--line)] bg-[var(--panel)] p-4">
        <Link href="/" className="flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200"><ArrowLeft size={14} /> Dashboard</Link>
        <button onClick={() => void open(null)} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-200 px-3 py-2 text-sm font-semibold text-slate-950"><Plus size={15} /> New chat</button>
        <ul className="mt-4 space-y-1 text-sm">
          {convs.map((c) => (
            <li key={c.id}><button onClick={() => void open(c.id)} className={`w-full truncate rounded-lg px-3 py-2 text-left ${active === c.id ? "bg-cyan-200/15 text-cyan-100" : "text-slate-400 hover:bg-white/5"}`}>{c.title}</button></li>
          ))}
          {convs.length === 0 && <li className="px-3 py-2 text-xs text-slate-500">No conversations yet.</li>}
        </ul>
      </aside>
      <section className="flex min-h-[80vh] flex-col rounded-3xl border border-[var(--line)] bg-[var(--panel)] p-4 sm:p-6">
        <div className="flex-1 space-y-4 overflow-y-auto">
          {msgs.length === 0 && <div className="grid h-full place-items-center text-center text-sm text-slate-500"><div><Bot className="mx-auto mb-3 text-cyan-200" />Talk to DARKO in Bangla or English.<br />It works with your leads, projects and tasks. External actions need your approval.</div></div>}
          {msgs.map((m) => (
            <div key={m.id} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6 ${m.role === "user" ? "bg-cyan-200/15 text-cyan-50" : "bg-black/25 text-slate-200"}`}>{m.content}
                {m.trace && m.trace.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-white/10 pt-2 text-[11px]">
                    {m.trace.map((t, i) => <span key={i} className={`rounded-full px-2 py-0.5 ${t.ok ? "bg-cyan-200/10 text-cyan-200" : "bg-rose-300/10 text-rose-200"}`}>{t.agent}: {t.tool}{t.ok ? "" : " (failed)"}</span>)}
                    {m.trace.some((t) => t.tool === "request_outreach_approval" && t.ok) && <Link href="/approvals" className="rounded-full bg-emerald-300/15 px-2 py-0.5 text-emerald-200 underline">Review pending approval</Link>}
                  </div>
                )}
              </div>
            </div>
          ))}
          {busy && <div className="flex items-center gap-2 text-xs text-slate-500"><LoaderCircle size={14} className="animate-spin" /> DARKO is thinking…</div>}
          <div ref={endRef} />
        </div>
        {error && <p role="alert" className="mt-3 rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-xs text-amber-100">{error}</p>}
        <form onSubmit={send} className="mt-4 flex gap-2">
          <input value={input} onChange={(e) => setInput(e.target.value)} maxLength={4000} placeholder="DARKO-কে কিছু জিজ্ঞেস করো…" aria-label="Message" className="flex-1 rounded-xl border border-[var(--line)] bg-black/20 px-4 py-3 text-sm text-white outline-none focus:border-cyan-200/50" />
          <button disabled={busy || !input.trim()} className="inline-flex items-center gap-2 rounded-xl bg-cyan-200 px-4 py-3 text-sm font-semibold text-slate-950 disabled:opacity-40"><Send size={15} /> Send</button>
        </form>
      </section>
    </main>
  );
}