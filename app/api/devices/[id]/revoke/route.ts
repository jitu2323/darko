import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid device." }, { status: 400 });
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const { data, error } = await supabase.from("devices").update({ revoked_at: new Date().toISOString() }).eq("id", id).is("revoked_at", null).select("id");
  if (error) return NextResponse.json({ error: "Could not revoke." }, { status: 500 });
  if (!data?.length) return NextResponse.json({ error: "Device not found or already revoked." }, { status: 404 });
  await supabase.from("activity_logs").insert({ actor: "owner", event: "device.revoked", detail: { device_id: id } });
  return NextResponse.json({ ok: true });
}