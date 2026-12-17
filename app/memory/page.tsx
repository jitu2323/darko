"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BadgeCheck, Download, Pencil, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { MEMORY_CATEGORIES } from "@/lib/memory";

type M = { id: string; category: string; content: string; source: string; verification: string; created_at: string; updated_at: string };
const field = "mt-1 w-full rounded-xl border border-[var(--line)] bg-black/20 px-3 py-2 text-sm text-white outline-none focus:border-cyan-200/50";

export default function MemoryPage() {
  const ref = useRef<ReturnType<typeof createClient> | null>(null);
  const sb = useCallback(() => (ref.current ??= createClient()), []);
  const [rows, setRows] = useState<M[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [category, setCategory] = useState<string>(MEMORY_CATEGORIES[0]);
  const [content, setContent] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: e } = await sb().from("memory_entries").select("*").order("updated_at", { ascending: false }).limit(500);
    if (e) setError("Could not load memory. Have the database migrations been applied?"); else { setRows((data as M[]) ?? []); setError(""); }
    setLoading(false);
  }, [sb]);
  useEffect(() => { void load(); }, [load]);

  async function add(ev: FormEvent) {
    ev.preventDefault();
    const text = content.trim();
    if (!text) return setError("Write something to remember.");
    const { error: e } = await sb().from("memory_entries").insert({ category, content: text, source: "owner", verification: "verified" });
    if (e) return setError("Could not save.");
    setContent(""); await load();
  }
  async function patch(id: string, p: Record<string, string>) {
    const { error: e } = await sb().from("memory_entries").update({ ...p, updated_at: new Date().toISOString() }).eq("id", id);
    if (e) setError("Could not update."); else { setEditId(null); await load(); }
  }
  async function remove(id: string) {
    const { error: e } = await sb().from("memory_entries").delete().eq("id", id);
    setConfirmId(null);
    if (e) setError("Could not delete."); else await load();
  }
  function exportJson() {
    const blob = new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "darko-memory.json"; a.click(); URL.revokeObjectURL(a.href);
  }

  const shown = rows.filter((r) => filter === "all" || (filter === "unverified" ? r.verification === "unverified" : r.category === filter));
  const unverifiedCount = rows.filter((r) => r.verification === "unverified").length;

  return (
    <main className="mx-auto max-w-4xl p-4 sm:p-6">
      <Link href="/" className="flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200"><ArrowLeft size={14} /> Dashboard</Link>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Memory</h1>
        <button onClick={exportJson} disabled={rows.length === 0} className="inline-flex items-center gap-2 rounded-xl border border-[var(--line)] px-3 py-2 text-xs text-slate-300 disabled:opacity-40"><Download size={14} /> Export JSON</button>
      </div>
      <p className="mt-1 text-sm text-slate-400">What DARKO knows. Things DARKO saves itself start as <b>unverified</b> and are never treated as facts until you verify them.</p>
      {error && <p role="alert" className="mt-4 rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-sm text-amber-100">{error}</p>}

      <form onSubmit={add} className="mt-6 grid gap-3 rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5 sm:grid-cols-[200px_1fr_auto] sm:items-end">
        <label className="text-xs text-slate-400">Category<select value={category} onChange={(e) => setCategory(e.target.value)} className={field}>{MEMORY_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="text-xs text-slate-400">Memory<input value={content} maxLength={2000} onChange={(e) => setContent(e.target.value)} className={field} placeholder="e.g. Our main market is Dhaka restaurants" /></label>
        <button className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-200 px-4 py-2 text-sm font-semibold text-slate-950"><Plus size={15} /> Save</button>
      </form>

      <div className="mt-6 flex flex-wrap gap-2 text-xs">
        {["all", "unverified", ...MEMORY_CATEGORIES].map((c) => (
          <button key={c} onClick={() => setFilter(c)} className={`rounded-full border px-3 py-1 ${filter === c ? "border-cyan-200/60 bg-cyan-200/15 text-cyan-100" : "border-[var(--line)] text-slate-400"}`}>{c}{c === "unverified" && unverifiedCount > 0 ? ` (${unverifiedCount})` : ""}</button>
        ))}
      </div>

      <ul className="mt-4 space-y-3">
        {loading && <li className="p-6 text-center text-sm text-slate-500">Loading…</li>}
        {!loading && shown.length === 0 && <li className="rounded-2xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-500">Nothing here yet.</li>}
        {shown.map((m) => (
          <li key={m.id} className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4 text-sm">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="rounded-full bg-white/5 px-2 py-0.5 text-slate-300">{m.category}</span>
              <span className={`rounded-full px-2 py-0.5 ${m.verification === "verified" ? "bg-emerald-300/15 text-emerald-200" : "bg-amber-300/15 text-amber-200"}`}>{m.verification}</span>
              <span className="text-slate-500">by {m.source === "darko" ? "DARKO" : "you"} · {new Date(m.updated_at).toLocaleDateString()}</span>
            </div>
            {editId === m.id
              ? <div className="mt-3"><textarea rows={3} value={editText} onChange={(e) => setEditText(e.target.value)} maxLength={2000} className={field} /><div className="mt-2 flex gap-2"><button onClick={() => editText.trim() ? void patch(m.id, { content: editText.trim() }) : setError("Memory cannot be empty.")} className="rounded-lg bg-cyan-200 px-3 py-1 text-xs font-semibold text-slate-950">Save</button><button onClick={() => setEditId(null)} className="text-xs text-slate-400">Cancel</button></div></div>
              : <p className="mt-2 whitespace-pre-wrap text-slate-200">{m.content}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-400">
              {m.verification === "unverified" && <button onClick={() => void patch(m.id, { verification: "verified" })} className="inline-flex items-center gap-1 text-emerald-200"><BadgeCheck size={14} /> Verify</button>}
              <button onClick={() => { setEditId(m.id); setEditText(m.content); }} className="inline-flex items-center gap-1 hover:text-white"><Pencil size={13} /> Edit</button>
              {confirmId === m.id
                ? <span><button onClick={() => void remove(m.id)} className="text-rose-300">Confirm delete</button> · <button onClick={() => setConfirmId(null)}>Cancel</button></span>
                : <button onClick={() => setConfirmId(m.id)} className="inline-flex items-center gap-1 hover:text-rose-300"><Trash2 size={13} /> Delete</button>}
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}