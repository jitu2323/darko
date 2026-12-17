import { requireUser } from "@/lib/auth";
import { ResourceManager, type ResourceConfig } from "@/app/_components/resource-manager";

const config: ResourceConfig = {
  table: "clients", title: "Clients", singular: "client", description: "Your active and past clients.", orderBy: "created_at", hasUpdatedAt: true, statusField: "status",
  fields: [
    { name: "name", label: "Name", type: "text", required: true },
    { name: "contact", label: "Contact", type: "text" },
    { name: "status", label: "Status", type: "select", options: ["active", "inactive"] },
  ],
  columns: [{ key: "name", label: "Name" }, { key: "contact", label: "Contact" }, { key: "status", label: "Status" }],
};

export default async function Page() {
  await requireUser();
  return <ResourceManager config={config} />;
}