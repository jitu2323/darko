import { StatusForm } from "./shell";

export default function WorkspaceStatusForm({ entity, id, status, options }: { entity: string; id: string; status: string; options: string[] }) {
  return <StatusForm entity={entity} id={id} status={status} options={options} />;
}
