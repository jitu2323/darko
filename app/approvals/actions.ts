"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function decideApproval(formData: FormData) {
  if (!isSupabaseConfigured()) redirect("/setup");

  const approvalId = String(formData.get("approvalId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "");
  if (!UUID_PATTERN.test(approvalId) || !["approved", "rejected"].includes(decision)) {
    redirect("/approvals?error=invalid_request");
  }

  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || !claimsData?.claims?.sub) redirect("/login");

  // RLS scopes this read to the signed-in owner's organization.
  const { data: pending, error: readError } = await supabase
    .from("approvals")
    .select("id")
    .eq("id", approvalId)
    .eq("status", "pending")
    .maybeSingle();

  if (readError) redirect("/approvals?error=read_failed");
  if (!pending) redirect("/approvals?error=not_pending");

  // Compare-and-set prevents two tabs from deciding the same request.
  // The database trigger stamps reviewer/time and writes the audit event atomically.
  const { data: updated, error: updateError } = await supabase
    .from("approvals")
    .update({ status: decision })
    .eq("id", approvalId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (updateError) redirect("/approvals?error=decision_failed");
  if (!updated) redirect("/approvals?error=already_reviewed");

  revalidatePath("/approvals");
  revalidatePath("/activity");
  revalidatePath("/");
  redirect("/approvals?updated=" + decision);
}
