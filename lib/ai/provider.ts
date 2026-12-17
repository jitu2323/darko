export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
export type ChatMsg =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };
export type ToolSpec = { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } };
export type Completion = { content: string | null; tool_calls?: ToolCall[] };
export type CompleteFn = (messages: ChatMsg[], tools: ToolSpec[]) => Promise<Completion>;

export class ProviderError extends Error {}

/** Server-only OpenAI-compatible chat completion. Throws ProviderError on any failure. */
export const providerComplete: CompleteFn = async (messages, tools) => {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  if (!apiKey || !model) throw new ProviderError("AI provider is not configured.");
  const base = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
  let res: Response;
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages, ...(tools.length ? { tools } : {}) }),
      signal: AbortSignal.timeout(40_000),
    });
  } catch {
    throw new ProviderError("The AI request failed or timed out.");
  }
  if (!res.ok) {
    console.error("AI provider error", res.status);
    throw new ProviderError("The AI provider returned an error.");
  }
  const data = await res.json();
  const msg = data?.choices?.[0]?.message;
  if (!msg) throw new ProviderError("The AI returned an empty reply.");
  return { content: typeof msg.content === "string" ? msg.content : null, tool_calls: msg.tool_calls };
};