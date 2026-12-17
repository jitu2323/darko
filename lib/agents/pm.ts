import { type Agent, type Tool, oneOf, optStr, reqStr, uuid } from "./types";

const TASK_STATUS = ["queued", "running", "completed", "failed", "scheduled"] as const;

const tools: Tool[] = [
  {
    name: "list_projects",
    description: "List the owner's projects (max 25).",
    parameters: { type: "object", properties: {} },
    async run({ supabase }) {
      const { data, error } = await supabase.from("projects").select("id,name,status,due_date").order("created_at", { ascending: false }).limit(25);
      if (error) throw new Error("Could not read projects");
      return data;
    },
  },
  {
    name: "create_project",
    description: "Create a project.",
    parameters: { type: "object", required: ["name"], properties: { name: { type: "string" }, due_date: { type: "string", description: "YYYY-MM-DD" }, notes: { type: "string" } } },
    async run({ supabase }, a) {
      const due = optStr(a, "due_date", 10);
      if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) throw new Error("due_date must be YYYY-MM-DD");
      const { data, error } = await supabase.from("projects").insert({ name: reqStr(a, "name", 200), due_date: due, notes: optStr(a, "notes", 2000) }).select("id").single();
      if (error) throw new Error("Could not create the project");
      return { project_id: data.id, saved: true };
    },
  },
  {
    name: "list_tasks",
    description: "List the owner's tasks (max 40), optionally by status.",
    parameters: { type: "object", properties: { status: { type: "string", enum: [...TASK_STATUS] } } },
    async run({ supabase }, a) {
      let q = supabase.from("tasks").select("id,title,status").order("created_at", { ascending: false }).limit(40);
      if (a.status !== undefined) q = q.eq("status", oneOf(a.status, TASK_STATUS, "status"));
      const { data, error } = await q;
      if (error) throw new Error("Could not read tasks");
      return data;
    },
  },
  {
    name: "create_task",
    description: "Create a task.",
    parameters: { type: "object", required: ["title"], properties: { title: { type: "string" } } },
    async run({ supabase }, a) {
      const { data, error } = await supabase.from("tasks").insert({ title: reqStr(a, "title", 300) }).select("id").single();
      if (error) throw new Error("Could not create the task");
      return { task_id: data.id, saved: true };
    },
  },
  {
    name: "update_task_status",
    description: "Change a task's status.",
    parameters: { type: "object", required: ["task_id", "status"], properties: { task_id: { type: "string" }, status: { type: "string", enum: [...TASK_STATUS] } } },
    async run({ supabase }, a) {
      const { data, error } = await supabase.from("tasks").update({ status: oneOf(a.status, TASK_STATUS, "status"), updated_at: new Date().toISOString() }).eq("id", uuid(a, "task_id")).select("id");
      if (error) throw new Error("Could not update the task");
      if (!data || data.length === 0) throw new Error("Task not found");
      return { updated: true };
    },
  },
];

export const pmAgent: Agent = {
  name: "PROJECT MANAGER AGENT", id: "PROJECT_MANAGER",
  instruction: `You are DARKO's PROJECT MANAGER AGENT. You organise projects and tasks and spot blockers using only the owner's real records returned by your tools. Never invent records or deadlines. Report tool results exactly, and never say something was created or changed unless a tool confirmed it.`,
  tools,
};