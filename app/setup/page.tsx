import Link from "next/link";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export default function SetupPage() {
  const configured = isSupabaseConfigured();
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <section className="w-full max-w-2xl rounded-3xl border border-[var(--line)] bg-[var(--panel)] p-7 sm:p-10">
        <div className="text-xs tracking-[0.2em] text-cyan-200">DARKO / INITIAL CONFIGURATION</div>
        <h1 className="mt-3 text-3xl font-semibold">Connect your private workspace</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">DARKO needs its own Supabase project before account registration, private data, and approval records can be enabled. Existing JITU AI and MintQA projects are not used.</p>
        <div className="mt-7 rounded-2xl border border-[var(--line)] bg-black/20 p-5">
          <div className="text-sm font-medium">Configuration status</div>
          <div className={configured ? "mt-2 text-sm text-emerald-200" : "mt-2 text-sm text-amber-200"}>{configured ? "Supabase environment variables detected" : "Waiting for Supabase project URL and publishable key"}</div>
          <pre className="mt-4 overflow-x-auto rounded-xl bg-black/30 p-4 text-xs leading-6 text-slate-300">NEXT_PUBLIC_SUPABASE_URL=...{"\n"}NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...</pre>
        </div>
        <p className="mt-5 text-xs leading-5 text-slate-500">Add these values to your local .env.local file and your hosting provider’s environment settings. Never add a service-role or secret key to NEXT_PUBLIC variables or commit credentials to GitHub.</p>
        <Link href="/login" className="mt-6 inline-flex rounded-xl border border-[var(--line)] px-4 py-3 text-sm text-slate-200 hover:bg-white/5">Go to sign in</Link>
      </section>
    </main>
  );
}
