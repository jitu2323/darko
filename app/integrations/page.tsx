import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, CheckCircle2, CircleDashed, ExternalLink, PlugZap } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { getIntegrationReadiness } from "@/lib/integrations/registry";

export const dynamic = "force-dynamic";

export default async function IntegrationsPage() {
  if (!isSupabaseConfigured()) redirect("/setup");
  const supabase = await createClient();
  const { data: auth, error } = await supabase.auth.getClaims();
  if (error || !auth?.claims?.sub) redirect("/login");

  const integrations = getIntegrationReadiness();

  return (
    <main className="mx-auto max-w-5xl p-4 sm:p-8">
      <Link href="/" className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200"><ArrowLeft size={14} /> Command center</Link>
      <header className="mt-6 flex items-center gap-3"><div className="rounded-xl bg-cyan-300/10 p-3 text-cyan-200"><PlugZap size={21} /></div><div><h1 className="text-2xl font-semibold">Integrations</h1><p className="mt-1 text-sm text-slate-400">Connection readiness for your business tools</p></div></header>
      <div className="mt-6 rounded-2xl border border-amber-300/20 bg-amber-300/5 p-4 text-sm leading-6 text-amber-100">No external account is connected from this page yet. Credentials being present does not mean OAuth authorization is complete. DARKO will not access an account until a provider-specific consent flow and permission checks are implemented.</div>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {integrations.map((item) => <section key={item.id} className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5">
          <div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">{item.category}</p><h2 className="mt-1 text-lg font-semibold">{item.name}</h2></div><span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] px-2.5 py-1 text-[10px] text-slate-400">{item.credentialsConfigured ? <CheckCircle2 size={12} className="text-emerald-200" /> : <CircleDashed size={12} />} {item.credentialsConfigured ? "Credentials present" : "Not configured"}</span></div>
          <p className="mt-3 text-sm leading-6 text-slate-400">{item.purpose}</p>
          <div className="mt-4"><p className="text-xs font-medium text-slate-300">Required setup</p><ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-5 text-slate-500">{item.requirements.map((requirement) => <li key={requirement}>{requirement}</li>)}</ul></div>
          <div className="mt-4 border-t border-[var(--line)] pt-3"><p className="text-[10px] text-slate-500">Server-only environment variable names</p><div className="mt-2 flex flex-wrap gap-1.5">{item.envKeys.map((key) => <code key={key} className="rounded-md bg-black/20 px-2 py-1 text-[10px] text-slate-400">{key}</code>)}</div></div>
        </section>)}
      </div>
      <p className="mt-6 text-xs leading-5 text-slate-500"><ExternalLink size={12} className="mr-1 inline" /> GitHub, Vercel, Google, Meta, and email integrations require separate app registration, OAuth scopes, secure token storage, and provider verification. No secrets should be pasted into chat or committed to this repository.</p>
    </main>
  );
}
