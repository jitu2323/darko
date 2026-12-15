import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { createProposal } from "@/app/workspace/actions";
import { ErrorNotice, StatusForm, WorkspaceShell } from "@/app/workspace/shell";

export const dynamic = "force-dynamic";
export default async function ProposalsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!isSupabaseConfigured()) redirect("/setup");
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getClaims();
  if (authError || !auth?.claims?.sub) redirect("/login");
  const [{ data: org }, params] = await Promise.all([supabase.from("organizations").select("id").limit(1).maybeSingle(), searchParams]);
  if (!org) redirect("/onboarding");
  const [{ data: proposals, error }, { data: clients }] = await Promise.all([
    supabase.from("proposals").select("id,title,client_id,amount,status,valid_until,created_at").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(100),
    supabase.from("clients").select("id,name").eq("organization_id", org.id).order("name"),
  ]);
  const clientName = (id: string | null) => clients?.find((client) => client.id === id)?.name ?? "No client linked";
  return <WorkspaceShell title="Proposals" description="Draft and track client proposals. Currency is BDT in this phase.">
    <ErrorNotice error={params.error} />
    <div className="mt-7 grid gap-5 lg:grid-cols-[340px_1fr]">
      <form action={createProposal} className="h-fit rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5">
        <h2 className="text-sm font-semibold">Create proposal</h2>
        <label className="mt-4 block text-xs text-slate-400">Title<input required name="title" maxLength={180} className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <label className="mt-3 block text-xs text-slate-400">Client<select name="clientId" defaultValue="" className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white"><option value="">No client</option>{clients?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="mt-3 block text-xs text-slate-400">Amount (BDT)<input required name="amount" type="number" min="0.01" step="0.01" className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <label className="mt-3 block text-xs text-slate-400">Valid until<input name="validUntil" type="date" className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <label className="mt-3 block text-xs text-slate-400">Details<textarea name="details" maxLength={6000} rows={3} className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <button className="mt-4 w-full rounded-xl bg-cyan-200 px-4 py-3 text-sm font-semibold text-slate-950">Save draft</button>
      </form>
      <section className="space-y-3">{error ? <p role="alert" className="rounded-xl border border-amber-300/20 p-4 text-sm text-amber-100">Could not load proposals. Verify the DARKO migration.</p> : proposals?.length ? proposals.map((p) => <article key={p.id} className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><h3 className="font-medium">{p.title}</h3><p className="mt-1 text-sm text-slate-400">{clientName(p.client_id)} · ৳{Number(p.amount).toLocaleString("en-BD")}</p><p className="mt-3 text-xs text-slate-500">{p.valid_until ? "Valid until " + p.valid_until : "No expiry set"}</p></div><StatusForm entity="proposals" id={p.id} status={p.status} options={["draft","sent","accepted","rejected","expired"]} /></div></article>) : <div className="rounded-2xl border border-dashed border-slate-700 p-10 text-center text-sm text-slate-400">No proposals yet. Create a draft for a client.</div>}</section>
    </div>
  </WorkspaceShell>;
}
