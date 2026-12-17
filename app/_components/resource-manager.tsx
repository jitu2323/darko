"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export type Field = {
  name: string;
  label: string;
  type: "text" | "textarea" | "number" | "date" | "select";
  required?: boolean;
  options?: string[];
  defaultValue?: string;
};
export type ResourceConfig = {
  table: string;
  title: string;
  singular: string;
  description: string;
  fields: Field[];
  columns: { key: string; label: string; format?: "money" | "date" }[];
  statusField?: string;       // field that can be changed inline
  hasUpdatedAt?: boolean;
  orderBy: string;
};
type Row = Record<string, string | number | null> & { id: string };

const input = "mt-1 w-full rounded-xl border border-[var(--line)] bg-black/20 px-3 py-2 text-sm text-white outline-none focus:border-cyan-200/50";

export function ResourceManager({ config }: { config: ResourceConfig }) {
  const clientRef = useRef<ReturnType<typeof createClient> | null>(null);
  const sb = useCallback(() => (clientRef.current ??= createClient()), []);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string>>(() =>
    Object.fromEntries(config.fields.map((f) => [f.name, f.defaultValue ?? (f.type === "select" ? f.options![0] : "")]))
  );

  const load = useCallback(async () => {
    const { data, error: e } = await sb().from(config.table).select("*").order(config.orderBy, { ascending: false }).limit(200);
    if (e) setError("Could not load data. Have the database migrations been applied?");
    else { setRows((data as Row[]) ?? []); setError(""); }
    setLoading(false);
  }, [sb, config.table, config.orderBy]);

  useEffect(() => { void load(); }, [load]);

  async function add(ev: FormEvent) {
    ev.preventDefault();
    const payload: Record<string, string | number> = {};
    for (const f of config.fields) {
      const v = (form[f.name] ?? "").trim();
      if (!v) { if (f.required) return setError(`${f.label} is required.`); continue; }
      if (f.type === "number") {
        const n = Number(v);
        if (!Number.isFinite(n) || n < 0) return setError(`${f.label} must be a valid positive number.`);
        payload[f.name] = n;
      } else payload[f.name] = v;
    }
    setSaving(true); setError("");
    const { error: e } = await sb().from(config.table).insert(payload);
    setSaving(false);
    if (e) return setError("Could not save. Check the values and try again.");
    setForm(Object.fromEntries(config.fields.map((f) => [f.name, f.defaultValue ?? (f.type === "select" ? f.options![0] : "")])));
    await load();
  }

  async function setStatus(id: string, value: string) {
    const patch: Record<string, string> = { [config.statusField!]: value };
    if (config.hasUpdatedAt) patch.updated_at = new Date().toISOString();
    const { error: e } = await sb().from(config.table).update(patch).eq("id", id);
    if (e) setError("Could not update."); else await load();
  }

  async function remove(id: string) {
    const { error: e } = await sb().from(config.table).delete().eq("id", id);
    setConfirmId(null);
    if (e) setError("Could not delete."); else await load();
  }

  const fmt = (v: string | number | null, f?: "money" | "date") =>
    v === null || v === "" ? "—" : f === "money" ? Number(v).toLocaleString() : f === "date" ? new Date(String(v)).toLocaleDateString() : String(v);
  const statusOptions = config.fields.find((f) => f.name === config.statusField)?.options;

  return (
    <main className="mx-auto max-w-5xl p-4 sm:p-6">
      <Link href="/" className="flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200"><ArrowLeft size={14} /> Dashboard</Link>
      <h1 className="mt-4 text-2xl font-semibold">{config.title}</h1>
      <p className="mt-1 text-sm text-slate-400">{config.description}</p>
      {error && <p role="alert" className="mt-4 rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-sm text-amber-100">{error}</p>}

      <form onSubmit={add} className="mt-6 grid gap-3 rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5 sm:grid-cols-2">
        <div className="text-sm font-semibold sm:col-span-2">Add {config.singular}</div>
        {config.fields.map((f) => (
          <label key={f.name} className={`block text-xs text-slate-400 ${f.type === "textarea" ? "sm:col-span-2" : ""}`}>
            {f.label}{f.required && " *"}
            {f.type === "textarea" ? <textarea rows={3} value={form[f.name]} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })} className={input} />
            : f.type === "select" ? <select value={form[f.name]} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })} className={input}>{f.options!.map((o) => <option key={o}>{o}</option>)}</select>
            : <input type={f.type === "number" ? "number" : f.type} step={f.type === "number" ? "0.01" : undefined} min={f.type === "number" ? 0 : undefined} value={form[f.name]} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })} className={input} />}
          </label>
        ))}
        <button disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-200 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50 sm:col-span-2 sm:w-40">
          {saving ? <LoaderCircle size={15} className="animate-spin" /> : <Plus size={15} />} Save
        </button>
      </form>

      <div className="mt-6 overflow-x-auto rounded-2xl border border-[var(--line)]">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-slate-500"><tr>{config.columns.map((c) => <th key={c.key} className="p-3 font-medium">{c.label}</th>)}<th className="p-3" /></tr></thead>
          <tbody className="divide-y divide-[var(--line)]">
            {loading && <tr><td colSpan={config.columns.length + 1} className="p-6 text-center text-slate-500">Loading…</td></tr>}
            {!loading && rows.length === 0 && <tr><td colSpan={config.columns.length + 1} className="p-8 text-center text-slate-500">No {config.title.toLowerCase()} yet. Add your first one above.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}>
                {config.columns.map((c) => (
                  <td key={c.key} className="max-w-[260px] truncate p-3 text-slate-300">
                    {c.key === config.statusField && statusOptions
                      ? <select aria-label="Status" value={String(r[c.key])} onChange={(e) => void setStatus(r.id, e.target.value)} className="rounded-lg border border-[var(--line)] bg-black/20 px-2 py-1 text-xs">{statusOptions.map((o) => <option key={o}>{o}</option>)}</select>
                      : fmt(r[c.key], c.format)}
                  </td>
                ))}
                <td className="whitespace-nowrap p-3 text-right">
                  {confirmId === r.id
                    ? <span className="text-xs"><button onClick={() => void remove(r.id)} className="text-rose-300">Confirm delete</button> · <button onClick={() => setConfirmId(null)} className="text-slate-400">Cancel</button></span>
                    : <button aria-label="Delete" onClick={() => setConfirmId(r.id)} className="text-slate-500 hover:text-rose-300"><Trash2 size={15} /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}