import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { DecisionButtons } from "./decision-buttons";

type Approval = {
  id: string; requested_by: string; action: string; reason: string; target_resource: string | null;
  payload: Record<string, unknown>; risks: string | null; status: "pending" | "approved" | "rejected";
  decided_at: string | null; created_at: string;
};

export default async function ApprovalsPage() {
  if (!isSupabaseConfigured()) redirect("/setup");
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data, error } = await supabase.from("approvals").select("*").order("created_at", { ascending: false }).limit(100);
  const rows = (data ?? []) as Approval[];
  const pending = rows.filter((r) => r.status === "pending");
  const history = rows.filter((r) => r.status !== "pending");

  return (
    <main className="mx-auto max-w-4xl p-4 sm:p-6">
      <Link href="/" className="flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200"><ArrowLeft size={14} /> Dashboard</Link>
      <h1 className="mt-4 flex items-center gap-3 text-2xl font-semibold"><ShieldCheck className="text-emerald-200" /> Approval center</h1>
      <p className="mt-2 text-sm text-slate-400">Deciding here records your decision only. Executing approved actions is not connected yet, so nothing is sent, published or deployed.</p>
      {error && <p role="alert" className="mt-4 rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-sm text-amber-100">Could not load approvals. Have the database migrations been applied?</p>}

      <h2 className="mt-8 text-sm font-semibold text-slate-300">Pending ({pending.length})</h2>
      {pending.length === 0 && !error && <div className="mt-3 rounded-2xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-500">Nothing needs approval.</div>}
      <div className="mt-3 space-y-4">
        {pending.map((a) => (
          <article key={a.id} className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5">
            <div className="text-xs text-cyan-200">{a.requested_by} · {new Date(a.created_at).toLocaleString()}</div>
            <h3 className="mt-1 text-lg font-medium">{a.action}</h3>
            <dl className="mt-3 space-y-2 text-sm">
              <div><dt className="text-xs text-slate-500">Why</dt><dd className="text-slate-300">{a.reason}</dd></div>
              <div><dt className="text-xs text-slate-500">Affected account / resource</dt><dd className="text-slate-300">{a.target_resource ?? "Not specified"}</dd></div>
              <div><dt className="text-xs text-slate-500">Exact content / changes</dt><dd><pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-black/30 p-3 text-xs text-slate-300">{JSON.stringify(a.payload, null, 2)}</pre></dd></div>
              <div><dt className="text-xs text-slate-500">Risks</dt><dd className="text-slate-300">{a.risks ?? "None stated"}</dd></div>
            </dl>
            <div className="mt-4"><DecisionButtons id={a.id} /></div>
          </article>
        ))}
      </div>

      <h2 className="mt-10 text-sm font-semibold text-slate-300">History</h2>
      <ul className="mt-3 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] text-sm">
        {history.length === 0 && <li className="p-4 text-slate-500">No decisions yet.</li>}
        {history.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0"><div className="truncate">{a.action}</div><div className="text-xs text-slate-500">{a.requested_by} · {a.decided_at ? new Date(a.decided_at).toLocaleString() : ""}</div></div>
            <span className={`rounded-full px-3 py-1 text-xs ${a.status === "approved" ? "bg-emerald-300/15 text-emerald-200" : "bg-rose-300/15 text-rose-200"}`}>{a.status}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}