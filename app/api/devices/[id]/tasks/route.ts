import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requestApproval } from "@/lib/approvals";
import { validateDeviceTask } from "@/lib/devices/policy";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid device." }, { status: 400 });
  let body: { op?: unknown; params?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }

  let task;
  try { task = validateDeviceTask(body.op, body.params); }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Invalid task." }, { status: 400 }); }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  const { data: device } = await supabase.from("devices").select("id,name,revoked_at,pairing_expires_at").eq("id", id).maybeSingle();
  if (!device) return NextResponse.json({ error: "Device not found." }, { status: 404 });
  if (device.revoked_at) return NextResponse.json({ error: "This device has been revoked." }, { status: 409 });

  let approvalId: string | null = null;
  if (task.requiresApproval) {
    try {
      approvalId = await requestApproval(supabase, {
        requestedBy: "DEVICES (owner request)",
        action: `Write a file on ${device.name}`,
        reason: "A local file change was requested from the Devices page.",
        targetResource: `${device.name}: ${task.params.path}`,
        payload: { op: task.op, params: task.params },
        risks: "Overwrites the file if it exists (the device keeps a .darko.bak backup). Check the path and content.",
      });
    } catch { return NextResponse.json({ error: "Could not create the approval request." }, { status: 500 }); }
  }
  const { data, error } = await supabase.from("device_tasks").insert({ device_id: id, op: task.op, params: task.params, approval_id: approvalId }).select("id").single();
  if (error) return NextResponse.json({ error: "Could not queue the task." }, { status: 500 });
  await supabase.from("activity_logs").insert({ actor: "owner", event: "device.task_queued", detail: { device_id: id, op: task.op, awaiting_approval: task.requiresApproval } });
  return NextResponse.json({ ok: true, taskId: data.id, awaitingApproval: task.requiresApproval });
}