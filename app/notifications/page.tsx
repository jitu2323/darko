import Link from "next/link";
import { redirect } from "next/navigation";
import { Bell, CheckCheck, ArrowLeft } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { markNotificationRead } from "./actions";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  if (!isSupabaseConfigured()) redirect("/setup");
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getClaims();
  const ownerId = auth?.claims?.sub;
  if (authError || !ownerId) redirect("/login");

  const { data: notifications, error } = await supabase
    .from("notifications")
    .select("id, notification_type, title, body, href, is_read, created_at")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false })
    .limit(100);

  const unread = notifications?.filter((item) => !item.is_read).length ?? 0;

  return (
    <main className="mx-auto max-w-4xl p-4 sm:p-8">
      <Link href="/" className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200"><ArrowLeft size={14} /> Command center</Link>
      <header className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3"><div className="rounded-xl bg-cyan-300/10 p-3 text-cyan-200"><Bell size={21} /></div><div><h1 className="text-2xl font-semibold">Notifications</h1><p className="mt-1 text-sm text-slate-400">Private reminders for your DARKO workspace</p></div></div>
        <span className="rounded-full border border-[var(--line)] px-3 py-2 text-xs text-slate-300">{unread} unread</span>
      </header>
      {error ? <p role="alert" className="mt-6 rounded-xl border border-amber-300/20 bg-amber-300/10 p-4 text-sm text-amber-100">Notifications are unavailable. Confirm the Phase 6 migration is applied to the dedicated DARKO database.</p> :
        notifications?.length ? <ul className="mt-7 space-y-3">{notifications.map((item) => <li key={item.id} className={item.is_read ? "rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4 opacity-70" : "rounded-2xl border border-cyan-200/20 bg-[var(--panel)] p-4"}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><span className={item.notification_type === "task_overdue" ? "size-2 rounded-full bg-amber-300" : "size-2 rounded-full bg-cyan-200"} /><h2 className="text-sm font-semibold text-slate-100">{item.title}</h2></div><p className="mt-2 text-sm leading-6 text-slate-300">{item.body}</p><time className="mt-2 block text-[11px] text-slate-500">{new Date(item.created_at).toLocaleString()}</time></div>
            <div className="flex items-center gap-3"><Link href={item.href} className="text-xs text-cyan-200 hover:text-cyan-100">Open →</Link>{!item.is_read && <form action={markNotificationRead}><input type="hidden" name="notificationId" value={item.id} /><button className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white" type="submit"><CheckCheck size={14} /> Mark read</button></form>}</div>
          </div>
        </li>)}</ul> :
        <div className="mt-7 rounded-2xl border border-dashed border-slate-700 p-12 text-center"><Bell className="mx-auto text-slate-500" size={26} /><p className="mt-3 text-sm text-slate-300">You are all caught up.</p><p className="mt-1 text-xs text-slate-500">Task deadline reminders will appear here after the scheduled worker runs.</p></div>}
    </main>
  );
}
