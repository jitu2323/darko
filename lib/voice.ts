export type VoiceLang = "bn-BD" | "en-US";

/** Remove markdown and URLs so the speech engine does not read symbols aloud. */
export function cleanForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " code omitted. ")
    .replace(/https?:\/\/\S+/g, " link ")
    .replace(/[*_`#>~|]+/g, " ")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Split into short chunks at sentence ends (including the Bangla danda) because engines cut off long utterances. */
export function splitForSpeech(text: string, max = 180): string[] {
  const sentences = text.split(/(?<=[.!?।])\s+/).filter(Boolean);
  const chunks: string[] = [];
  let cur = "";
  const push = () => { if (cur) { chunks.push(cur); cur = ""; } };
  for (const s of sentences) {
    if (s.length > max) {
      push();
      for (let i = 0; i < s.length; i += max) chunks.push(s.slice(i, i + max));
    } else if ((cur + " " + s).trim().length > max) { push(); cur = s; }
    else cur = (cur + " " + s).trim();
  }
  push();
  return chunks;
}

/** Choose an installed voice for the language, or null if the device has none (caller should warn the user). */
export function pickVoice<T extends { lang: string }>(voices: T[], lang: VoiceLang): T | null {
  const base = lang.split("-")[0].toLowerCase();
  return voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase())
    ?? voices.find((v) => v.lang.toLowerCase().replace("_", "-").startsWith(base))
    ?? null;
}