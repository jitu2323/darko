import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid approval." }, { status: 400 });

  let decision: unknown;
  try {
    ({ decision } = await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (decision !== "approved" && decision !== "rejected") {
    return NextResponse.json({ error: "Decision must be approved or rejected." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  // RLS + triggers: only the owner, only while pending, content frozen, decision logged by the database.
  const { data, error } = await supabase
    .from("approvals").update({ status: decision }).eq("id", id).eq("status", "pending").select("id");
  if (error) return NextResponse.json({ error: "Could not record decision." }, { status: 500 });
  if (!data || data.length === 0) {
    return NextResponse.json({ error: "Approval not found or already decided." }, { status: 409 });
  }
  return NextResponse.json({ ok: true, status: decision });
}