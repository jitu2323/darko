"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

async function workspace() {
  if (!isSupabaseConfigured()) redirect("/setup");
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (authError || !userId) redirect("/login");
  const { data: organization, error } = await supabase.from("organizations").select("id").limit(1).maybeSingle();
  if (error) redirect("/?error=workspace");
  if (!organization) redirect("/onboarding");
  return { supabase, userId, organizationId: organization.id };
}

function textValue(form: FormData, key: string, max: number, required = false) {
  const value = String(form.get(key) ?? "").trim();
  if ((required && !value) || value.length > max) return null;
  return value || null;
}

function dateValue(form: FormData, key: string) {
  const value = String(form.get(key) ?? "").trim();
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value ? undefined : value;
}

function amountValue(form: FormData, key: string, required = false) {
  const raw = String(form.get(key) ?? "").trim();
  if (!raw) return required ? undefined : null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 && value <= 9999999999.99 ? value : undefined;
}

function finish(path: string) {
  revalidatePath(path);
  revalidatePath("/");
  redirect(path);
}

export async function createProject(form: FormData) {
  const { supabase, userId, organizationId } = await workspace();
  const name = textValue(form, "name", 160, true);
  const description = textValue(form, "description", 4000);
  const dueDate = dateValue(form, "dueDate");
  const budget = amountValue(form, "budget");
  if (!name || description === null && String(form.get("description") ?? "").trim().length > 4000 || dueDate === undefined || budget === undefined) redirect("/projects?error=invalid");
  const { error } = await supabase.from("projects").insert({
    organization_id: organizationId, created_by: userId, name, description,
    due_date: dueDate, budget_amount: budget, currency: "BDT", status: "active",
  });
  if (error) redirect("/projects?error=save");
  finish("/projects");
}

export async function createTask(form: FormData) {
  const { supabase, userId, organizationId } = await workspace();
  const title = textValue(form, "title", 180, true);
  const description = textValue(form, "description", 4000);
  const projectId = textValue(form, "projectId", 36);
  const dueDate = dateValue(form, "dueDate");
  const priority = String(form.get("priority") ?? "medium");
  if (!title || dueDate === undefined || !["low", "medium", "high", "urgent"].includes(priority) || (projectId && !/^[0-9a-f-]{36}$/i.test(projectId))) redirect("/tasks?error=invalid");
  const { error } = await supabase.from("tasks").insert({
    organization_id: organizationId, created_by: userId, title, description,
    project_id: projectId, due_date: dueDate, priority, status: "todo",
  });
  if (error) redirect("/tasks?error=save");
  finish("/tasks");
}

export async function createLead(form: FormData) {
  const { supabase, userId, organizationId } = await workspace();
  const name = textValue(form, "name", 160, true);
  const company = textValue(form, "company", 160);
  const email = textValue(form, "email", 254);
  const phone = textValue(form, "phone", 40);
  const source = textValue(form, "source", 100);
  const notes = textValue(form, "notes", 4000);
  const estimatedValue = amountValue(form, "estimatedValue");
  if (!name || estimatedValue === undefined || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) redirect("/leads?error=invalid");
  const { error } = await supabase.from("leads").insert({
    organization_id: organizationId, created_by: userId, name, company, email, phone, source,
    notes, estimated_value: estimatedValue, currency: "BDT", status: "new",
  });
  if (error) redirect("/leads?error=save");
  finish("/leads");
}

export async function createClientRecord(form: FormData) {
  const { supabase, userId, organizationId } = await workspace();
  const name = textValue(form, "name", 160, true);
  const company = textValue(form, "company", 160);
  const email = textValue(form, "email", 254);
  const phone = textValue(form, "phone", 40);
  const notes = textValue(form, "notes", 4000);
  if (!name || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) redirect("/clients?error=invalid");
  const { error } = await supabase.from("clients").insert({
    organization_id: organizationId, created_by: userId, name, company, email, phone, notes, status: "active",
  });
  if (error) redirect("/clients?error=save");
  finish("/clients");
}

export async function createProposal(form: FormData) {
  const { supabase, userId, organizationId } = await workspace();
  const title = textValue(form, "title", 180, true);
  const details = textValue(form, "details", 6000);
  const clientId = textValue(form, "clientId", 36);
  const amount = amountValue(form, "amount", true);
  const validUntil = dateValue(form, "validUntil");
  if (!title || amount === undefined || validUntil === undefined || (clientId && !/^[0-9a-f-]{36}$/i.test(clientId))) redirect("/proposals?error=invalid");
  const { error } = await supabase.from("proposals").insert({
    organization_id: organizationId, created_by: userId, title, details, client_id: clientId,
    amount, currency: "BDT", valid_until: validUntil, status: "draft",
  });
  if (error) redirect("/proposals?error=save");
  finish("/proposals");
}

export async function createFinanceEntry(form: FormData) {
  const { supabase, userId, organizationId } = await workspace();
  const entryType = String(form.get("entryType") ?? "");
  const category = textValue(form, "category", 80, true);
  const amount = amountValue(form, "amount", true);
  const description = textValue(form, "description", 1000);
  const occurredOn = dateValue(form, "occurredOn");
  if (!["income", "expense"].includes(entryType) || !category || amount === undefined || occurredOn === undefined) redirect("/finance?error=invalid");
  const { error } = await supabase.from("finance_entries").insert({
    organization_id: organizationId, created_by: userId, entry_type: entryType, category,
    amount, currency: "BDT", description, occurred_on: occurredOn ?? new Date().toISOString().slice(0, 10),
  });
  if (error) redirect("/finance?error=save");
  finish("/finance");
}

const STATUS_OPTIONS: Record<string, string[]> = {
  projects: ["active", "on_hold", "completed", "archived"],
  tasks: ["todo", "in_progress", "blocked", "done"],
  leads: ["new", "contacted", "qualified", "proposal", "won", "lost"],
  clients: ["active", "inactive"],
  proposals: ["draft", "sent", "accepted", "rejected", "expired"],
};

export async function updateWorkspaceStatus(form: FormData) {
  const { supabase, organizationId } = await workspace();
  const entity = String(form.get("entity") ?? "");
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "");
  const allowed = STATUS_OPTIONS[entity];
  if (!allowed || !/^[0-9a-f-]{36}$/i.test(id) || !allowed.includes(status)) redirect("/?error=invalid");
  const { data, error } = await supabase.from(entity).update({ status })
    .eq("id", id).eq("organization_id", organizationId).select("id").maybeSingle();
  if (error || !data) redirect("/" + entity + "?error=update");
  finish("/" + entity);
}
