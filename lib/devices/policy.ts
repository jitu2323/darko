export const DEVICE_OPS = ["ping", "list_dir", "read_file", "git_status", "write_file"] as const;
export type DeviceOp = (typeof DEVICE_OPS)[number];

/** Allowed parameter names per operation. Anything else is rejected. */
const KEYS: Record<DeviceOp, readonly string[]> = {
  ping: [], list_dir: ["path"], read_file: ["path"], git_status: ["path"], write_file: ["path", "content"],
};
/** Operations that change something on the device and therefore need the owner's approval first. */
export const APPROVAL_OPS: readonly DeviceOp[] = ["write_file"];

const MAX_PATH = 500;
const MAX_CONTENT = 60_000;

export function validateDeviceTask(op: unknown, params: unknown): { op: DeviceOp; params: Record<string, string>; requiresApproval: boolean } {
  if (typeof op !== "string" || !(DEVICE_OPS as readonly string[]).includes(op)) throw new Error("Unknown operation.");
  const o = op as DeviceOp;
  const p = params === undefined || params === null ? {} : params;
  if (typeof p !== "object" || Array.isArray(p)) throw new Error("Parameters must be an object.");
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(p as Record<string, unknown>)) {
    if (!KEYS[o].includes(k)) throw new Error(`Unexpected parameter: ${k}`);
    if (typeof v !== "string") throw new Error(`${k} must be text.`);
    out[k] = v;
  }
  for (const k of KEYS[o]) {
    if (out[k] === undefined) throw new Error(`${k} is required.`);
    if (k === "path" && (!out[k].trim() || out[k].length > MAX_PATH || out[k].includes("\0"))) throw new Error("path is invalid.");
    if (k === "content" && (out[k].length > MAX_CONTENT || out[k].includes("\0"))) throw new Error(`content must be at most ${MAX_CONTENT} characters.`);
  }
  return { op: o, params: out, requiresApproval: APPROVAL_OPS.includes(o) };
}