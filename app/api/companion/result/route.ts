import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { authenticateDevice } from "@/lib/devices/auth";

const MAX_RESULT = 100_000;

export async function POST(request: Request) {
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Server is not configured for devices." }, { status: 503 });
  const device = await authenticateDevice(admin, request);
  if (!device) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: { task_id?: unknown; ok?: unknown; result?: unknown; error?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  if (typeof body.task_id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.task_id) || typeof body.ok !== "boolean") {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const result = body.ok ? (body.result ?? null) : null;
  if (JSON.stringify(result ?? null).length > MAX_RESULT) return NextResponse.json({ error: "Result too large." }, { status: 413 });
  const error = body.ok ? null : String(body.error ?? "Failed").slice(0, 500);

  const { data } = await admin.from("device_tasks")
    .update({ status: body.ok ? "succeeded" : "failed", result, error, updated_at: new Date().toISOString() })
    .eq("id", body.task_id).eq("device_id", device.id).eq("status", "running").select("id,op,owner_id");
  if (!data?.length) return NextResponse.json({ error: "Task not found or not running." }, { status: 404 });
  await admin.from("activity_logs").insert({ owner_id: device.owner_id, actor: `device:${device.name}`, event: "device.task_result", detail: { task_id: body.task_id, op: data[0].op, ok: body.ok } });
  return NextResponse.json({ ok: true });
}