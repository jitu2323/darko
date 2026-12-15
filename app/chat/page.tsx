import Link from "next/link";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { AGENT_OPTIONS } from "@/lib/agents/registry";
import ChatConsole from "./chat-console";

export const dynamic = "force-dynamic";

export default async function ChatPage({ searchParams }: { searchParams: Promise<{ agent?: string }> }) {
  if (!isSupabaseConfigured()) redirect("/setup");
  const supabase = await createClient();
  const { data: auth, error } = await supabase.auth.getClaims();
  if (error || !auth?.claims?.sub) redirect("/login");

  const params = await searchParams;
  const initialAgent = AGENT_OPTIONS.some((agent) => agent.id === params.agent) ? params.agent! : "core";

  return (
    <main className="mx-auto min-h-screen max-w-5xl p-4 sm:p-8">
      <div className="mb-5 flex items-center justify-between gap-3"><Link href="/" className="text-xs text-slate-400 hover:text-white">← Command center</Link><span className="rounded-full border border-[var(--line)] px-3 py-1 text-[11px] text-amber-200">Draft-only · No external tools</span></div>
      <ChatConsole agents={AGENT_OPTIONS.map(({ id, name, summary }) => ({ id, name, summary }))} initialAgent={initialAgent} />
    </main>
  );
}
