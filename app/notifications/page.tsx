"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bell, CalendarClock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type N = { id: string; kind: string; priority: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };
const tone: Record<string, string> = { critical: "text-rose-200", high: "text-amber-200", normal: "text-cyan-200", low: "text-slate-400" };

export default function NotificationsPage() {
  const ref = useRef<ReturnType<typeof createClient> | null>(null);
  const sb = useCallback(() => (ref.current ??= createClient()), []);
  const [items, setItems] = useState<N[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await sb().from("notifications").select("*").order("created_at", { ascending: false }).limit(100);
    if (error) setMsg("Could not load notifications. Have the database migrations been applied?"); else setItems((data as N[]) ?? []);
    setLoading(false);
  }, [sb]);
  useEffect(() => { void load(); }, [load]);

  async function markRead(id?: string) {
    let q = sb().from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
    if (id) q = q.eq("id", id);
    else q = q.not("id", "is", null);
    const { error } = await q;
    if (error) setMsg("Could not update."); else await load();
  }

  async function enableScan() {
    const res = await fetch("/api/jobs/deadline-scan", { method: "POST" });
    const d = await res.json().catch(() => ({}));
    setMsg(res.ok ? (d.alreadyScheduled ? "Daily deadline alerts are already scheduled." : "Scheduled. The next background run will check your project deadlines, then repeat daily.") : d.error ?? "Failed.");
  }

  const unread = items.filter((i) => !i.read_at).length;
  return (
    <main className="mx-auto max-w-3xl p-4 sm:p-6">
      <Link href="/" className="flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200"><ArrowLeft size={14} /> Dashboard</Link>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-3 text-2xl font-semibold"><Bell className="text-cyan-200" /> Notifications {unread > 0 && <span className="rounded-full bg-cyan-200 px-2 py-0.5 text-xs text-slate-950">{unread}</span>}</h1>
        <div className="flex gap-2">
          <button onClick={() => void enableScan()} className="inline-flex items-center gap-2 rounded-xl border border-[var(--line)] px-3 py-2 text-xs text-slate-300 hover:bg-white/5"><CalendarClock size={14} /> Enable daily deadline alerts</button>
          <button onClick={() => void markRead()} disabled={unread === 0} className="rounded-xl border border-[var(--line)] px-3 py-2 text-xs text-slate-300 disabled:opacity-40">Mark all read</button>
        </div>
      </div>
      {msg && <p role="status" className="mt-4 rounded-xl border border-cyan-200/20 bg-cyan-200/10 p-3 text-sm text-cyan-100">{msg}</p>}
      <ul className="mt-6 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] text-sm">
        {loading && <li className="p-6 text-center text-slate-500">Loading…</li>}
        {!loading && items.length === 0 && <li className="p-8 text-center text-slate-500">No notifications yet.</li>}
        {items.map((n) => (
          <li key={n.id} className={`flex items-start justify-between gap-3 p-4 ${n.read_at ? "opacity-60" : ""}`}>
            <div className="min-w-0">
              <div className={`text-xs ${tone[n.priority]}`}>{n.priority} · {new Date(n.created_at).toLocaleString()}</div>
              <div className="mt-0.5 font-medium">{n.link ? <Link href={n.link} className="hover:underline">{n.title}</Link> : n.title}</div>
              {n.body && <div className="text-slate-400">{n.body}</div>}
            </div>
            {!n.read_at && <button onClick={() => void markRead(n.id)} className="shrink-0 text-xs text-slate-400 hover:text-white">Mark read</button>}
          </li>
        ))}
      </ul>
    </main>
  );
}