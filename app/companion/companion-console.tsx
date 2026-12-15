"use client";

import { useState } from "react";
import { Link2, Monitor, ShieldCheck, ExternalLink } from "lucide-react";

const LOCAL_ENDPOINT = "http://127.0.0.1:48123";

export default function CompanionConsole() {
  const [pairingCode, setPairingCode] = useState("");
  const [token, setToken] = useState("");
  const [url, setUrl] = useState("https://example.com");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function pair() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(LOCAL_ENDPOINT + "/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: pairingCode.trim() }),
      });
      const data = await response.json() as { paired?: boolean; token?: string; error?: string };
      if (!response.ok || !data.paired || !data.token) throw new Error(data.error || "Pairing failed.");
      setToken(data.token);
      setPairingCode("");
      setMessage("Browser paired for this tab. The access token is held in memory only.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reach the local companion. Check that it is running and allow Local Network Access.");
    } finally {
      setBusy(false);
    }
  }

  async function requestOpenUrl() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(LOCAL_ENDPOINT + "/actions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + token,
        },
        body: JSON.stringify({ action: "open_url", url }),
      });
      const data = await response.json() as { queued?: boolean; request_id?: string; message?: string; error?: string };
      if (!response.ok || !data.queued) throw new Error(data.error || "Action request failed.");
      setMessage("Request queued (" + data.request_id + "). Inspect the URL in your Windows terminal and type YES there to approve.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The local companion could not accept the request.");
    } finally {
      setBusy(false);
    }
  }

  function disconnect() {
    setToken("");
    setMessage("Browser session disconnected. Restart the local companion to invalidate its current token.");
    setError("");
  }

  return (
    <section className="mt-7 space-y-5 rounded-3xl border border-[var(--line)] bg-[var(--panel)] p-5 sm:p-7">
      <div className="flex items-start gap-3 rounded-2xl border border-amber-300/20 bg-amber-300/5 p-4"><ShieldCheck className="mt-0.5 shrink-0 text-amber-200" size={18} /><div><p className="text-sm font-medium text-amber-100">Local-only prototype · one action</p><p className="mt-1 text-xs leading-5 text-slate-400">This companion can only open a public HTTPS website after you approve it in the Windows terminal. It cannot run commands or access your files.</p></div></div>
      {!token ? <div className="space-y-3">
        <div><h2 className="text-sm font-semibold">1. Start the Windows companion</h2><p className="mt-1 text-xs leading-5 text-slate-400">On your PC, run <code>companion/windows/run-companion.ps1</code> and keep the PowerShell window open. It prints a one-time six-digit pairing code.</p></div>
        <label className="block text-xs text-slate-400" htmlFor="pair-code">One-time pairing code</label>
        <input id="pair-code" value={pairingCode} onChange={(event) => setPairingCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" maxLength={6} placeholder="000000" className="w-full rounded-xl border border-[var(--line)] bg-slate-950/60 px-4 py-3 text-lg tracking-[0.35em] text-white outline-none" />
        <button type="button" onClick={pair} disabled={busy || pairingCode.length !== 6} className="inline-flex items-center gap-2 rounded-xl bg-cyan-200 px-5 py-3 text-sm font-semibold text-slate-950 disabled:opacity-40"><Link2 size={16} /> {busy ? "Connecting…" : "Pair this browser"}</button>
      </div> : <div className="space-y-4">
        <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2 text-sm text-emerald-200"><span className="size-2 rounded-full bg-emerald-300" /> Browser paired</div><button type="button" onClick={disconnect} className="text-xs text-slate-400 hover:text-white">Disconnect</button></div>
        <div><h2 className="text-sm font-semibold">2. Request an allowed action</h2><p className="mt-1 text-xs text-slate-400">The local companion will show the URL in PowerShell and wait for your explicit approval.</p></div>
        <label className="block text-xs text-slate-400" htmlFor="open-url">Public HTTPS URL</label>
        <input id="open-url" type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com" className="w-full rounded-xl border border-[var(--line)] bg-slate-950/60 px-4 py-3 text-sm text-white outline-none" />
        <button type="button" onClick={requestOpenUrl} disabled={busy || !url.trim()} className="inline-flex items-center gap-2 rounded-xl bg-cyan-200 px-5 py-3 text-sm font-semibold text-slate-950 disabled:opacity-40"><ExternalLink size={16} /> {busy ? "Sending…" : "Request open website"}</button>
      </div>}
      {message && <p role="status" className="rounded-xl border border-emerald-300/20 bg-emerald-300/5 p-3 text-sm text-emerald-100">{message}</p>}
      {error && <p role="alert" className="rounded-xl border border-amber-300/20 bg-amber-300/5 p-3 text-sm text-amber-100">{error}</p>}
      <div className="border-t border-[var(--line)] pt-4 text-[11px] leading-5 text-slate-500"><Monitor className="mr-1 inline" size={13} /> Local endpoint: {LOCAL_ENDPOINT}. The browser may ask permission to access local network devices. No token is saved to disk or browser storage.</div>
    </section>
  );
}
