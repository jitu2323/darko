import { requireUser } from "@/lib/auth";
import { ResourceManager, type ResourceConfig } from "@/app/_components/resource-manager";

const config: ResourceConfig = {
  table: "content_drafts", title: "Marketing drafts", singular: "draft", orderBy: "created_at",
  description: "Social post drafts. Nothing is published from DARKO: Facebook and Instagram publishing is not connected, and any future publishing will need your approval first.",
  fields: [
    { name: "platform", label: "Platform", type: "select", options: ["facebook", "instagram", "other"] },
    { name: "title", label: "Title", type: "text", required: true },
    { name: "body", label: "Post text", type: "textarea", required: true },
  ],
  columns: [{ key: "title", label: "Title" }, { key: "platform", label: "Platform" }, { key: "status", label: "Status" }, { key: "created_at", label: "Created", format: "date" }],
};

export default async function Page() {
  await requireUser();
  return <ResourceManager config={config} />;
}