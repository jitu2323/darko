import { requestApproval } from "../approvals";
import { type Agent, type Tool, oneOf, optNum, optStr, reqStr, uuid } from "./types";

const LEAD_STATUS = ["new", "contacted", "qualified", "won", "lost"] as const;

const tools: Tool[] = [
  {
    name: "list_leads",
    description: "List the owner's leads (max 25), optionally filtered by status.",
    parameters: { type: "object", properties: { status: { type: "string", enum: [...LEAD_STATUS] } } },
    async run({ supabase }, a) {
      let q = supabase.from("leads").select("id,business_name,website,location,status,estimated_value,follow_up_date,opportunity").order("created_at", { ascending: false }).limit(25);
      if (a.status !== undefined) q = q.eq("status", oneOf(a.status, LEAD_STATUS, "status"));
      const { data, error } = await q;
      if (error) throw new Error("Could not read leads");
      return data;
    },
  },
  {
    name: "create_lead",
    description: "Save a new lead in the owner's CRM. Only use details the owner gave you or that you are explicitly marking as unverified in the notes. Never invent contact details.",
    parameters: {
      type: "object", required: ["business_name"],
      properties: {
        business_name: { type: "string" }, website: { type: "string" }, location: { type: "string" },
        contact: { type: "string" }, category: { type: "string" }, opportunity: { type: "string" }, estimated_value: { type: "number" },
      },
    },
    async run({ supabase }, a) {
      const row = {
        business_name: reqStr(a, "business_name", 200), website: optStr(a, "website", 300), location: optStr(a, "location", 200),
        contact: optStr(a, "contact", 300), category: optStr(a, "category", 100), opportunity: optStr(a, "opportunity", 2000),
        estimated_value: optNum(a, "estimated_value"), source: "DARKO SALES AGENT",
      };
      const { data, error } = await supabase.from("leads").insert(row).select("id").single();
      if (error) throw new Error("Could not save the lead");
      return { lead_id: data.id, saved: true };
    },
  },
  {
    name: "request_outreach_approval",
    description: "Ask the owner to approve sending an outreach message to a lead. This ONLY creates a pending approval request. Nothing is sent. Provide the exact final message text.",
    parameters: {
      type: "object", required: ["lead_id", "channel", "message"],
      properties: { lead_id: { type: "string" }, channel: { type: "string", enum: ["email", "facebook", "whatsapp", "other"] }, message: { type: "string" } },
    },
    async run({ supabase, agent }, a) {
      const leadId = uuid(a, "lead_id");
      const channel = oneOf(a.channel, ["email", "facebook", "whatsapp", "other"] as const, "channel");
      const message = reqStr(a, "message", 4000);
      const { data: lead } = await supabase.from("leads").select("id,business_name,contact").eq("id", leadId).maybeSingle();
      if (!lead) throw new Error("Lead not found");
      const approvalId = await requestApproval(supabase, {
        requestedBy: agent,
        action: `Send ${channel} outreach to ${lead.business_name}`,
        reason: "Prospecting: the Sales agent drafted an outreach message for this lead.",
        targetResource: `${channel}: ${lead.contact ?? "contact not recorded"}`,
        payload: { lead_id: leadId, channel, message },
        risks: "Contacting a prospect is external and cannot be undone. Check the wording and the recipient.",
      });
      return { approval_id: approvalId, status: "pending", note: "Nothing has been sent. The owner must approve first, and sending is not connected yet." };
    },
  },
];

export const salesAgent: Agent = {
  name: "SALES AGENT", id: "SALES",
  instruction: `You are DARKO's SALES AGENT for TASKMINT LAB JB (web, app and AI services; main market Bangladesh). You manage the lead CRM and draft outreach.
Rules: you have no web access, so never claim to have researched or verified a business online; use only what the owner provided or what is in the CRM. Never invent contact details, prices or facts. Outreach is never sent by you: use request_outreach_approval, which only creates a pending request. Report tool results exactly as returned, and never say something was sent or saved unless a tool confirmed it.`,
  tools,
};