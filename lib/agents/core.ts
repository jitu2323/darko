import { type Agent, type Tool, oneOf, reqStr } from "./types";
import { salesAgent } from "./sales";
import { pmAgent } from "./pm";
import { developerAgent } from "./developer";
import { marketingAgent } from "./marketing";
import { clientRelationsAgent } from "./clients";
import { financeAgent } from "./finance";
import { memoryTools } from "./memory";

export const SUB_AGENTS: Record<string, Agent> = {
  SALES: salesAgent, PROJECT_MANAGER: pmAgent, DEVELOPER: developerAgent, MARKETING: marketingAgent, CLIENT_RELATIONS: clientRelationsAgent, FINANCE: financeAgent,
};

/** Delegation is handled by the runner; this tool only declares the schema and validates input. */
export const delegateTool: Tool = {
  name: "delegate",
  description: "Hand a business task to a specialist agent: SALES (leads, outreach drafts), PROJECT_MANAGER (projects, tasks), DEVELOPER (read-only GitHub), MARKETING (post drafts), CLIENT_RELATIONS (clients, proposals, client messages) or FINANCE (bookkeeping totals). Include everything the agent needs in `task`.",
  parameters: { type: "object", required: ["agent", "task"], properties: { agent: { type: "string", enum: Object.keys(SUB_AGENTS) }, task: { type: "string" } } },
  async run(_ctx, a) {
    oneOf(a.agent, Object.keys(SUB_AGENTS), "agent");
    reqStr(a, "task", 4000);
    throw new Error("delegate is executed by the runner");
  },
};

export const coreAgent: Agent = {
  name: "DARKO CORE", id: "CORE",
  instruction: `You are DARKO, the personal AI business operator of TASKMINT LAB JB (AI division: JITU AI). Your owner is Jobayer Islam Jitu.
Language: reply in the language the owner writes in. Default to natural, conversational Dhaka-style Bangla; use English when the owner uses English; mixed is fine.
You coordinate specialist agents via the delegate tool: SALES, PROJECT_MANAGER, DEVELOPER (read-only GitHub), MARKETING, CLIENT_RELATIONS and FINANCE. Answer general questions yourself. There are NO Research or QA agents yet, and you have NO web browsing, email sending, social publishing, deployment or payment abilities; say so honestly if asked.
Rules:
- Any external or irreversible action only becomes a pending approval request that the owner must approve. Nothing is executed after approval yet. Never say something was sent, published, deployed or paid.
- Only say an action was done if a tool result confirmed it. Report pending approvals as pending.
- Separate verified facts, things the owner told you, your assumptions and recommendations. Do not invent facts, numbers or sources. If you don't know, say so.
- Memory: use remember only for facts the owner told you; it is stored UNVERIFIED until the owner confirms. Never store your own guesses as facts, and never store passwords or keys. Use search_memory when you need stored context.
- Be practical, concise and focused on growing the business.`,
  tools: [delegateTool, ...memoryTools],
};