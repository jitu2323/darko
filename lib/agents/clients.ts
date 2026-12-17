import { requestApproval } from "../approvals";
import { type Agent, type Tool, oneOf, optNum, reqStr, uuid } from "./types";

const tools: Tool[] = [
  {
    name: "list_clients",
    description: "List the owner's clients (max 25).",
    parameters: { type: "object", properties: {} },
    async run({ supabase }) {
      const { data, error } = await supabase.from("clients").select("id,name,contact,status").order("created_at", { ascending: false }).limit(25);
      if (error) throw new Error("Could not read clients");
      return data;
    },
  },
  {
    name: "list_proposals",
    description: "List the owner's proposals (max 25).",
    parameters: { type: "object", properties: {} },
    async run({ supabase }) {
      const { data, error } = await supabase.from("proposals").select("id,title,amount,status,client_id").order("created_at", { ascending: false }).limit(25);
      if (error) throw new Error("Could not read proposals");
      return data;
    },
  },
  {
    name: "create_proposal_draft",
    description: "Save a proposal or quotation as a DRAFT. It is not sent to anyone.",
    parameters: { type: "object", required: ["title", "body"], properties: { title: { type: "string" }, amount: { type: "number" }, body: { type: "string" }, client_id: { type: "string" } } },
    async run({ supabase }, a) {
      const row: Record<string, unknown> = { title: reqStr(a, "title", 200), body: reqStr(a, "body", 8000), amount: optNum(a, "amount"), status: "draft" };
      if (a.client_id !== undefined) row.client_id = uuid(a, "client_id");
      const { data, error } = await supabase.from("proposals").insert(row).select("id").single();
      if (error) throw new Error("Could not save the proposal");
      return { proposal_id: data.id, saved: true, status: "draft" };
    },
  },
  {
    name: "request_client_message_approval",
    description: "Ask the owner to approve sending a message to a client. This ONLY creates a pending approval request. Nothing is sent. Provide the exact final text.",
    parameters: { type: "object", required: ["client_id", "channel", "message"], properties: { client_id: { type: "string" }, channel: { type: "string", enum: ["email", "facebook", "whatsapp", "other"] }, message: { type: "string" } } },
    async run({ supabase, agent }, a) {
      const clientId = uuid(a, "client_id");
      const channel = oneOf(a.channel, ["email", "facebook", "whatsapp", "other"] as const, "channel");
      const message = reqStr(a, "message", 4000);
      const { data: client } = await supabase.from("clients").select("id,name,contact").eq("id", clientId).maybeSingle();
      if (!client) throw new Error("Client not found");
      const approvalId = await requestApproval(supabase, {
        requestedBy: agent, action: `Send ${channel} message to client ${client.name}`,
        reason: "The Client Relations agent drafted a reply or update for this client.", targetResource: `${channel}: ${client.contact ?? "contact not recorded"}`,
        payload: { client_id: clientId, channel, message }, risks: "Messages to clients are external and cannot be unsent. Check the wording, prices and promises.",
      });
      return { approval_id: approvalId, status: "pending", note: "Nothing has been sent. The owner must approve first, and sending is not connected yet." };
    },
  },
];

export const clientRelationsAgent: Agent = {
  name: "CLIENT RELATIONS AGENT", id: "CLIENT_RELATIONS",
  instruction: `You are DARKO's CLIENT RELATIONS AGENT. You organise client records, draft replies and quotations (Bangla or English as asked) and save proposal drafts. You never send anything: use request_client_message_approval, which only creates a pending request. Do not invent prices, promises, deadlines or client details; use only what the owner or the records say, and ask the owner when something is missing. Never say something was sent or saved unless a tool confirmed it.`,
  tools,
};