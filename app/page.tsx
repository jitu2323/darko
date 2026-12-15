import { isSupabaseConfigured } from "@/lib/supabase/env";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Activity,
  Bell,
  Bot,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FileText,
  LayoutDashboard,
  MessageCircle,
  Mic,
  Monitor,
  PlugZap,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (!isSupabaseConfigured()) redirect("/setup");
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (claimsError || !userId) redirect("/login");

  const [{ data: profile }, { data: organization, error: organizationError }] = await Promise.all([
    supabase.from("profiles").select("display_name, locale").eq("id", userId).maybeSingle(),
    supabase.from("organizations").select("id, name, description").limit(1).maybeSingle(),
  ]);

  if (organizationError) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        <h1 className="text-2xl font-semibold">Workspace data unavailable</h1>
        <p className="mt-3 text-sm text-slate-400">DARKO could not read your organization. Confirm that the Phase 1 migration has been applied to the dedicated DARKO Supabase project and that its RLS policies are active.</p>
      </main>
    );
  }
  if (!organization) redirect("/onboarding");

  const [{ count: pendingCount, error: approvalsError }, { data: events, error: eventsError }] = await Promise.all([
    supabase.from("approvals").select("id", { count: "exact", head: true }).eq("organization_id", organization.id).eq("status", "pending"),
    supabase.from("activity_logs").select("id, event_type, summary, created_at").eq("organization_id", organization.id).order("created_at", { ascending: false }).limit(6),
  ]);

  const displayName = profile?.display_name?.trim() || "Owner";
  const metrics = [
    { label: "Pending approvals", value: approvalsError ? "—" : String(pendingCount ?? 0), note: "Actions waiting for your decision", icon: ShieldCheck },
    { label: "Recent activity", value: eventsError ? "—" : String(events?.length ?? 0), note: "Latest recorded workspace events", icon: Activity },
    { label: "Workspace status", value: "Active", note: "Private owner-scoped workspace", icon: CheckCircle2 },
  ];

  return (
    <main className="min-h-screen p-4 sm:p-6 lg:p-8">
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-[1440px] grid-cols-1 gap-5 lg:grid-cols-[248px_1fr]">
        <aside className="flex flex-col rounded-3xl border border-[var(--line)] bg-[var(--panel)] p-5 backdrop-blur-xl">
          <Link href="/" className="flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-2xl bg-cyan-300/10 text-cyan-200 ring-1 ring-cyan-200/20"><Bot size={23} /></div>
            <div><div className="text-lg font-semibold tracking-[0.18em]">DARKO</div><div className="text-[11px] text-[var(--muted)]">BUSINESS OPERATOR</div></div>
          </Link>
          <div className="mt-10 text-[10px] font-semibold tracking-[0.2em] text-slate-500">WORKSPACE</div>
          <nav className="mt-3 space-y-1 text-sm">
            <Link className="flex items-center gap-3 rounded-xl bg-cyan-300/10 px-3 py-3 text-cyan-100 ring-1 ring-cyan-200/10" href="/"><LayoutDashboard size={17} /> Overview</Link>
            <Link className="flex items-center gap-3 rounded-xl px-3 py-3 text-slate-400 hover:bg-white/5" href="/approvals"><ShieldCheck size={17} /> Approvals</Link>
            <Link className="flex items-center gap-3 rounded-xl px-3 py-3 text-slate-400 hover:bg-white/5" href="/activity"><Activity size={17} /> Activity</Link>
            <Link className="flex items-center gap-3 rounded-xl px-3 py-3 text-slate-400 hover:bg-white/5" href="/notifications"><Bell size={17} /> Notifications</Link>
            <div className="px-3 pt-5 text-[10px] font-semibold tracking-[0.2em] text-slate-500">BUSINESS</div>
            <Link className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-slate-400 hover:bg-white/5" href="/projects"><Briefcase size={16} /> Projects</Link>
            <Link className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-slate-400 hover:bg-white/5" href="/tasks"><ClipboardList size={16} /> Tasks</Link>
            <Link className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-slate-400 hover:bg-white/5" href="/leads"><Users size={16} /> Leads</Link>
            <Link className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-slate-400 hover:bg-white/5" href="/clients"><Users size={16} /> Clients</Link>
            <Link className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-slate-400 hover:bg-white/5" href="/proposals"><FileText size={16} /> Proposals</Link>
            <Link className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-slate-400 hover:bg-white/5" href="/finance"><Wallet size={16} /> Finance</Link>
            <div className="px-3 pt-5 text-[10px] font-semibold tracking-[0.2em] text-slate-500">AI ASSISTANT</div>
            <Link className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-slate-400 hover:bg-white/5" href="/chat"><MessageCircle size={16} /> DARKO AI Chat</Link>
            <Link className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-slate-400 hover:bg-white/5" href="/voice"><Mic size={16} /> Voice assistant</Link>
            <Link className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-slate-400 hover:bg-white/5" href="/companion"><Monitor size={16} /> Windows companion</Link>
            <Link className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-slate-400 hover:bg-white/5" href="/integrations"><PlugZap size={16} /> Integrations</Link>
          </nav>
          <div className="mt-auto rounded-2xl border border-[var(--line)] bg-black/15 p-4">
            <div className="flex items-center gap-2 text-xs text-emerald-200"><span className="size-2 rounded-full bg-emerald-300" /> Workspace connected</div>
            <p className="mt-2 text-xs leading-5 text-slate-400">Private owner-scoped workspace. External actions remain disabled; an approval record does not execute an action.</p>
          </div>
        </aside>

        <section className="min-w-0">
          <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[var(--line)] bg-[var(--panel)] px-5 py-4 backdrop-blur-xl sm:px-7">
            <div><div className="text-xs text-[var(--muted)]">{organization.name.toUpperCase()} / PRIVATE WORKSPACE</div><h1 className="mt-1 text-xl font-semibold">Command center</h1></div>
            <div className="rounded-full border border-[var(--line)] px-3 py-2 text-xs text-slate-400">{displayName}</div>
          </header>

          <div className="mt-7">
            <div className="flex items-center gap-2 text-sm text-cyan-200"><Sparkles size={16} /> Workspace initialized</div>
            <h2 className="mt-3 max-w-3xl text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">Good to see you, <span className="bg-gradient-to-r from-cyan-200 to-emerald-200 bg-clip-text text-transparent">{displayName}.</span></h2>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-400 sm:text-base">{organization.description || "Your private workspace for projects, clients, and business operations."}</p>
          </div>

          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            {metrics.map(({ label, value, note, icon: Icon }) => (
              <div key={label} className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5 backdrop-blur-xl">
                <div className="flex items-center justify-between text-xs text-slate-400"><span>{label}</span><Icon size={17} className="text-cyan-200" /></div>
                <div className="mt-4 text-3xl font-semibold tabular-nums">{value}</div>
                <div className="mt-1 text-xs text-slate-500">{note}</div>
              </div>
            ))}
          </div>

          <div className="mt-8 grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
            <section className="rounded-3xl border border-[var(--line)] bg-[var(--panel)] p-5 sm:p-6">
              <div className="flex items-center justify-between"><div><h2 className="text-sm font-semibold">Recent activity</h2><p className="mt-1 text-xs text-slate-500">Audit events recorded for this workspace</p></div><Clock3 size={18} className="text-slate-500" /></div>
              {eventsError ? <p className="mt-5 rounded-xl border border-amber-300/20 bg-amber-300/10 p-3 text-sm text-amber-100">Could not load activity. Check the migration and RLS configuration.</p> :
                events?.length ? <ul className="mt-5 divide-y divide-[var(--line)]">{events.map((event) => <li key={event.id} className="py-3"><div className="text-sm text-slate-200">{event.summary}</div><div className="mt-1 text-[11px] text-slate-500">{event.event_type} · {new Date(event.created_at).toLocaleString()}</div></li>)}</ul> :
                <div className="mt-5 grid min-h-36 place-items-center rounded-2xl border border-dashed border-slate-700 text-center"><div><Activity className="mx-auto text-slate-500" size={24} /><p className="mt-3 text-sm text-slate-300">No activity recorded yet</p><p className="mt-1 text-xs text-slate-500">Workspace events will appear here.</p></div></div>}
            </section>
            <section className="rounded-3xl border border-[var(--line)] bg-[var(--panel)] p-5 sm:p-6">
              <div className="flex items-center justify-between"><h2 className="text-sm font-semibold">Approval queue</h2><ShieldCheck size={18} className="text-emerald-200" /></div>
              <div className="mt-6 grid min-h-36 place-items-center rounded-2xl border border-dashed border-slate-700 text-center"><div><CheckCircle2 className="mx-auto text-emerald-200" size={25} /><p className="mt-3 text-sm text-slate-300">{approvalsError ? "Approval count unavailable" : pendingCount ? `${pendingCount} request(s) awaiting review` : "Nothing needs approval"}</p><p className="mt-1 text-xs text-slate-500">Only you can approve consequential actions.</p></div></div>
              <Link href="/approvals" className="mt-4 inline-flex text-xs text-cyan-200 hover:text-cyan-100">Review approval queue →</Link>
              <div className="mt-5 flex items-center gap-2 text-xs leading-5 text-slate-500"><ShieldCheck size={15} className="shrink-0" /> No client messages, publishing, purchases, or deployments are triggered here.</div>
            </section>
          </div>
          <footer className="px-2 py-6 text-center text-[11px] text-slate-600">DARKO · Approval-first AI operations · Phase 9 integration framework</footer>
        </section>
      </div>
    </main>
  );
}
