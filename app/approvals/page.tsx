import { isSupabaseConfigured } from "@/lib/supabase/env";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ApprovalsPage() {
  if (!isSupabaseConfigured()) redirect("/setup");
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getClaims();
  if (authError || !auth?.claims?.sub) redirect("/login");

  const { data: organization } = await supabase.from("organizations").select("id, name").limit(1).maybeSingle();
  if (!organization) redirect("/onboarding");

  const { data: approvals, error } = await supabase.from("approvals")
    .select("id, title, description, action_type, risk_level, status, created_at, expires_at")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <main className="mx-auto max-w-5xl p-4 sm:p-8">
      <Link href="/" className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200"><ArrowLeft size={14} /> Command center</Link>
      <div className="mt-6 flex items-center gap-3"><div className="rounded-xl bg-emerald-300/10 p-3 text-emerald-200"><ShieldCheck size={20} /></div><div><h1 className="text-2xl font-semibold">Approval queue</h1><p className="mt-1 text-sm text-slate-400">{organization.name} · Owner review required</p></div></div>
      <p className="mt-4 text-xs leading-5 text-slate-500">This phase displays approval requests only. Executing an approved action is intentionally not available until a separate server-side execution gateway is implemented and tested.</p>
      {error ? <p role="alert" className="mt-6 rounded-xl border border-amber-300/20 bg-amber-300/10 p-4 text-sm text-amber-100">Could not load approvals. Verify that the Phase 1 migration is applied.</p> :
        approvals?.length ? <div className="mt-7 space-y-3">{approvals.map((item) => <article key={item.id} className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-sm font-semibold text-slate-100">{item.title}</h2><p className="mt-1 text-xs text-slate-400">{item.action_type} · {item.risk_level} risk</p></div><span className="rounded-full border border-[var(--line)] px-3 py-1 text-[11px] text-slate-300">{item.status}</span></div>{item.description && <p className="mt-3 text-sm leading-6 text-slate-400">{item.description}</p>}<div className="mt-4 text-[11px] text-slate-500">Requested {new Date(item.created_at).toLocaleString()}{item.expires_at ? ` · Expires ${new Date(item.expires_at).toLocaleString()}` : ""}</div></article>)}</div> :
        <div className="mt-7 rounded-2xl border border-dashed border-slate-700 p-10 text-center"><p className="text-sm text-slate-300">No approval requests yet.</p></div>}
    </main>
  );
}
