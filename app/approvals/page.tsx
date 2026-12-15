import { isSupabaseConfigured } from "@/lib/supabase/env";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck, Check, X, Clock3 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { decideApproval } from "./actions";

export const dynamic = "force-dynamic";

type ApprovalsPageProps = {
  searchParams: Promise<{ error?: string; updated?: string }>;
};

const errorMessages: Record<string, string> = {
  invalid_request: "Invalid approval request. Refresh and try again.",
  read_failed: "Could not verify this request. No decision was made.",
  not_pending: "This request is no longer pending or is not accessible to this account.",
  decision_failed: "The decision could not be saved. No successful decision was confirmed.",
  already_reviewed: "This request was already reviewed in another session.",
};

export default async function ApprovalsPage({ searchParams }: ApprovalsPageProps) {
  if (!isSupabaseConfigured()) redirect("/setup");
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getClaims();
  if (authError || !auth?.claims?.sub) redirect("/login");

  const [{ data: organization }, params] = await Promise.all([
    supabase.from("organizations").select("id, name").limit(1).maybeSingle(),
    searchParams,
  ]);
  if (!organization) redirect("/onboarding");

  const { data: approvals, error } = await supabase.from("approvals")
    .select("id, title, description, action_type, risk_level, status, created_at, expires_at, reviewed_at")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })
    .limit(100);

  const updatedMessage = params.updated === "approved"
    ? "Approval recorded. No external action was executed."
    : params.updated === "rejected"
      ? "Request rejected and recorded."
      : null;

  return (
    <main className="mx-auto max-w-5xl p-4 sm:p-8">
      <Link href="/" className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200"><ArrowLeft size={14} /> Command center</Link>
      <div className="mt-6 flex items-center gap-3"><div className="rounded-xl bg-emerald-300/10 p-3 text-emerald-200"><ShieldCheck size={20} /></div><div><h1 className="text-2xl font-semibold">Approval queue</h1><p className="mt-1 text-sm text-slate-400">{organization.name} · Owner review required</p></div></div>
      <p className="mt-4 text-xs leading-5 text-slate-500">Approving or rejecting records the decision and an audit event. Approval does not execute the requested action. External execution remains disabled until a separately reviewed execution gateway is implemented.</p>
      {updatedMessage && <p role="status" className="mt-5 rounded-xl border border-emerald-300/20 bg-emerald-300/10 p-4 text-sm text-emerald-100">{updatedMessage}</p>}
      {params.error && <p role="alert" className="mt-5 rounded-xl border border-amber-300/20 bg-amber-300/10 p-4 text-sm text-amber-100">{errorMessages[params.error] ?? "Something went wrong. Refresh and try again."}</p>}
      {error ? <p role="alert" className="mt-6 rounded-xl border border-amber-300/20 bg-amber-300/10 p-4 text-sm text-amber-100">Could not load approvals. Verify that the Phase 1 migration is applied to the dedicated DARKO project.</p> :
        approvals?.length ? <div className="mt-7 space-y-3">{approvals.map((item) => <article key={item.id} className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-sm font-semibold text-slate-100">{item.title}</h2><p className="mt-1 text-xs text-slate-400">{item.action_type} · {item.risk_level} risk</p></div><span className="rounded-full border border-[var(--line)] px-3 py-1 text-[11px] text-slate-300">{item.status}</span></div>{item.description && <p className="mt-3 text-sm leading-6 text-slate-400">{item.description}</p>}<div className="mt-4 text-[11px] text-slate-500">Requested {new Date(item.created_at).toLocaleString()}{item.expires_at ? ` · Expires ${new Date(item.expires_at).toLocaleString()}` : ""}{item.reviewed_at ? ` · Reviewed ${new Date(item.reviewed_at).toLocaleString()}` : ""}</div>
          {item.status === "pending" && <form action={decideApproval} className="mt-5 flex flex-wrap gap-2"><input type="hidden" name="approvalId" value={item.id} /><button type="submit" name="decision" value="approved" className="inline-flex items-center gap-2 rounded-xl bg-emerald-300 px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-200"><Check size={14} /> Approve</button><button type="submit" name="decision" value="rejected" className="inline-flex items-center gap-2 rounded-xl border border-rose-300/30 bg-rose-300/10 px-4 py-2.5 text-xs font-semibold text-rose-100 transition hover:bg-rose-300/20"><X size={14} /> Reject</button></form>}
          {item.status !== "pending" && <div className="mt-4 inline-flex items-center gap-2 text-[11px] text-slate-500"><Clock3 size={13} /> Decision is final and cannot be changed.</div>}
        </article>)}</div> :
        <div className="mt-7 rounded-2xl border border-dashed border-slate-700 p-10 text-center"><p className="text-sm text-slate-300">No approval requests yet.</p></div>}
    </main>
  );
}
