import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { createLead } from "@/app/workspace/actions";
import { ErrorNotice, StatusForm, WorkspaceShell } from "@/app/workspace/shell";

export const dynamic = "force-dynamic";
export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!isSupabaseConfigured()) redirect("/setup");
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getClaims();
  if (authError || !auth?.claims?.sub) redirect("/login");
  const [{ data: org }, params] = await Promise.all([supabase.from("organizations").select("id").limit(1).maybeSingle(), searchParams]);
  if (!org) redirect("/onboarding");
  const { data, error } = await supabase.from("leads").select("id,name,company,email,phone,source,status,estimated_value,created_at").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(100);
  return <WorkspaceShell title="Leads" description="Keep prospects and sales pipeline status in one place.">
    <ErrorNotice error={params.error} />
    <div className="mt-7 grid gap-5 lg:grid-cols-[340px_1fr]">
      <form action={createLead} className="h-fit rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5">
        <h2 className="text-sm font-semibold">Add lead</h2>
        <label className="mt-4 block text-xs text-slate-400">Contact name<input required name="name" maxLength={160} className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <label className="mt-3 block text-xs text-slate-400">Business/company<input name="company" maxLength={160} className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <label className="mt-3 block text-xs text-slate-400">Phone<input name="phone" maxLength={40} className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <label className="mt-3 block text-xs text-slate-400">Email<input name="email" type="email" maxLength={254} className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <label className="mt-3 block text-xs text-slate-400">Source<input name="source" maxLength={100} placeholder="WhatsApp, referral..." className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <label className="mt-3 block text-xs text-slate-400">Estimated value (BDT)<input name="estimatedValue" type="number" min="0.01" step="0.01" className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <label className="mt-3 block text-xs text-slate-400">Notes<textarea name="notes" maxLength={4000} rows={2} className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <button className="mt-4 w-full rounded-xl bg-cyan-200 px-4 py-3 text-sm font-semibold text-slate-950">Add lead</button>
      </form>
      <section className="space-y-3">{error ? <p role="alert" className="rounded-xl border border-amber-300/20 p-4 text-sm text-amber-100">Could not load leads. Verify the DARKO migration.</p> : data?.length ? data.map((l) => <article key={l.id} className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><h3 className="font-medium">{l.name}</h3><p className="mt-1 text-sm text-slate-400">{l.company || "Independent contact"}{l.phone ? " · " + l.phone : ""}{l.email ? " · " + l.email : ""}</p><p className="mt-3 text-xs text-slate-500">{l.source || "Source not set"}{l.estimated_value ? " · Est. ৳" + Number(l.estimated_value).toLocaleString("en-BD") : ""}</p></div><StatusForm entity="leads" id={l.id} status={l.status} options={["new","contacted","qualified","proposal","won","lost"]} /></div></article>) : <div className="rounded-2xl border border-dashed border-slate-700 p-10 text-center text-sm text-slate-400">No leads yet. Add a prospect to start tracking.</div>}</section>
    </div>
  </WorkspaceShell>;
}
