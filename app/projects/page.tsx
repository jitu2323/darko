import { requireUser } from "@/lib/auth";
import { ResourceManager, type ResourceConfig } from "@/app/_components/resource-manager";

const config: ResourceConfig = {
  table: "projects", title: "Projects", singular: "project", description: "Track client and internal projects.", orderBy: "created_at", hasUpdatedAt: true, statusField: "status",
  fields: [
    { name: "name", label: "Name", type: "text", required: true },
    { name: "status", label: "Status", type: "select", options: ["active", "completed", "paused"] },
    { name: "due_date", label: "Due date", type: "date" },
    { name: "notes", label: "Notes", type: "textarea" },
  ],
  columns: [{ key: "name", label: "Name" }, { key: "status", label: "Status" }, { key: "due_date", label: "Due", format: "date" }, { key: "notes", label: "Notes" }],
};

export default async function Page() {
  await requireUser();
  return <ResourceManager config={config} />;
}