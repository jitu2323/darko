"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Github, PlugZap } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Integ = { id: string; provider: string; status: string; account: string | null; scopes: string | null; last_sync: string | null; last_error: string | null };
const UNAVAILABLE: { name: string; why: string }[] = [
  { name: "Vercel", why: "Not built yet. It will need a Vercel access token from you." },
  { name: "Facebook and Instagram", why: "Needs a Meta app and Meta's review before DARKO can publish. Drafts and approvals work today without it." },
  { name: "Email", why: "Not built yet. It needs an email provider account." },
  { name: "Calendar and task apps", why: "Not built yet." },
  { name: "Phone calls (telephony)", why: "Later phase. Needs a provider that works in Bangladesh, plus verification and cost approval." },
];

export default function IntegrationsPage() {
  const ref = useRef<ReturnType<typeof createClient> | null>(null);
  const sb = useCallback(() => (ref.current ??= createClient()), []);
  const [gh, setGh] = useState<Integ | null>(null);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);

  const load = useCallback(async () => {
    const { data, error: e } = await sb().from("integrations").select("id,provider,status,account,scopes,last_sync,last_error").eq("provider", "github").maybeSingle();
    if (e) setError("Could not load integrations. Have the database migrations been applied?"); else { setGh((data as Integ | null) ?? null); setError(""); }
  }, [sb]);
  useEffect(() => { void load(); }, [load]);

  async function connect(ev: FormEvent) {
    ev.preventDefault(); setBusy(true); setError(""); setMsg("");
    const res = await fetch("/api/integrations/github", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(d.error ?? "Failed.");
    setToken(""); setMsg(`Connected as ${d.account}.`); await load();
  }
  async function disconnect() {
    const res = await fetch("/api/integrations/github", { method: "DELETE" });
    setConfirm(false);
    if (!res.ok) setError("Could not disconnect."); else { setMsg("GitHub disconnected and the stored token deleted."); await load(); }
  }

  return (
    <main className="mx-auto max-w-3xl p-4 sm:p-6">
      <Link href="/" className="flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200"><ArrowLeft size={14} /> Dashboard</Link>
      <h1 className="mt-4 flex items-center gap-3 text-2xl font-semibold"><PlugZap className="text-cyan-200" /> Integrations</h1>
      {error && <p role="alert" className="mt-4 rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-sm text-amber-100">{error}</p>}
      {msg && <p role="status" className="mt-4 rounded-xl border border-cyan-200/20 bg-cyan-200/10 p-3 text-sm text-cyan-100">{msg}</p>}

      <section className="mt-6 rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Github size={16} /> GitHub <span className="ml-2 text-xs font-normal text-slate-500">read-only access for the Developer agent</span></h2>
        {gh ? (
          <div className="mt-3 text-sm">
            <div className="flex items-center gap-2"><span className={`size-2 rounded-full ${gh.status === "connected" ? "bg-emerald-300" : "bg-rose-300"}`} />{gh.status === "connected" ? "Connected" : "Error"} as <b>{gh.account}</b></div>
            <div className="mt-1 text-xs text-slate-500">Permission: {gh.scopes} · Last sync: {gh.last_sync ? new Date(gh.last_sync).toLocaleString() : "never"}</div>
            {gh.last_error && <div className="mt-1 text-xs text-rose-200">{gh.last_error}</div>}
            <div className="mt-3">{confirm
              ? <span className="text-xs"><button onClick={() => void disconnect()} className="text-rose-300">Confirm disconnect</button> · <button onClick={() => setConfirm(false)} className="text-slate-400">Cancel</button></span>
              : <button onClick={() => setConfirm(true)} className="text-xs text-slate-400 hover:text-rose-300">Disconnect</button>}</div>
            {gh.status === "error" && <p className="mt-3 text-xs text-slate-400">Paste a new token below to reconnect.</p>}
          </div>
        ) : <p className="mt-3 text-sm text-slate-400">Not connected.</p>}
        {(!gh || gh.status === "error") && (
          <form onSubmit={connect} className="mt-4 space-y-3">
            <label className="block text-xs text-slate-400">GitHub personal access token
              <input type="password" autoComplete="off" required value={token} onChange={(e) => setToken(e.target.value)} className="mt-1 w-full rounded-xl border border-[var(--line)] bg-black/20 px-3 py-2 text-sm text-white outline-none focus:border-cyan-200/50" /></label>
            <p className="text-xs text-slate-500">Create a <b>fine-grained</b> token at github.com/settings/personal-access-tokens with <b>read-only</b> access (Metadata, Contents, Issues, Pull requests) to only the repositories DARKO should see. The token is encrypted on the server and cannot be read back. File contents DARKO reads are sent to your AI provider to answer you.</p>
            <button disabled={busy || token.length < 20} className="rounded-xl bg-cyan-200 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-40">{busy ? "Checking…" : "Connect"}</button>
          </form>
        )}
      </section>

      <h2 className="mt-8 text-sm font-semibold text-slate-300">Not available yet</h2>
      <ul className="mt-3 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] text-sm">
        {UNAVAILABLE.map((u) => <li key={u.name} className="p-4"><div className="font-medium text-slate-300">{u.name}</div><div className="text-xs text-slate-500">{u.why}</div></li>)}
      </ul>
    </main>
  );
}