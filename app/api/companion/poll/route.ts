import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { authenticateDevice } from "@/lib/devices/auth";

// The companion polls for approved/queued tasks. Also serves as the heartbeat.
export async function GET(request: Request) {
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Server is not configured for devices." }, { status: 503 });
  const device = await authenticateDevice(admin, request);
  if (!device) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const now = new Date();
  await admin.from("devices").update({ last_seen_at: now.toISOString() }).eq("id", device.id);
  // Tasks stuck "running" for 10+ minutes (companion crashed) are failed, never silently retried.
  await admin.from("device_tasks").update({ status: "failed", error: "Timed out on the device", updated_at: now.toISOString() })
    .eq("device_id", device.id).eq("status", "running").lt("claimed_at", new Date(now.getTime() - 10 * 60_000).toISOString());

  const { data: queued } = await admin.from("device_tasks").select("id").eq("device_id", device.id).eq("status", "queued").order("created_at").limit(5);
  const ids = (queued ?? []).map((t) => t.id);
  if (!ids.length) return NextResponse.json({ tasks: [] });
  const { data: claimed } = await admin.from("device_tasks")
    .update({ status: "running", claimed_at: now.toISOString(), updated_at: now.toISOString() })
    .in("id", ids).eq("status", "queued").select("id,op,params");
  return NextResponse.json({ tasks: claimed ?? [] });
}