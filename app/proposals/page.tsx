import { requireUser } from "@/lib/auth";
import { ResourceManager, type ResourceConfig } from "@/app/_components/resource-manager";

const config: ResourceConfig = {
  table: "proposals", title: "Proposals", singular: "proposal", description: "Draft and track quotations. Sending to a client will require approval.", orderBy: "created_at", hasUpdatedAt: true, statusField: "status",
  fields: [
    { name: "title", label: "Title", type: "text", required: true },
    { name: "amount", label: "Amount (BDT)", type: "number" },
    { name: "status", label: "Status", type: "select", options: ["draft", "sent", "accepted", "rejected"] },
    { name: "body", label: "Proposal text", type: "textarea" },
  ],
  columns: [{ key: "title", label: "Title" }, { key: "amount", label: "Amount", format: "money" }, { key: "status", label: "Status" }, { key: "created_at", label: "Created", format: "date" }],
};

export default async function Page() {
  await requireUser();
  return <ResourceManager config={config} />;
}