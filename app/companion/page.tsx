import Link from "next/link";
import { redirect } from "next/navigation";
import { Monitor } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import CompanionConsole from "./companion-console";

export const dynamic = "force-dynamic";

export default async function CompanionPage() {
  if (!isSupabaseConfigured()) redirect("/setup");
  const supabase = await createClient();
  const { data: auth, error } = await supabase.auth.getClaims();
  if (error || !auth?.claims?.sub) redirect("/login");

  return (
    <main className="mx-auto min-h-screen max-w-4xl p-4 sm:p-8">
      <Link href="/" className="text-xs text-slate-400 hover:text-white">← Command center</Link>
      <div className="mt-6 flex items-center gap-3"><div className="rounded-xl bg-cyan-300/10 p-3 text-cyan-200"><Monitor size={21} /></div><div><h1 className="text-2xl font-semibold">Windows Companion</h1><p className="mt-1 text-sm text-slate-400">Pair this browser with the local companion running on your Windows PC.</p></div></div>
      <CompanionConsole />
    </main>
  );
}
