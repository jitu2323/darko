import type { SupabaseClient } from "@supabase/supabase-js";

export type ApprovalRequest = {
  requestedBy: string;      // agent name, e.g. "SALES AGENT"
  action: string;           // what DARKO wants to do
  reason: string;           // why
  targetResource?: string;  // account or resource affected
  payload: Record<string, unknown>; // exact content or changes
  risks?: string;
};

/**
 * The only way agent code may ask to perform a consequential action.
 * It can only create a *pending* request. Deciding is a separate owner-only step
 * enforced by RLS and database triggers, so an agent cannot approve its own request.
 */
export async function requestApproval(supabase: SupabaseClient, req: ApprovalRequest) {
  const { data, error } = await supabase
    .from("approvals")
    .insert({
      requested_by: req.requestedBy,
      action: req.action,
      reason: req.reason,
      target_resource: req.targetResource ?? null,
      payload: req.payload,
      risks: req.risks ?? null,
      status: "pending",
    })
    .select("id")
    .single();
  if (error) throw new Error("Could not create approval request");
  return data.id as string;
}