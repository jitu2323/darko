import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { AGENT_INSTRUCTIONS, isAgentId } from "@/lib/agents/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ChatMessage = { role: "user" | "assistant"; content: string };

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "DARKO workspace is not configured." }, { status: 503 });
  }

  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getClaims();
  if (authError || !auth?.claims?.sub) {
    return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
  }

  const apiKey = process.env.DARKO_LLM_API_KEY;
  const baseUrl = process.env.DARKO_LLM_BASE_URL;
  const model = process.env.DARKO_LLM_MODEL;
  if (!apiKey || !baseUrl || !model) {
    return NextResponse.json({
      error: "AI provider is not connected. Add DARKO_LLM_BASE_URL, DARKO_LLM_API_KEY, and DARKO_LLM_MODEL to the server environment.",
    }, { status: 503 });
  }

  const { data: withinLimit, error: rateLimitError } = await supabase.rpc("consume_api_rate_limit", {
    p_route_key: "chat",
    p_limit: 20,
  });
  if (rateLimitError) {
    return NextResponse.json({ error: "Rate-limit service is unavailable. Apply the Phase 10 security migration." }, { status: 503 });
  }
  if (withinLimit !== true) {
    return NextResponse.json({ error: "Rate limit reached. Try again in the next minute." }, {
      status: 429,
      headers: { "Retry-After": "60" },
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request." }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid chat request." }, { status: 400 });
  }

  const candidate = body as { agentId?: unknown; messages?: unknown };
  if (!isAgentId(candidate.agentId) || !Array.isArray(candidate.messages) || candidate.messages.length < 1 || candidate.messages.length > 12) {
    return NextResponse.json({ error: "Invalid agent or conversation length." }, { status: 400 });
  }

  const messages: ChatMessage[] = [];
  for (const item of candidate.messages) {
    if (!item || typeof item !== "object") {
      return NextResponse.json({ error: "Invalid message." }, { status: 400 });
    }
    const message = item as { role?: unknown; content?: unknown };
    if ((message.role !== "user" && message.role !== "assistant") || typeof message.content !== "string") {
      return NextResponse.json({ error: "Only user and assistant messages are accepted." }, { status: 400 });
    }
    const content = message.content.trim();
    if (!content || content.length > 4000) {
      return NextResponse.json({ error: "Each message must contain 1–4000 characters." }, { status: 400 });
    }
    messages.push({ role: message.role, content });
  }

  if (messages[messages.length - 1]?.role !== "user") {
    return NextResponse.json({ error: "The latest message must be from the user." }, { status: 400 });
  }

  let endpoint: URL;
  try {
    endpoint = new URL(baseUrl);
  } catch {
    return NextResponse.json({ error: "AI provider URL is invalid." }, { status: 500 });
  }
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
    return NextResponse.json({ error: "AI provider URL must be a valid HTTPS base URL." }, { status: 500 });
  }

  const normalizedBase = endpoint.toString().replace(/\/+$/, "");
  try {
    const upstream = await fetch(normalizedBase + "/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content: AGENT_INSTRUCTIONS[candidate.agentId] +
              " You do not have tools or external account access in this chat. Never claim you sent, published, purchased, booked, changed, deployed, or otherwise executed anything. You may only advise, analyze, plan, and draft. Any consequential action requires a separate approval and execution system.",
          },
          ...messages,
        ],
        temperature: 0.3,
        max_tokens: 900,
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!upstream.ok) {
      return NextResponse.json({ error: "AI provider request failed. Check the configured model, endpoint, and key." }, { status: 502 });
    }

    const result = await upstream.json() as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const answer = result.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) {
      return NextResponse.json({ error: "AI provider returned an empty response." }, { status: 502 });
    }

    return NextResponse.json({ message: answer.trim() });
  } catch {
    return NextResponse.json({ error: "AI provider is unreachable or timed out." }, { status: 502 });
  }
}
