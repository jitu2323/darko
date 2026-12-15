import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { createFinanceEntry } from "@/app/workspace/actions";
import { ErrorNotice, WorkspaceShell } from "@/app/workspace/shell";

export const dynamic = "force-dynamic";
export default async function FinancePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!isSupabaseConfigured()) redirect("/setup");
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getClaims();
  if (authError || !auth?.claims?.sub) redirect("/login");
  const [{ data: org }, params] = await Promise.all([supabase.from("organizations").select("id").limit(1).maybeSingle(), searchParams]);
  if (!org) redirect("/onboarding");
  const { data, error } = await supabase.from("finance_entries").select("id,entry_type,category,amount,description,occurred_on,created_at").eq("organization_id", org.id).order("occurred_on", { ascending: false }).limit(200);
  const income = (data ?? []).filter((x) => x.entry_type === "income").reduce((sum, x) => sum + Number(x.amount), 0);
  const expense = (data ?? []).filter((x) => x.entry_type === "expense").reduce((sum, x) => sum + Number(x.amount), 0);
  return <WorkspaceShell title="Finance" description="Record income and expenses. This is a manual ledger, not bank synchronization or accounting advice.">
    <ErrorNotice error={params.error} />
    <div className="mt-7 grid gap-3 sm:grid-cols-3">
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5"><div className="text-xs text-slate-400">Recorded income</div><div className="mt-2 text-2xl font-semibold text-emerald-200">৳{income.toLocaleString("en-BD")}</div></div>
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5"><div className="text-xs text-slate-400">Recorded expenses</div><div className="mt-2 text-2xl font-semibold text-rose-200">৳{expense.toLocaleString("en-BD")}</div></div>
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5"><div className="text-xs text-slate-400">Net recorded</div><div className="mt-2 text-2xl font-semibold">৳{(income-expense).toLocaleString("en-BD")}</div></div>
    </div>
    <div className="mt-5 grid gap-5 lg:grid-cols-[340px_1fr]">
      <form action={createFinanceEntry} className="h-fit rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5">
        <h2 className="text-sm font-semibold">Add ledger entry</h2>
        <label className="mt-4 block text-xs text-slate-400">Type<select name="entryType" defaultValue="income" className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white"><option value="income">Income</option><option value="expense">Expense</option></select></label>
        <label className="mt-3 block text-xs text-slate-400">Category<input required name="category" maxLength={80} placeholder="Website project, hosting..." className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <label className="mt-3 block text-xs text-slate-400">Amount (BDT)<input required name="amount" type="number" min="0.01" step="0.01" className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <label className="mt-3 block text-xs text-slate-400">Date<input name="occurredOn" type="date" className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <label className="mt-3 block text-xs text-slate-400">Description<textarea name="description" maxLength={1000} rows={2} className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <button className="mt-4 w-full rounded-xl bg-cyan-200 px-4 py-3 text-sm font-semibold text-slate-950">Save entry</button>
      </form>
      <section className="space-y-3">{error ? <p role="alert" className="rounded-xl border border-amber-300/20 p-4 text-sm text-amber-100">Could not load ledger entries. Verify the DARKO migration.</p> : data?.length ? data.map((e) => <article key={e.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5"><div><h3 className="font-medium">{e.category}</h3><p className="mt-1 text-xs text-slate-400">{e.description || e.entry_type} · {e.occurred_on}</p></div><div className={e.entry_type === "income" ? "font-semibold text-emerald-200" : "font-semibold text-rose-200"}>{e.entry_type === "income" ? "+" : "−"}৳{Number(e.amount).toLocaleString("en-BD")}</div></article>) : <div className="rounded-2xl border border-dashed border-slate-700 p-10 text-center text-sm text-slate-400">No finance entries yet. Add income or expenses to start your ledger.</div>}</section>
    </div>
  </WorkspaceShell>;
}
