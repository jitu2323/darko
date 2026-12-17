"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Laptop, Plus, ShieldOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { DEVICE_OPS } from "@/lib/devices/policy";

type Dev = { id: string; name: string; platform: string | null; last_seen_at: string | null; revoked_at: string | null; pairing_expires_at: string | null; created_at: string };
type Task = { id: string; device_id: string; op: string; params: Record<string, string>; status: string; result: unknown; error: string | null; created_at: string };
const field = "mt-1 w-full rounded-xl border border-[var(--line)] bg-black/20 px-3 py-2 text-sm text-white outline-none focus:border-cyan-200/50";
const ONLINE_MS = 2 * 60_000 + 30_000; // companion polls every 30s by default

export default function DevicesPage() {
  const ref = useRef<ReturnType<typeof createClient> | null>(null);
  const sb = useCallback(() => (ref.current ??= createClient()), []);
  const [devices, setDevices] = useState<Dev[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [pair, setPair] = useState<{ code: string; expiresAt: string } | null>(null);
  const [deviceId, setDeviceId] = useState("");
  const [op, setOp] = useState<string>("ping");
  const [path, setPath] = useState("");
  const [content, setContent] = useState("");
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [d, t] = await Promise.all([
      sb().from("devices").select("id,name,platform,last_seen_at,revoked_at,pairing_expires_at,created_at").order("created_at", { ascending: false }),
      sb().from("device_tasks").select("id,device_id,op,params,status,result,error,created_at").order("created_at", { ascending: false }).limit(30),
    ]);
    if (d.error || t.error) setError("Could not load devices. Have the database migrations been applied?");
    else { setError(""); setDevices((d.data as Dev[]) ?? []); setTasks((t.data as Task[]) ?? []); }
  }, [sb]);
  useEffect(() => { void load(); const i = setInterval(() => void load(), 15_000); return () => clearInterval(i); }, [load]);

  const paired = devices.filter((d) => !d.revoked_at && !d.pairing_expires_at);
  const pending = devices.filter((d) => !d.revoked_at && d.pairing_expires_at && new Date(d.pairing_expires_at) > new Date());
  const isOnline = (d: Dev) => !!d.last_seen_at && Date.now() - new Date(d.last_seen_at).getTime() < ONLINE_MS;

  async function createPair() {
    setError(""); setMsg("");
    const res = await fetch("/api/devices/pair", { method: "POST" });
    const d = await res.json();
    if (!res.ok) return setError(d.error ?? "Failed.");
    setPair(d); await load();
  }
  async function revoke(id: string) {
    const res = await fetch(`/api/devices/${id}/revoke`, { method: "POST" });
    setConfirmRevoke(null);
    if (!res.ok) setError((await res.json().catch(() => ({}))).error ?? "Failed."); else { setMsg("Device revoked. It can no longer connect."); await load(); }
  }
  async function queue(ev: FormEvent) {
    ev.preventDefault();
    setError(""); setMsg("");
    const params: Record<string, string> = {};
    if (op !== "ping") params.path = path;
    if (op === "write_file") params.content = content;
    const res = await fetch(`/api/devices/${deviceId}/tasks`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op, params }) });
    const d = await res.json();
    if (!res.ok) return setError(d.error ?? "Failed.");
    setMsg(d.awaitingApproval ? "Approval requested. Approve it in the Approval center and the device will run it." : "Queued. The device runs it the next time it checks in.");
    await load();
  }

  return (
    <main className="mx-auto max-w-4xl p-4 sm:p-6">
      <Link href="/" className="flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200"><ArrowLeft size={14} /> Dashboard</Link>
      <h1 className="mt-4 flex items-center gap-3 text-2xl font-semibold"><Laptop className="text-cyan-200" /> Devices</h1>
      <p className="mt-1 text-sm text-slate-400">Pair your Windows PC so DARKO can inspect project folders you allow. There is no &quot;run any command&quot; option, and file changes always need your approval.</p>
      {error && <p role="alert" className="mt-4 rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-sm text-amber-100">{error}</p>}
      {msg && <p role="status" className="mt-4 rounded-xl border border-cyan-200/20 bg-cyan-200/10 p-3 text-sm text-cyan-100">{msg}</p>}

      <section className="mt-6 rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5">
        <div className="flex items-center justify-between gap-3"><h2 className="text-sm font-semibold">Pair a new device</h2><button onClick={() => void createPair()} className="inline-flex items-center gap-2 rounded-xl bg-cyan-200 px-3 py-2 text-xs font-semibold text-slate-950"><Plus size={14} /> New pairing code</button></div>
        {pair && (
          <div className="mt-4 text-sm">
            <div className="text-xs text-slate-400">Single-use code, valid for 10 minutes (shown only now):</div>
            <div className="mt-1 font-mono text-2xl tracking-widest text-cyan-100">{pair.code}</div>
            <pre className="mt-3 overflow-x-auto rounded-xl bg-black/30 p-3 text-xs text-slate-300">{`python darko_companion.py register --server ${typeof window !== "undefined" ? window.location.origin : ""} --code ${pair.code} --name "My PC"`}</pre>
          </div>
        )}
        {pending.length > 0 && !pair && <p className="mt-3 text-xs text-slate-500">{pending.length} pairing code(s) waiting to be used.</p>}
      </section>

      <h2 className="mt-8 text-sm font-semibold text-slate-300">Paired devices</h2>
      <ul className="mt-3 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] text-sm">
        {paired.length === 0 && <li className="p-6 text-center text-slate-500">No devices yet.</li>}
        {paired.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-3 p-4">
            <div><div className="flex items-center gap-2"><span className={`size-2 rounded-full ${isOnline(d) ? "bg-emerald-300" : "bg-slate-600"}`} />{d.name}<span className="text-xs text-slate-500">{d.platform}</span></div>
              <div className="text-xs text-slate-500">{isOnline(d) ? "Online" : d.last_seen_at ? `Last seen ${new Date(d.last_seen_at).toLocaleString()}` : "Never connected"}</div></div>
            {confirmRevoke === d.id
              ? <span className="text-xs"><button onClick={() => void revoke(d.id)} className="text-rose-300">Confirm revoke</button> · <button onClick={() => setConfirmRevoke(null)} className="text-slate-400">Cancel</button></span>
              : <button onClick={() => setConfirmRevoke(d.id)} className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-300"><ShieldOff size={14} /> Revoke</button>}
          </li>
        ))}
      </ul>

      {paired.length > 0 && (
        <form onSubmit={queue} className="mt-8 grid gap-3 rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5 sm:grid-cols-2">
          <div className="text-sm font-semibold sm:col-span-2">Send a task</div>
          <label className="text-xs text-slate-400">Device<select required value={deviceId} onChange={(e) => setDeviceId(e.target.value)} className={field}><option value="">Choose…</option>{paired.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
          <label className="text-xs text-slate-400">Operation<select value={op} onChange={(e) => setOp(e.target.value)} className={field}>{DEVICE_OPS.map((o) => <option key={o}>{o}</option>)}</select></label>
          {op !== "ping" && <label className="text-xs text-slate-400 sm:col-span-2">Absolute path (inside a folder you allowed on the device)<input required value={path} maxLength={500} onChange={(e) => setPath(e.target.value)} className={field} placeholder="C:\Users\you\projects\darko" /></label>}
          {op === "write_file" && <label className="text-xs text-slate-400 sm:col-span-2">New file content<textarea required rows={5} value={content} maxLength={60000} onChange={(e) => setContent(e.target.value)} className={field} /></label>}
          {op === "write_file" && <p className="text-xs text-amber-200 sm:col-span-2">This needs your approval first, and must also be enabled on the device.</p>}
          <button disabled={!deviceId} className="rounded-xl bg-cyan-200 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-40 sm:col-span-2 sm:w-40">Queue task</button>
        </form>
      )}

      <h2 className="mt-8 text-sm font-semibold text-slate-300">Recent tasks</h2>
      <ul className="mt-3 space-y-2 text-sm">
        {tasks.length === 0 && <li className="rounded-2xl border border-dashed border-slate-700 p-6 text-center text-slate-500">No tasks yet.</li>}
        {tasks.map((t) => (
          <li key={t.id} className="rounded-2xl border border-[var(--line)] p-4">
            <div className="flex justify-between gap-3"><span className="font-medium">{t.op}{t.params?.path ? ` · ${t.params.path}` : ""}</span><span className="text-xs text-slate-400">{t.status.replace("_", " ")}</span></div>
            {t.error && <div className="mt-1 text-xs text-rose-200">{t.error}</div>}
            {t.result !== null && <pre className="mt-2 max-h-48 overflow-auto rounded-lg bg-black/25 p-2 text-[11px] text-slate-400">{JSON.stringify(t.result, null, 2)}</pre>}
          </li>
        ))}
      </ul>
    </main>
  );
}