import Link from "next/link";
import { redirect } from "next/navigation";
import { Mic } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import VoiceConsole from "./voice-console";

export const dynamic = "force-dynamic";

export default async function VoicePage() {
  if (!isSupabaseConfigured()) redirect("/setup");
  const supabase = await createClient();
  const { data: auth, error } = await supabase.auth.getClaims();
  if (error || !auth?.claims?.sub) redirect("/login");

  return (
    <main className="mx-auto min-h-screen max-w-4xl p-4 sm:p-8">
      <div className="mb-6 flex items-center justify-between"><Link href="/" className="text-xs text-slate-400 hover:text-white">← Command center</Link><span className="rounded-full border border-[var(--line)] px-3 py-1 text-[11px] text-amber-200">Browser voice · Draft-only</span></div>
      <div className="mb-5 flex items-center gap-3"><div className="rounded-xl bg-cyan-300/10 p-3 text-cyan-200"><Mic size={21} /></div><div><h1 className="text-2xl font-semibold">DARKO Voice</h1><p className="mt-1 text-sm text-slate-400">Speak, review the transcript, then send it to DARKO CORE.</p></div></div>
      <VoiceConsole />
    </main>
  );
}
