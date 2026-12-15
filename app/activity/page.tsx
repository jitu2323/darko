import { isSupabaseConfigured } from "@/lib/supabase/env";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ActivityPage() {
  if (!isSupabaseConfigured()) redirect("/setup");
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getClaims();
  if (authError || !auth?.claims?.sub) redirect("/login");

  const { data: organization } = await supabase.from("organizations").select("id, name").limit(1).maybeSingle();
  if (!organization) redirect("/onboarding");

  const { data: events, error } = await supabase.from("activity_logs")
    .select("id, event_type, summary, entity_type, created_at")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <main className="mx-auto max-w-5xl p-4 sm:p-8">
      <Link href="/" className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200"><ArrowLeft size={14} /> Command center</Link>
      <div className="mt-6 flex items-center gap-3"><div className="rounded-xl bg-cyan-300/10 p-3 text-cyan-200"><Activity size={20} /></div><div><h1 className="text-2xl font-semibold">Activity history</h1><p className="mt-1 text-sm text-slate-400">{organization.name} · Append-only audit events</p></div></div>
      {error ? <p role="alert" className="mt-6 rounded-xl border border-amber-300/20 bg-amber-300/10 p-4 text-sm text-amber-100">Could not load activity. Verify that the Phase 1 migration is applied.</p> :
        events?.length ? <ol className="mt-7 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-[var(--panel)] px-5">{events.map((event) => <li key={event.id} className="py-4"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-medium text-slate-200">{event.summary}</span><time className="text-[11px] text-slate-500">{new Date(event.created_at).toLocaleString()}</time></div><div className="mt-1 text-xs text-slate-500">{event.event_type}{event.entity_type ? ` · ${event.entity_type}` : ""}</div></li>)}</ol> :
        <div className="mt-7 rounded-2xl border border-dashed border-slate-700 p-10 text-center"><p className="text-sm text-slate-300">No activity has been recorded yet.</p></div>}
    </main>
  );
}
