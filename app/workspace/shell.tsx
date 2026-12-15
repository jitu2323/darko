import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { updateWorkspaceStatus } from "./actions";

export function WorkspaceShell({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-6xl p-4 sm:p-8">
      <Link href="/" className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200"><ArrowLeft size={14} /> Command center</Link>
      <header className="mt-6"><div className="text-[10px] font-semibold tracking-[0.2em] text-cyan-200">DARKO / WORKSPACE</div><h1 className="mt-2 text-3xl font-semibold">{title}</h1><p className="mt-2 text-sm text-slate-400">{description}</p></header>
      {children}
    </main>
  );
}

export function StatusForm({ entity, id, status, options }: { entity: string; id: string; status: string; options: string[] }) {
  return (
    <form action={updateWorkspaceStatus} className="flex items-center gap-2">
      <input type="hidden" name="entity" value={entity} />
      <input type="hidden" name="id" value={id} />
      <select name="status" defaultValue={status} aria-label={entity + " status"} className="rounded-lg border border-[var(--line)] bg-slate-950 px-2 py-2 text-xs text-slate-200">
        {options.map((option) => <option key={option} value={option}>{option.replaceAll("_", " ")}</option>)}
      </select>
      <button type="submit" className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs text-cyan-100 hover:bg-white/5">Save</button>
    </form>
  );
}

export function ErrorNotice({ error }: { error?: string }) {
  if (!error) return null;
  const message = error === "invalid" ? "Check the fields and try again." : error === "update" ? "Could not update this record." : "Could not save the record. Check the database migration and try again.";
  return <p role="alert" className="mt-5 rounded-xl border border-amber-300/20 bg-amber-300/10 p-3 text-sm text-amber-100">{message}</p>;
}
