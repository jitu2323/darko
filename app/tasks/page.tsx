import { requireUser } from "@/lib/auth";
import { ResourceManager, type ResourceConfig } from "@/app/_components/resource-manager";

const config: ResourceConfig = {
  table: "tasks", title: "Tasks", singular: "task", description: "Your task list. Background runners come in a later phase.", orderBy: "created_at", hasUpdatedAt: true, statusField: "status",
  fields: [
    { name: "title", label: "Title", type: "text", required: true },
    { name: "status", label: "Status", type: "select", options: ["queued", "running", "completed", "failed", "scheduled"] },
  ],
  columns: [{ key: "title", label: "Title" }, { key: "status", label: "Status" }, { key: "created_at", label: "Created", format: "date" }],
};

export default async function Page() {
  await requireUser();
  return <ResourceManager config={config} />;
}