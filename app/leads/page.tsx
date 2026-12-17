import { requireUser } from "@/lib/auth";
import { ResourceManager, type ResourceConfig } from "@/app/_components/resource-manager";

const config: ResourceConfig = {
  table: "leads", title: "Leads", singular: "lead", description: "Prospect CRM. DARKO will not contact anyone without your approval.", orderBy: "created_at", hasUpdatedAt: true, statusField: "status",
  fields: [
    { name: "business_name", label: "Business name", type: "text", required: true },
    { name: "website", label: "Website", type: "text" },
    { name: "location", label: "Location", type: "text" },
    { name: "contact", label: "Contact", type: "text" },
    { name: "source", label: "Lead source", type: "text" },
    { name: "category", label: "Category", type: "text" },
    { name: "estimated_value", label: "Estimated value (BDT)", type: "number" },
    { name: "status", label: "Status", type: "select", options: ["new", "contacted", "qualified", "won", "lost"] },
    { name: "follow_up_date", label: "Follow-up date", type: "date" },
    { name: "opportunity", label: "Opportunity assessment", type: "textarea" },
    { name: "notes", label: "Notes", type: "textarea" },
  ],
  columns: [{ key: "business_name", label: "Business" }, { key: "location", label: "Location" }, { key: "estimated_value", label: "Value", format: "money" }, { key: "status", label: "Status" }, { key: "follow_up_date", label: "Follow-up", format: "date" }],
};

export default async function Page() {
  await requireUser();
  return <ResourceManager config={config} />;
}