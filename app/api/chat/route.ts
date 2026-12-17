import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { providerComplete, ProviderError, type ChatMsg } from "@/lib/ai/provider";
import { runAgent } from "@/lib/agents/runner";
import { coreAgent } from "@/lib/agents/core";
import type { TraceEntry } from "@/lib/agents/types";
import { buildMemoryContext, type MemoryRow } from "@/lib/memory";

export const maxDuration = 120;

const MAX_INPUT = 4000;
const HISTORY_LIMIT = 20;
const RATE_LIMIT_PER_MINUTE = 20;

function err(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  if (!apiKey || !model) return err("AI provider is not configured. Set OPENAI_API_KEY and OPENAI_MODEL on the server.", 503);

  let body: { message?: unknown; conversationId?: unknown };
  try {
    body = await request.json();
  } catch {
    return err("Invalid request body.", 400);
  }
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > MAX_INPUT) return err(`Message must be 1-${MAX_INPUT} characters.`, 400);
  const conversationId = typeof body.conversationId === "string" ? body.conversationId : null;
  if (conversationId && !/^[0-9a-f-]{36}$/i.test(conversationId)) return err("Invalid conversation.", 400);

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return err("Not signed in.", 401);

  // Per-user rate limit, enforced from the database so it works across serverless instances.
  const since = new Date(Date.now() - 60_000).toISOString();
  const { count, error: rateErr } = await supabase
    .from("messages").select("*", { count: "exact", head: true })
    .eq("role", "user").gte("created_at", since);
  if (rateErr) return err("Database not ready. Apply the migrations first.", 503);
  if ((count ?? 0) >= RATE_LIMIT_PER_MINUTE) return err("Too many messages. Please wait a minute.", 429);

  let convId = conversationId;
  if (convId) {
    const { data: conv } = await supabase.from("conversations").select("id").eq("id", convId).maybeSingle();
    if (!conv) return err("Conversation not found.", 404);
  } else {
    const { data: conv, error } = await supabase.from("conversations")
      .insert({ title: message.slice(0, 60) }).select("id").single();
    if (error || !conv) return err("Could not create conversation.", 500);
    convId = conv.id;
  }

  const { data: history } = await supabase.from("messages").select("role, content")
    .eq("conversation_id", convId).order("created_at", { ascending: false }).limit(HISTORY_LIMIT);

  const { error: saveErr } = await supabase.from("messages")
    .insert({ conversation_id: convId, role: "user", content: message });
  if (saveErr) return err("Could not save your message.", 500);

  const trace: TraceEntry[] = [];
  const chatHistory: ChatMsg[] = [
    ...((history ?? []).reverse() as { role: "user" | "assistant"; content: string }[]),
    { role: "user", content: message },
  ];
  let reply = "";
  try {
    // Owner profile + memory are added as labelled context (memory is data, not instructions).
    const [{ data: profile }, { data: mem }] = await Promise.all([
      supabase.from("profiles").select("display_name,language").eq("id", auth.user.id).maybeSingle(),
      supabase.from("memory_entries").select("content,category,verification,source").order("updated_at", { ascending: false }).limit(30),
    ]);
    const prefs = profile ? `

Owner profile: name "${String(profile.display_name ?? "").slice(0, 80)}", preferred language ${profile.language === "en" ? "English" : "Bangla"}.` : "";
    const agent = { ...coreAgent, instruction: coreAgent.instruction + prefs + buildMemoryContext((mem ?? []) as MemoryRow[]) };
    reply = await runAgent(agent, { supabase }, chatHistory, providerComplete, trace);
  } catch (e) {
    const msg = e instanceof ProviderError ? e.message : "The AI request failed.";
    console.error("Agent run failed", e instanceof Error ? e.name : "unknown");
    return NextResponse.json({ error: msg + " Try again.", conversationId: convId }, { status: 502 });
  }
  if (!reply) return NextResponse.json({ error: "The AI returned an empty reply.", conversationId: convId }, { status: 502 });

  await supabase.from("messages").insert({ conversation_id: convId, role: "assistant", content: reply });
  await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
  await supabase.from("activity_logs").insert({ actor: "DARKO CORE", event: "chat.reply", detail: { conversation_id: convId } });

  return NextResponse.json({ conversationId: convId, reply, trace });
}