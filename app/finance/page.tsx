import { requireUser } from "@/lib/auth";
import { ResourceManager, type ResourceConfig } from "@/app/_components/resource-manager";

const config: ResourceConfig = {
  table: "transactions", title: "Finance", singular: "transaction", description: "Record income and expenses. DARKO never moves money; this is record-keeping only.", orderBy: "occurred_on",
  fields: [
    { name: "kind", label: "Type", type: "select", options: ["income", "expense"] },
    { name: "amount", label: "Amount (BDT)", type: "number", required: true },
    { name: "category", label: "Category", type: "text" },
    { name: "description", label: "Description", type: "text" },
    { name: "status", label: "Payment status", type: "select", options: ["paid", "pending"] },
    { name: "occurred_on", label: "Date (blank = today)", type: "date" },
  ],
  columns: [{ key: "occurred_on", label: "Date", format: "date" }, { key: "kind", label: "Type" }, { key: "amount", label: "Amount", format: "money" }, { key: "category", label: "Category" }, { key: "status", label: "Status" }],
  statusField: "status",
};

export default async function Page() {
  await requireUser();
  return <ResourceManager config={config} />;
}