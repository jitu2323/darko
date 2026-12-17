import { NextResponse } from "next/server";

// Public liveness check. Reveals nothing about configuration.
export function GET() {
  return NextResponse.json({ ok: true });
}