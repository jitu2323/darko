import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { createProject } from "@/app/workspace/actions";
import { ErrorNotice, StatusForm, WorkspaceShell } from "@/app/workspace/shell";

export const dynamic = "force-dynamic";
export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!isSupabaseConfigured()) redirect("/setup");
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getClaims();
  if (authError || !auth?.claims?.sub) redirect("/login");
  const [{ data: org }, params] = await Promise.all([
    supabase.from("organizations").select("id").limit(1).maybeSingle(), searchParams,
  ]);
  if (!org) redirect("/onboarding");
  const { data, error } = await supabase.from("projects").select("id,name,description,status,due_date,budget_amount,created_at").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(100);
  return <WorkspaceShell title="Projects" description="Track active work, deadlines, and project budgets.">
    <ErrorNotice error={params.error} />
    <div className="mt-7 grid gap-5 lg:grid-cols-[340px_1fr]">
      <form action={createProject} className="h-fit rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5">
        <h2 className="text-sm font-semibold">Create project</h2>
        <label className="mt-4 block text-xs text-slate-400">Project name<input required name="name" maxLength={160} className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" placeholder="Website redesign" /></label>
        <label className="mt-3 block text-xs text-slate-400">Description<textarea name="description" maxLength={4000} rows={3} className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <label className="mt-3 block text-xs text-slate-400">Due date<input name="dueDate" type="date" className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <label className="mt-3 block text-xs text-slate-400">Budget (BDT)<input name="budget" type="number" min="0.01" step="0.01" className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <button className="mt-4 w-full rounded-xl bg-cyan-200 px-4 py-3 text-sm font-semibold text-slate-950">Add project</button>
      </form>
      <section className="space-y-3">{error ? <p role="alert" className="rounded-xl border border-amber-300/20 p-4 text-sm text-amber-100">Could not load projects. Verify the DARKO migration.</p> : data?.length ? data.map((p) => <article key={p.id} className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><h3 className="font-medium">{p.name}</h3>{p.description && <p className="mt-1 text-sm text-slate-400">{p.description}</p>}<p className="mt-3 text-xs text-slate-500">{p.due_date ? "Due " + p.due_date : "No due date"}{p.budget_amount ? " · ৳" + Number(p.budget_amount).toLocaleString("en-BD") : ""}</p></div><StatusForm entity="projects" id={p.id} status={p.status} options={["active","on_hold","completed","archived"]} /></div></article>) : <div className="rounded-2xl border border-dashed border-slate-700 p-10 text-center text-sm text-slate-400">No projects yet. Create your first project.</div>}</section>
    </div>
  </WorkspaceShell>;
}
