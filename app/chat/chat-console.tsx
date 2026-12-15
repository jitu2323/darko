"use client";

import { FormEvent, useState } from "react";
import { Bot, Send, Sparkles } from "lucide-react";

type Agent = { id: string; name: string; summary: string };
type Message = { role: "user" | "assistant"; content: string };

export default function ChatConsole({ agents, initialAgent }: { agents: Agent[]; initialAgent: string }) {
  const [agentId, setAgentId] = useState(initialAgent);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const activeAgent = agents.find((agent) => agent.id === agentId) ?? agents[0];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = input.trim();
    if (!content || loading || content.length > 4000) return;

    const nextMessages = [...messages, { role: "user" as const, content }];
    setMessages(nextMessages);
    setInput("");
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId, messages: nextMessages.slice(-12) }),
      });
      const data = await response.json() as { message?: string; error?: string };
      if (!response.ok || !data.message) {
        setError(data.error || "DARKO could not complete the request.");
      } else {
        setMessages([...nextMessages, { role: "assistant", content: data.message }]);
      }
    } catch {
      setError("Connection failed. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="flex min-h-[calc(100vh-4rem)] flex-col overflow-hidden rounded-3xl border border-[var(--line)] bg-[var(--panel)]">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] p-5 sm:p-6">
        <div className="flex items-center gap-3"><div className="grid size-11 place-items-center rounded-2xl bg-cyan-300/10 text-cyan-200"><Bot size={22} /></div><div><div className="text-lg font-semibold tracking-[0.14em]">DARKO AI</div><p className="text-xs text-slate-400">{activeAgent.summary}</p></div></div>
        <select value={agentId} onChange={(event) => { setAgentId(event.target.value); setMessages([]); setError(""); }} className="rounded-xl border border-[var(--line)] bg-slate-950 px-3 py-2.5 text-xs text-slate-200" aria-label="Select agent">
          {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
        </select>
      </header>
      <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-7">
        {!messages.length && <div className="mx-auto mt-12 max-w-xl text-center"><Sparkles className="mx-auto text-cyan-200" size={28} /><h1 className="mt-4 text-2xl font-semibold">What should we work on?</h1><p className="mt-2 text-sm leading-6 text-slate-400">Use DARKO to analyze a business problem, draft outreach, or plan delivery. The agent cannot access external accounts or execute actions.</p><div className="mt-6 grid gap-2 text-left sm:grid-cols-2"><button onClick={() => setInput("Help me prioritize the next 3 business tasks for TASKMINT LAB JB.")} className="rounded-xl border border-[var(--line)] p-3 text-xs text-slate-300 hover:bg-white/5">Prioritize my next tasks</button><button onClick={() => setInput("Draft a respectful WhatsApp outreach message for a local business website offer.")} className="rounded-xl border border-[var(--line)] p-3 text-xs text-slate-300 hover:bg-white/5">Draft a sales message</button></div></div>}
        {messages.map((message, index) => <div key={index} className={message.role === "user" ? "ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-cyan-200 px-4 py-3 text-sm leading-6 text-slate-950" : "mr-auto max-w-[90%] whitespace-pre-wrap rounded-2xl rounded-bl-sm border border-[var(--line)] bg-black/20 px-4 py-3 text-sm leading-6 text-slate-200"}>{message.content}</div>)}
        {loading && <div className="text-xs text-slate-500">DARKO is thinking…</div>}
        {error && <p role="alert" className="rounded-xl border border-amber-300/20 bg-amber-300/10 p-3 text-sm text-amber-100">{error}</p>}
      </div>
      <form onSubmit={submit} className="border-t border-[var(--line)] p-4 sm:p-5">
        <div className="flex items-end gap-2 rounded-2xl border border-[var(--line)] bg-slate-950/60 p-2">
          <textarea value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} rows={2} maxLength={4000} placeholder="Message DARKO…" className="max-h-40 min-h-12 flex-1 resize-y bg-transparent p-2 text-sm text-white outline-none placeholder:text-slate-600" />
          <button type="submit" disabled={loading || !input.trim()} aria-label="Send message" className="grid size-10 shrink-0 place-items-center rounded-xl bg-cyan-200 text-slate-950 disabled:opacity-40"><Send size={17} /></button>
        </div>
        <p className="mt-2 text-[10px] text-slate-500">Chat history is kept in this browser session only. No external action is performed.</p>
      </form>
    </section>
  );
}
