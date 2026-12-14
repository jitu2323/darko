import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";

import {
  Activity,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Clock3,
  Command,
  LayoutDashboard,
  MessageSquare,
  Mic,
  Plus,
  ShieldCheck,
  Sparkles,
  Workflow,
} from "lucide-react";

const metrics = [
  { label: "Tasks in progress", value: "0", note: "No active cloud jobs", icon: Workflow },
  { label: "Awaiting approval", value: "0", note: "You stay in control", icon: ShieldCheck },
  { label: "Completed today", value: "0", note: "Activity will appear here", icon: CheckCircle2 },
];

const shortcuts = [
  { title: "Find new clients", detail: "Research prospects and prepare outreach drafts.", icon: ArrowUpRight },
  { title: "Review a project", detail: "Audit a website, codebase, or delivery checklist.", icon: Activity },
  { title: "Create a task", detail: "Plan work and track it from one workspace.", icon: Plus },
];

export default async function Home() {
  if (!isSupabaseConfigured()) redirect("/setup");
  return (
    <main className="min-h-screen p-4 sm:p-6 lg:p-8">
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-[1440px] grid-cols-1 gap-5 lg:grid-cols-[248px_1fr]">
        <aside className="flex flex-col rounded-3xl border border-[var(--line)] bg-[var(--panel)] p-5 backdrop-blur-xl">
          <a href="#" className="flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-2xl bg-cyan-300/10 text-cyan-200 ring-1 ring-cyan-200/20"><Bot size={23} /></div>
            <div><div className="text-lg font-semibold tracking-[0.18em]">DARKO</div><div className="text-[11px] text-[var(--muted)]">BUSINESS OPERATOR</div></div>
          </a>
          <div className="mt-10 text-[10px] font-semibold tracking-[0.2em] text-slate-500">WORKSPACE</div>
          <nav className="mt-3 space-y-1 text-sm">
            <a className="flex items-center gap-3 rounded-xl bg-cyan-300/10 px-3 py-3 text-cyan-100 ring-1 ring-cyan-200/10" href="#"><LayoutDashboard size={17} /> Overview</a>
            <a className="flex items-center gap-3 rounded-xl px-3 py-3 text-slate-400 hover:bg-white/5" href="#assistant"><MessageSquare size={17} /> Assistant</a>
            <a className="flex items-center gap-3 rounded-xl px-3 py-3 text-slate-400 hover:bg-white/5" href="#approvals"><ShieldCheck size={17} /> Approvals</a>
            <a className="flex items-center gap-3 rounded-xl px-3 py-3 text-slate-400 hover:bg-white/5" href="#activity"><Activity size={17} /> Activity</a>
          </nav>
          <div className="mt-auto rounded-2xl border border-[var(--line)] bg-black/15 p-4">
            <div className="flex items-center gap-2 text-xs text-emerald-200"><span className="size-2 rounded-full bg-emerald-300" /> Workspace initialized</div>
            <p className="mt-2 text-xs leading-5 text-slate-400">Secure foundations first. Integrations will be connected in later milestones.</p>
          </div>
        </aside>

        <section className="min-w-0">
          <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[var(--line)] bg-[var(--panel)] px-5 py-4 backdrop-blur-xl sm:px-7">
            <div><div className="text-xs text-[var(--muted)]">TASKMINT LAB JB / PRIVATE WORKSPACE</div><h1 className="mt-1 text-xl font-semibold">Command center</h1></div>
            <div className="flex items-center gap-2 rounded-full border border-[var(--line)] px-3 py-2 text-xs text-slate-400"><span className="size-2 rounded-full bg-amber-300" /> Setup mode</div>
          </header>

          <div className="mt-7">
            <div className="flex items-center gap-2 text-sm text-cyan-200"><Sparkles size={16} /> DARKO is ready for its first setup</div>
            <h2 className="mt-3 max-w-3xl text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">One command center for your <span className="bg-gradient-to-r from-cyan-200 to-emerald-200 bg-clip-text text-transparent">entire business.</span></h2>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-400 sm:text-base">Plan projects, discover clients, review work, and coordinate your operations. DARKO prepares the work; you approve consequential actions.</p>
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

          <div className="mt-8 grid gap-5 xl:grid-cols-[1.3fr_0.7fr]">
            <div className="rounded-3xl border border-[var(--line)] bg-[var(--panel)] p-5 sm:p-6" id="assistant">
              <div className="flex items-center justify-between"><div><div className="text-sm font-semibold">Talk to DARKO</div><div className="mt-1 text-xs text-slate-500">AI chat integration is the next milestone</div></div><div className="rounded-xl bg-violet-300/10 p-2 text-violet-200"><Command size={18} /></div></div>
              <div className="mt-6 rounded-2xl border border-dashed border-slate-700 bg-black/10 p-5">
                <div className="flex items-start gap-3"><div className="grid size-9 shrink-0 place-items-center rounded-xl bg-cyan-300/10 text-cyan-200"><Bot size={18} /></div><div><div className="text-sm font-medium">DARKO</div><p className="mt-1 text-sm leading-6 text-slate-400">Your workspace is initialized. Once the AI provider and secure server-side configuration are connected, you’ll be able to work with me in Bangla or English.</p></div></div>
              </div>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row"><div className="flex flex-1 items-center gap-2 rounded-xl border border-[var(--line)] bg-black/20 px-4 py-3 text-sm text-slate-500">Ask DARKO to plan, research, or review…</div><button disabled className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-200/20 px-4 py-3 text-sm font-medium text-cyan-100 opacity-60"><Mic size={16} /> Voice soon</button></div>
              <p className="mt-2 text-[11px] text-slate-600">Chat and voice controls are intentionally inactive until authentication, AI routing, and permission checks are implemented.</p>
            </div>

            <div className="rounded-3xl border border-[var(--line)] bg-[var(--panel)] p-5 sm:p-6" id="approvals">
              <div className="flex items-center justify-between"><div className="text-sm font-semibold">Approval queue</div><ShieldCheck size={18} className="text-emerald-200" /></div>
              <div className="mt-6 grid min-h-36 place-items-center rounded-2xl border border-dashed border-slate-700 text-center"><div><CheckCircle2 className="mx-auto text-emerald-200" size={25} /><p className="mt-3 text-sm text-slate-300">Nothing needs approval</p><p className="mt-1 text-xs text-slate-500">Pending actions will appear here.</p></div></div>
              <div className="mt-5 flex items-center gap-2 text-xs leading-5 text-slate-500"><ShieldCheck size={15} className="shrink-0" /> DARKO cannot publish, message clients, spend money, or deploy without your approval.</div>
            </div>
          </div>

          <div className="mt-5 rounded-3xl border border-[var(--line)] bg-[var(--panel)] p-5 sm:p-6" id="activity">
            <div className="flex items-center justify-between"><div className="text-sm font-semibold">Quick actions</div><Clock3 size={17} className="text-slate-500" /></div>
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              {shortcuts.map(({ title, detail, icon: Icon }) => <div key={title} className="rounded-2xl border border-[var(--line)] bg-black/10 p-4"><Icon size={18} className="text-cyan-200" /><div className="mt-3 text-sm font-medium">{title}</div><p className="mt-1 text-xs leading-5 text-slate-500">{detail}</p></div>)}
            </div>
          </div>
          <footer className="px-2 py-6 text-center text-[11px] text-slate-600">DARKO · Approval-first AI operations · Early foundation v0.1</footer>
        </section>
      </div>
    </main>
  );
}
