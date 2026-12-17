import { MEMORY_CATEGORIES } from "../memory";
import { type Tool, oneOf, reqStr } from "./types";

export const memoryTools: Tool[] = [
  {
    name: "remember",
    description: "Save something the OWNER told you that is worth keeping. It is stored as UNVERIFIED until the owner confirms it. Never save your own guesses as facts, and never save passwords, keys or other secrets.",
    parameters: {
      type: "object", required: ["content", "category"],
      properties: { content: { type: "string" }, category: { type: "string", enum: [...MEMORY_CATEGORIES] } },
    },
    async run({ supabase }, a) {
      const { data, error } = await supabase.from("memory_entries")
        .insert({ content: reqStr(a, "content", 500), category: oneOf(a.category, MEMORY_CATEGORIES, "category"), source: "darko", verification: "unverified" })
        .select("id").single();
      if (error) throw new Error("Could not save to memory");
      return { memory_id: data.id, saved: true, note: "Saved as UNVERIFIED. The owner can verify it on the Memory page." };
    },
  },
  {
    name: "search_memory",
    description: "Search the owner's saved memory by keyword. Results show whether each entry is verified.",
    parameters: { type: "object", required: ["query"], properties: { query: { type: "string" } } },
    async run({ supabase }, a) {
      const q = reqStr(a, "query", 100).replace(/[\\%_]/g, (c) => `\\${c}`);
      const { data, error } = await supabase.from("memory_entries").select("content,category,verification")
        .ilike("content", `%${q}%`).order("updated_at", { ascending: false }).limit(10);
      if (error) throw new Error("Could not search memory");
      return data;
    },
  },
];