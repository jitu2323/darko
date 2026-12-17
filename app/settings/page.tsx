"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const field = "mt-1 w-full rounded-xl border border-[var(--line)] bg-black/20 px-3 py-2 text-sm text-white outline-none focus:border-cyan-200/50";

export default function SettingsPage() {
  const ref = useRef<ReturnType<typeof createClient> | null>(null);
  const sb = useCallback(() => (ref.current ??= createClient()), []);
  const [email, setEmail] = useState("");
  const [uid, setUid] = useState("");
  const [name, setName] = useState("");
  const [lang, setLang] = useState("bn");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    (async () => {
      const { data: auth } = await sb().auth.getUser();
      if (!auth.user) return;
      setUid(auth.user.id); setEmail(auth.user.email ?? "");
      const { data, error } = await sb().from("profiles").select("display_name,language").eq("id", auth.user.id).maybeSingle();
      if (error) setMsg("Could not load your profile. Have the database migrations been applied?");
      else if (data) { setName(data.display_name ?? ""); setLang(data.language); }
      setLoading(false);
    })();
  }, [sb]);

  async function save(ev: FormEvent) {
    ev.preventDefault();
    const { error } = await sb().from("profiles").upsert({ id: uid, display_name: name.trim().slice(0, 80) || null, language: lang, updated_at: new Date().toISOString() });
    setMsg(error ? "Could not save." : "Saved.");
  }

  return (
    <main className="mx-auto max-w-xl p-4 sm:p-6">
      <Link href="/" className="flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200"><ArrowLeft size={14} /> Dashboard</Link>
      <h1 className="mt-4 text-2xl font-semibold">Settings</h1>
      {msg && <p role="status" className="mt-4 rounded-xl border border-cyan-200/20 bg-cyan-200/10 p-3 text-sm text-cyan-100">{msg}</p>}
      <form onSubmit={save} className="mt-6 space-y-4 rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5">
        <div className="text-xs text-slate-500">Signed in as {email || "…"}</div>
        <label className="block text-xs text-slate-400">Display name<input disabled={loading} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} className={field} /></label>
        <label className="block text-xs text-slate-400">Preferred language for DARKO<select disabled={loading} value={lang} onChange={(e) => setLang(e.target.value)} className={field}><option value="bn">Bangla</option><option value="en">English</option></select></label>
        <button disabled={loading || !uid} className="rounded-xl bg-cyan-200 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">Save</button>
      </form>
      <div className="mt-6 flex gap-4 text-sm"><Link href="/memory" className="text-cyan-200 underline">Review memory</Link><Link href="/notifications" className="text-cyan-200 underline">Notifications</Link></div>
    </main>
  );
}