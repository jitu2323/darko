import type { CompleteFn, ChatMsg, ToolSpec } from "../ai/provider";
import { SUB_AGENTS } from "./core";
import type { Agent, ToolCtx, TraceEntry } from "./types";
import type { SupabaseClient } from "@supabase/supabase-js";

const MAX_STEPS = 5;

function specs(agent: Agent): ToolSpec[] {
  return agent.tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } }));
}

async function logTool(supabase: SupabaseClient, agent: string, tool: string, ok: boolean) {
  await supabase.from("activity_logs").insert({ actor: agent, event: "tool.call", detail: { tool, ok } });
}

/**
 * Runs one agent's tool-calling loop. An agent can only call tools in its own list;
 * anything else is rejected. Tool failures are returned to the model as errors, never hidden.
 */
export async function runAgent(
  agent: Agent,
  ctx: { supabase: SupabaseClient },
  history: ChatMsg[],
  complete: CompleteFn,
  trace: TraceEntry[],
): Promise<string> {
  const messages: ChatMsg[] = [{ role: "system", content: agent.instruction }, ...history];
  const toolCtx: ToolCtx = { supabase: ctx.supabase, agent: agent.name };

  for (let step = 0; step < MAX_STEPS; step++) {
    const out = await complete(messages, specs(agent));
    if (!out.tool_calls?.length) return (out.content ?? "").trim();

    messages.push({ role: "assistant", content: out.content, tool_calls: out.tool_calls });
    for (const call of out.tool_calls) {
      const name = call.function.name;
      let result: unknown;
      let ok = true;
      try {
        const tool = agent.tools.find((t) => t.name === name);
        if (!tool) throw new Error(`Tool "${name}" is not available to ${agent.name}`);
        let args: Record<string, unknown>;
        try {
          const parsed = JSON.parse(call.function.arguments || "{}");
          if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error();
          args = parsed;
        } catch {
          throw new Error("Tool arguments were not valid JSON");
        }
        if (agent.id === "CORE" && name === "delegate") {
          const sub = SUB_AGENTS[String(args.agent)];
          if (!sub) throw new Error("Unknown agent");
          if (typeof args.task !== "string" || !args.task.trim() || args.task.length > 4000) throw new Error("task must be a non-empty string");
          result = { agent: sub.name, report: await runAgent(sub, ctx, [{ role: "user", content: args.task }], complete, trace) };
        } else {
          result = await tool.run(toolCtx, args);
        }
      } catch (e) {
        ok = false;
        result = { error: e instanceof Error ? e.message : "Tool failed" };
      }
      trace.push({ agent: agent.name, tool: name, ok });
      await logTool(ctx.supabase, agent.name, name, ok);
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result).slice(0, 8000) });
    }
  }
  return "I couldn't finish this within the step limit. Please try a smaller request.";
}