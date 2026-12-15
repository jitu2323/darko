"use client";

import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Bot, LoaderCircle, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const configured = isSupabaseConfigured();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (!configured) {
      setMessage("Supabase is not connected yet. Complete the setup step first.");
      return;
    }
    setBusy(true);
    const supabase = createClient();
    const result = mode === "signin"
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth/callback` } });
    setBusy(false);

    if (result.error) {
      setMessage(result.error.message);
      return;
    }
    if (mode === "signup" && !result.data.session) {
      setMessage("Account created. Check your email to confirm your address, then sign in.");
      return;
    }
    router.replace(searchParams.get("next") || "/");
    router.refresh();
  }

  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-[var(--line)] bg-[var(--panel)] p-7 shadow-2xl backdrop-blur-xl sm:p-9">
        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-cyan-300/10 text-cyan-200 ring-1 ring-cyan-200/20"><Bot size={27} /></div>
        <div className="mt-5 text-center text-xs tracking-[0.24em] text-cyan-200">TASKMINT LAB JB</div>
        <h1 className="mt-2 text-center text-3xl font-semibold tracking-[0.18em]">DARKO</h1>
        <p className="mt-2 text-center text-sm text-slate-400">Your Personal AI Business Operator</p>
        <div className="mt-8 grid grid-cols-2 rounded-xl border border-[var(--line)] bg-black/20 p-1 text-sm">
          <button onClick={() => {setMode("signin");setMessage("");}} className={`rounded-lg px-3 py-2 ${mode === "signin" ? "bg-cyan-200/15 text-cyan-100" : "text-slate-400"}`}>Sign in</button>
          <button onClick={() => {setMode("signup");setMessage("");}} className={`rounded-lg px-3 py-2 ${mode === "signup" ? "bg-cyan-200/15 text-cyan-100" : "text-slate-400"}`}>Create account</button>
        </div>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-xs text-slate-400">Email address<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className="mt-2 w-full rounded-xl border border-[var(--line)] bg-black/20 px-4 py-3 text-sm text-white outline-none focus:border-cyan-200/50" placeholder="you@example.com" /></label>
          <label className="block text-xs text-slate-400">Password<input required minLength={8} type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-[var(--line)] bg-black/20 px-4 py-3 text-sm text-white outline-none focus:border-cyan-200/50" placeholder="At least 8 characters" /></label>
          {message && <p role="status" className="rounded-xl border border-cyan-200/15 bg-cyan-200/5 p-3 text-xs leading-5 text-cyan-100">{message}</p>}
          <button disabled={busy || !configured} className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-200 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-100 disabled:cursor-not-allowed disabled:opacity-40">
            {busy && <LoaderCircle size={16} className="animate-spin" />}{mode === "signin" ? "Sign in securely" : "Create DARKO account"}
          </button>
        </form>
        {!configured && <p className="mt-4 text-center text-xs text-amber-200">Authentication is waiting for Supabase setup.</p>}
        <div className="mt-6 flex items-center justify-center gap-2 text-[11px] text-slate-500"><ShieldCheck size={14} /> Private workspace · Secure session cookies</div>
      </section>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center px-4 py-10 text-sm text-slate-400">Loading secure sign-in…</main>}>
      <LoginForm />
    </Suspense>
  );
}
