import { test } from "node:test";
import assert from "node:assert/strict";
import { validateDeviceTask } from "../lib/devices/policy";
import { generatePairingCode, generateToken, normalizeCode, sha256 } from "../lib/devices/auth";

test("only allowlisted operations are accepted", () => {
  assert.throws(() => validateDeviceTask("run_command", { cmd: "dir" }));
  assert.throws(() => validateDeviceTask("delete_file", { path: "C:\\x" }));
  assert.equal(validateDeviceTask("ping", {}).requiresApproval, false);
});

test("write_file requires approval; reads do not", () => {
  assert.equal(validateDeviceTask("write_file", { path: "C:\\p\\a.txt", content: "x" }).requiresApproval, true);
  assert.equal(validateDeviceTask("read_file", { path: "C:\\p\\a.txt" }).requiresApproval, false);
});

test("extra, missing and non-text parameters are rejected", () => {
  assert.throws(() => validateDeviceTask("read_file", { path: "C:\\a", shell: "1" }));
  assert.throws(() => validateDeviceTask("read_file", {}));
  assert.throws(() => validateDeviceTask("read_file", { path: 5 }));
  assert.throws(() => validateDeviceTask("write_file", { path: "C:\\a", content: "x".repeat(60_001) }));
  assert.throws(() => validateDeviceTask("read_file", { path: "C:\\a\0b" }));
});

test("pairing codes are 12 chars, unambiguous, unique, and hash-compared normalised", () => {
  const a = generatePairingCode(), b = generatePairingCode();
  assert.match(a, /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
  assert.notEqual(a, b);
  assert.equal(sha256(normalizeCode(a.toLowerCase())), sha256(normalizeCode(a)));
});

test("device tokens are long and only their hash is meant to be stored", () => {
  const t = generateToken();
  assert.ok(t.length >= 43);
  assert.notEqual(sha256(t), t);
  assert.equal(sha256(t).length, 64);
});