import { type Agent, type Tool, oneOf, optStr } from "./types";

export type Tx = { kind: string; amount: number | string; status: string; category: string | null; occurred_on: string };

/** Deterministic totals computed in code, never by the model. */
export function summarize(rows: Tx[]) {
  const num = (t: Tx) => Number(t.amount);
  const sum = (f: (t: Tx) => boolean) => Math.round(rows.filter(f).reduce((a, t) => a + num(t), 0) * 100) / 100;
  const incomePaid = sum((t) => t.kind === "income" && t.status === "paid");
  const expensePaid = sum((t) => t.kind === "expense" && t.status === "paid");
  const byCategory: Record<string, number> = {};
  for (const t of rows.filter((x) => x.kind === "expense" && x.status === "paid")) byCategory[t.category ?? "uncategorised"] = (byCategory[t.category ?? "uncategorised"] ?? 0) + num(t);
  return {
    currency: "BDT", transactions: rows.length, income_received: incomePaid, expenses_paid: expensePaid,
    profit: Math.round((incomePaid - expensePaid) * 100) / 100,
    outstanding_income: sum((t) => t.kind === "income" && t.status === "pending"),
    unpaid_expenses: sum((t) => t.kind === "expense" && t.status === "pending"),
    top_expense_categories: Object.entries(byCategory).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([category, amount]) => ({ category, amount: Math.round(amount * 100) / 100 })),
  };
}

const tools: Tool[] = [
  {
    name: "finance_summary",
    description: "Totals for income, expenses, profit and outstanding payments, computed from the owner's records. Optionally for one month.",
    parameters: { type: "object", properties: { month: { type: "string", description: "YYYY-MM; omit for all time" } } },
    async run({ supabase }, a) {
      const month = optStr(a, "month", 7);
      if (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error("month must be YYYY-MM");
      let q = supabase.from("transactions").select("kind,amount,status,category,occurred_on").limit(5000);
      if (month) q = q.gte("occurred_on", `${month}-01`).lt("occurred_on", new Date(Date.UTC(+month.slice(0, 4), +month.slice(5) , 1)).toISOString().slice(0, 10));
      const { data, error } = await q;
      if (error) throw new Error("Could not read transactions");
      return { period: month ?? "all time", ...summarize((data ?? []) as Tx[]) };
    },
  },
  {
    name: "list_transactions",
    description: "List recent transactions (max 30).",
    parameters: { type: "object", properties: { kind: { type: "string", enum: ["income", "expense"] } } },
    async run({ supabase }, a) {
      let q = supabase.from("transactions").select("id,kind,amount,category,description,status,occurred_on").order("occurred_on", { ascending: false }).limit(30);
      if (a.kind !== undefined) q = q.eq("kind", oneOf(a.kind, ["income", "expense"] as const, "kind"));
      const { data, error } = await q;
      if (error) throw new Error("Could not read transactions");
      return data;
    },
  },
  {
    name: "record_transaction",
    description: "Record income or an expense that the OWNER told you about. This only writes a bookkeeping record; it never moves money.",
    parameters: { type: "object", required: ["kind", "amount"], properties: { kind: { type: "string", enum: ["income", "expense"] }, amount: { type: "number" }, category: { type: "string" }, description: { type: "string" }, status: { type: "string", enum: ["paid", "pending"] } } },
    async run({ supabase }, a) {
      const amount = a.amount;
      if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) throw new Error("amount must be a positive number");
      const row = { kind: oneOf(a.kind, ["income", "expense"] as const, "kind"), amount, category: optStr(a, "category", 100), description: optStr(a, "description", 300), status: a.status === undefined ? "paid" : oneOf(a.status, ["paid", "pending"] as const, "status") };
      const { data, error } = await supabase.from("transactions").insert(row).select("id").single();
      if (error) throw new Error("Could not record the transaction");
      return { transaction_id: data.id, saved: true };
    },
  },
];
export const financeAgent: Agent = {
  name: "FINANCE AGENT", id: "FINANCE",
  instruction: `You are DARKO's FINANCE AGENT. You keep bookkeeping records and report totals. All figures come from finance_summary / list_transactions: never calculate totals yourself and never estimate. All amounts are in BDT. You can NEVER pay, transfer or move money, and you cannot give tax or legal advice. Record a transaction only when the owner told you the details; ask if the amount or type is missing. Never say something was recorded unless a tool confirmed it.`,
  tools,
};