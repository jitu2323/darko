import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export default async function ActivityPage() {
  if (!isSupabaseConfigured()) redirect("/setup");
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const { data, error } = await supabase.from("activity_logs").select("id,actor,event,detail,created_at").order("created_at", { ascending: false }).limit(100);

  return (
    <main className="mx-auto max-w-4xl p-4 sm:p-6">
      <Link href="/" className="flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200"><ArrowLeft size={14} /> Dashboard</Link>
      <h1 className="mt-4 flex items-center gap-3 text-2xl font-semibold"><Activity className="text-cyan-200" /> Activity history</h1>
      <p className="mt-2 text-sm text-slate-400">Append-only audit log. Entries cannot be edited or deleted.</p>
      {error && <p role="alert" className="mt-4 rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-sm text-amber-100">Could not load the log. Have the database migrations been applied?</p>}
      <ul className="mt-6 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] text-sm">
        {(data ?? []).length === 0 && !error && <li className="p-6 text-center text-slate-500">No activity yet.</li>}
        {(data ?? []).map((l) => (
          <li key={l.id} className="p-4">
            <div className="flex justify-between gap-3"><span className="font-medium">{l.event}</span><span className="text-xs text-slate-500">{new Date(l.created_at).toLocaleString()}</span></div>
            <div className="text-xs text-slate-500">by {l.actor}</div>
            <pre className="mt-2 overflow-auto rounded-lg bg-black/25 p-2 text-[11px] text-slate-400">{JSON.stringify(l.detail)}</pre>
          </li>
        ))}
      </ul>
    </main>
  );
}