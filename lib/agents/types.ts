import type { SupabaseClient } from "@supabase/supabase-js";

export type ToolCtx = { supabase: SupabaseClient; agent: string };
export type Tool = {
  name: string;
  description: string;
  parameters: Record<string, unknown>; // JSON schema
  run: (ctx: ToolCtx, args: Record<string, unknown>) => Promise<unknown>;
};
export type Agent = { name: string; id: string; instruction: string; tools: Tool[] };
export type TraceEntry = { agent: string; tool: string; ok: boolean };

export function reqStr(a: Record<string, unknown>, k: string, max = 2000): string {
  const v = a[k];
  if (typeof v !== "string" || !v.trim() || v.length > max) throw new Error(`${k} must be a non-empty string up to ${max} characters`);
  return v.trim();
}
export function optStr(a: Record<string, unknown>, k: string, max = 2000): string | undefined {
  const v = a[k];
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string" || v.length > max) throw new Error(`${k} must be a string up to ${max} characters`);
  return v.trim();
}
export function optNum(a: Record<string, unknown>, k: string): number | undefined {
  const v = a[k];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new Error(`${k} must be a non-negative number`);
  return v;
}
export function oneOf<T extends string>(v: unknown, options: readonly T[], k: string): T {
  if (typeof v !== "string" || !(options as readonly string[]).includes(v)) throw new Error(`${k} must be one of: ${options.join(", ")}`);
  return v as T;
}
export function uuid(a: Record<string, unknown>, k: string): string {
  const v = a[k];
  if (typeof v !== "string" || !/^[0-9a-f-]{36}$/i.test(v)) throw new Error(`${k} must be a valid id`);
  return v;
}