import { redirect } from "next/navigation";
import { createWorkspace } from "./actions";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

type Props = { searchParams: Promise<{ error?: string }> };
const errors: Record<string, string> = {
  workspace_name: "Workspace name must be between 2 and 120 characters.",
  invalid_input: "One of the fields is invalid or too long.",
  profile: "DARKO could not save your profile. Please try again.",
  workspace: "DARKO could not create the workspace. Check whether it already exists or try again.",
};

export default async function OnboardingPage({ searchParams }: Props) {
  if (!isSupabaseConfigured()) redirect("/setup");
  const params = await searchParams;
  const supabase = await createClient();
  const { data: claimsData, error } = await supabase.auth.getClaims();
  if (error || !claimsData?.claims?.sub) redirect("/login");

  const { data: existing } = await supabase.from("organizations").select("id").limit(1).maybeSingle();
  if (existing) redirect("/");

  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <section className="w-full max-w-xl rounded-3xl border border-[var(--line)] bg-[var(--panel)] p-7 shadow-2xl backdrop-blur-xl sm:p-10">
        <div className="text-xs tracking-[0.2em] text-cyan-200">DARKO / WORKSPACE SETUP</div>
        <h1 className="mt-3 text-3xl font-semibold">Set up your command center</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">Create your private workspace for TASKMINT LAB JB. Your account remains the sole owner; team access is not enabled in this phase.</p>
        {params.error && <p role="alert" className="mt-5 rounded-xl border border-amber-300/20 bg-amber-300/10 p-3 text-sm text-amber-100">{errors[params.error] ?? "Something went wrong. Please try again."}</p>}
        <form action={createWorkspace} className="mt-7 space-y-4">
          <label className="block text-xs text-slate-400">Your display name
            <input name="displayName" maxLength={100} autoComplete="name" className="mt-2 w-full rounded-xl border border-[var(--line)] bg-black/20 px-4 py-3 text-sm text-white outline-none focus:border-cyan-200/50" placeholder="Your name" />
          </label>
          <label className="block text-xs text-slate-400">Workspace name <span className="text-cyan-200">*</span>
            <input name="name" required minLength={2} maxLength={120} defaultValue="TASKMINT LAB JB" className="mt-2 w-full rounded-xl border border-[var(--line)] bg-black/20 px-4 py-3 text-sm text-white outline-none focus:border-cyan-200/50" />
          </label>
          <label className="block text-xs text-slate-400">Preferred language
            <select name="locale" defaultValue="bn" className="mt-2 w-full rounded-xl border border-[var(--line)] bg-black/20 px-4 py-3 text-sm text-white outline-none focus:border-cyan-200/50">
              <option value="bn">বাংলা</option><option value="en">English</option>
            </select>
          </label>
          <label className="block text-xs text-slate-400">What does this workspace manage?
            <textarea name="description" maxLength={2000} rows={3} className="mt-2 w-full rounded-xl border border-[var(--line)] bg-black/20 px-4 py-3 text-sm text-white outline-none focus:border-cyan-200/50" defaultValue="AI products, websites, SaaS projects, client relationships, and business operations." />
          </label>
          <button className="w-full rounded-xl bg-cyan-200 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-100">Create private workspace</button>
        </form>
        <p className="mt-5 text-xs leading-5 text-slate-500">Setup only creates your profile, workspace, and an audit event. It does not send messages, publish content, spend money, or deploy projects.</p>
      </section>
    </main>
  );
}
