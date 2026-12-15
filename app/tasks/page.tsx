import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { createTask } from "@/app/workspace/actions";
import { ErrorNotice, StatusForm, WorkspaceShell } from "@/app/workspace/shell";

export const dynamic = "force-dynamic";
export default async function TasksPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!isSupabaseConfigured()) redirect("/setup");
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getClaims();
  if (authError || !auth?.claims?.sub) redirect("/login");
  const [{ data: org }, params] = await Promise.all([supabase.from("organizations").select("id").limit(1).maybeSingle(), searchParams]);
  if (!org) redirect("/onboarding");
  const [{ data: tasks, error }, { data: projects }] = await Promise.all([
    supabase.from("tasks").select("id,title,description,status,priority,due_date,project_id,created_at").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(100),
    supabase.from("projects").select("id,name").eq("organization_id", org.id).order("name"),
  ]);
  return <WorkspaceShell title="Tasks" description="Break projects into trackable actions and deadlines.">
    <ErrorNotice error={params.error} />
    <div className="mt-7 grid gap-5 lg:grid-cols-[340px_1fr]">
      <form action={createTask} className="h-fit rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5">
        <h2 className="text-sm font-semibold">Create task</h2>
        <label className="mt-4 block text-xs text-slate-400">Task title<input required name="title" maxLength={180} className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <label className="mt-3 block text-xs text-slate-400">Project<select name="projectId" defaultValue="" className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white"><option value="">No project</option>{projects?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="mt-3 block text-xs text-slate-400">Description<textarea name="description" maxLength={4000} rows={3} className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <label className="mt-3 block text-xs text-slate-400">Priority<select name="priority" defaultValue="medium" className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white"><option>low</option><option>medium</option><option>high</option><option>urgent</option></select></label>
        <label className="mt-3 block text-xs text-slate-400">Due date<input name="dueDate" type="date" className="mt-2 w-full rounded-xl border border-[var(--line)] bg-slate-950/70 p-3 text-sm text-white" /></label>
        <button className="mt-4 w-full rounded-xl bg-cyan-200 px-4 py-3 text-sm font-semibold text-slate-950">Add task</button>
      </form>
      <section className="space-y-3">{error ? <p role="alert" className="rounded-xl border border-amber-300/20 p-4 text-sm text-amber-100">Could not load tasks. Verify the DARKO migration.</p> : tasks?.length ? tasks.map((t) => <article key={t.id} className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><h3 className="font-medium">{t.title}</h3>{t.description && <p className="mt-1 text-sm text-slate-400">{t.description}</p>}<p className="mt-3 text-xs text-slate-500">{t.priority} priority · {t.due_date ? "Due " + t.due_date : "No due date"}</p></div><StatusForm entity="tasks" id={t.id} status={t.status} options={["todo","in_progress","blocked","done"]} /></div></article>) : <div className="rounded-2xl border border-dashed border-slate-700 p-10 text-center text-sm text-slate-400">No tasks yet. Add the next action.</div>}</section>
    </div>
  </WorkspaceShell>;
}
