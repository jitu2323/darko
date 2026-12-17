import { createHash, randomBytes, randomInt } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I/L

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const generateToken = () => randomBytes(32).toString("base64url");

/** 12 random characters (~60 bits), shown as XXXX-XXXX-XXXX. Single use, expires in 10 minutes. */
export function generatePairingCode(): string {
  const raw = Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`;
}
export const normalizeCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "");

export type Device = { id: string; owner_id: string; name: string };

/** Authenticates a companion request by its bearer token. Revoked devices never authenticate. */
export async function authenticateDevice(admin: SupabaseClient, request: Request): Promise<Device | null> {
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (token.length < 32 || token.length > 100) return null;
  const { data } = await admin.from("devices").select("id,owner_id,name").eq("token_hash", sha256(token)).is("revoked_at", null).maybeSingle();
  return (data as Device | null) ?? null;
}