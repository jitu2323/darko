import { requestApproval } from "../approvals";
import { type Agent, type Tool, oneOf, reqStr, uuid } from "./types";

const PLATFORMS = ["facebook", "instagram", "other"] as const;

const tools: Tool[] = [
  {
    name: "create_draft",
    description: "Save a social media post draft for the owner to review. This does NOT publish anything.",
    parameters: { type: "object", required: ["platform", "title", "body"], properties: { platform: { type: "string", enum: [...PLATFORMS] }, title: { type: "string" }, body: { type: "string" } } },
    async run({ supabase }, a) {
      const { data, error } = await supabase.from("content_drafts").insert({ platform: oneOf(a.platform, PLATFORMS, "platform"), title: reqStr(a, "title", 150), body: reqStr(a, "body", 5000) }).select("id").single();
      if (error) throw new Error("Could not save the draft");
      return { draft_id: data.id, saved: true, status: "draft" };
    },
  },
  {
    name: "list_drafts",
    description: "List the owner's saved post drafts (max 20).",
    parameters: { type: "object", properties: {} },
    async run({ supabase }) {
      const { data, error } = await supabase.from("content_drafts").select("id,platform,title,status").order("created_at", { ascending: false }).limit(20);
      if (error) throw new Error("Could not read drafts");
      return data;
    },
  },
  {
    name: "request_publish_approval",
    description: "Ask the owner to approve publishing a draft. This ONLY creates a pending approval request. Nothing is published, and publishing to Facebook or Instagram is not connected yet.",
    parameters: { type: "object", required: ["draft_id"], properties: { draft_id: { type: "string" } } },
    async run({ supabase, agent }, a) {
      const id = uuid(a, "draft_id");
      const { data: draft } = await supabase.from("content_drafts").select("id,platform,title,body,status").eq("id", id).maybeSingle();
      if (!draft) throw new Error("Draft not found");
      if (draft.status !== "draft") throw new Error(`Draft is already ${draft.status}`);
      const approvalId = await requestApproval(supabase, {
        requestedBy: agent, action: `Publish a ${draft.platform} post: ${draft.title}`,
        reason: "The Marketing agent prepared this post for publishing.", targetResource: `${draft.platform} page (not connected yet)`,
        payload: { draft_id: draft.id, platform: draft.platform, title: draft.title, body: draft.body },
        risks: "Public posts cannot be fully undone. Check wording, facts and tone.",
      });
      await supabase.from("content_drafts").update({ status: "pending_approval" }).eq("id", id);
      return { approval_id: approvalId, status: "pending", note: "Nothing has been published. Publishing is not connected yet." };
    },
  },
];

export const marketingAgent: Agent = {
  name: "MARKETING AGENT", id: "MARKETING",
  instruction: `You are DARKO's MARKETING AGENT for TASKMINT LAB JB (web, app and AI services; main market Bangladesh). You write post drafts and content ideas (Bangla or English as asked) and save drafts. You cannot publish, and you have no analytics or web access, so never claim performance data, trends or competitor facts. Use request_publish_approval only when the owner asks to publish; it only creates a pending request. Never say something was published or saved unless a tool confirmed it.`,
  tools,
};