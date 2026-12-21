import { test } from "node:test";
import assert from "node:assert/strict";
import { safeInternalRedirect } from "../lib/auth/redirect";

test("allows safe same-origin paths and preserves query/hash", () => {
  assert.equal(safeInternalRedirect("/projects?tab=active#list"), "/projects?tab=active#list");
});

test("falls back for external, protocol-relative, and backslash redirects", () => {
  for (const value of [
    "https://evil.example",
    "//evil.example/path",
    "/\\evil.example/path",
    "\\\\evil.example/path",
    "javascript:alert(1)",
  ]) {
    assert.equal(safeInternalRedirect(value), "/", value ?? "invalid");
  }
});

test("uses the provided fallback for missing or relative values", () => {
  assert.equal(safeInternalRedirect(null), "/");
  assert.equal(safeInternalRedirect("projects"), "/");
  assert.equal(safeInternalRedirect(null, "/dashboard"), "/dashboard");
});
