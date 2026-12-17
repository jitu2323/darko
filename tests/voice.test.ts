import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanForSpeech, pickVoice, splitForSpeech } from "../lib/voice";

test("markdown and urls are not read aloud", () => {
  const out = cleanForSpeech("**Hello** see https://x.com/a?b=1\n- item `code`");
  assert.doesNotMatch(out, /[*`]|https?:/);
  assert.match(out, /Hello/);
  assert.match(out, /link/);
});

test("code blocks are skipped", () => {
  assert.match(cleanForSpeech("before ```const a = 1;``` after"), /code omitted/);
});

test("splits at the Bangla danda and respects the max length", () => {
  const chunks = splitForSpeech("আজকের কাজ শেষ। কাল আবার শুরু করব। ঠিক আছে?", 25);
  assert.ok(chunks.length >= 2);
  assert.ok(chunks.every((c) => c.length <= 25));
  assert.equal(chunks.join(" ").replace(/\s+/g, ""), "আজকের কাজ শেষ। কাল আবার শুরু করব। ঠিক আছে?".replace(/\s+/g, ""));
});

test("very long sentences are hard-split", () => {
  const chunks = splitForSpeech("a".repeat(500), 180);
  assert.deepEqual(chunks.map((c) => c.length), [180, 180, 140]);
});

test("pickVoice prefers exact language, falls back to base language, else null", () => {
  const voices = [{ lang: "en-GB" }, { lang: "bn_IN" }, { lang: "en-US" }];
  assert.equal(pickVoice(voices, "en-US")?.lang, "en-US");
  assert.equal(pickVoice(voices, "bn-BD")?.lang, "bn_IN");
  assert.equal(pickVoice([{ lang: "en-US" }], "bn-BD"), null);
});