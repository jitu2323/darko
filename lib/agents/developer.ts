import { githubGet, type GithubDeps } from "../integrations/github";
import { type Agent, type Tool, optStr, reqStr } from "./types";

const REPO = /^[\w.-]+\/[\w.-]+$/;
const SECRET = /(^|\/)(\.env[^/]*|id_rsa[^/]*|id_ed25519[^/]*|[^/]+\.(pem|key|pfx|p12|kdbx)|credentials(\.json)?|secrets\.json|\.npmrc|\.pypirc)$/i;
const MAX_FILE_BYTES = 100 * 1024;

function repoArg(a: Record<string, unknown>): string {
  const r = reqStr(a, "repo", 140);
  if (!REPO.test(r) || r.includes("..")) throw new Error('repo must look like "owner/name"');
  return r;
}

/** Test seam: tests inject fake GitHub dependencies; production passes undefined. */
export function developerTools(deps?: GithubDeps): Tool[] {
  const ownerId = async (supabase: { auth: { getUser: () => Promise<{ data: { user: { id: string } | null } }> } }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw new Error("Not signed in");
    return data.user.id;
  };
  return [
    {
      name: "github_list_repos",
      description: "List the owner's most recently updated GitHub repositories (read-only).",
      parameters: { type: "object", properties: {} },
      async run({ supabase }) {
        const repos = (await githubGet(await ownerId(supabase), "/user/repos?per_page=20&sort=updated", deps)) as Record<string, unknown>[];
        return repos.map((r) => ({ full_name: r.full_name, private: r.private, description: r.description, default_branch: r.default_branch, updated_at: r.updated_at }));
      },
    },
    {
      name: "github_recent_commits",
      description: "Recent commits of a repository (read-only).",
      parameters: { type: "object", required: ["repo"], properties: { repo: { type: "string", description: "owner/name" } } },
      async run({ supabase }, a) {
        const commits = (await githubGet(await ownerId(supabase), `/repos/${repoArg(a)}/commits?per_page=10`, deps)) as { sha: string; commit: { message: string; author: { date: string } } }[];
        return commits.map((c) => ({ sha: c.sha.slice(0, 7), message: c.commit.message.split("\n")[0], date: c.commit.author?.date }));
      },
    },
    {
      name: "github_open_issues",
      description: "Open issues of a repository (read-only). Pull requests are excluded.",
      parameters: { type: "object", required: ["repo"], properties: { repo: { type: "string" } } },
      async run({ supabase }, a) {
        const items = (await githubGet(await ownerId(supabase), `/repos/${repoArg(a)}/issues?state=open&per_page=15`, deps)) as Record<string, unknown>[];
        return items.filter((i) => !i.pull_request).map((i) => ({ number: i.number, title: i.title, created_at: i.created_at }));
      },
    },
    {
      name: "github_read_file",
      description: "Read a text file, or list a folder, in a repository (read-only). Secret-looking files are refused.",
      parameters: { type: "object", required: ["repo"], properties: { repo: { type: "string" }, path: { type: "string", description: "file or folder path; empty for the root" }, ref: { type: "string", description: "branch or tag" } } },
      async run({ supabase }, a) {
        const path = optStr(a, "path", 200) ?? "";
        if (path.includes("..") || SECRET.test(path)) throw new Error("That path is not allowed");
        const ref = optStr(a, "ref", 80);
        const q = ref ? `?ref=${encodeURIComponent(ref)}` : "";
        const out = (await githubGet(await ownerId(supabase), `/repos/${repoArg(a)}/contents${path ? "/" + path.replace(/^\/+/, "") : ""}${q}`, deps)) as
          | { type: string; size: number; encoding?: string; content?: string; path: string }
          | { name: string; type: string }[];
        if (Array.isArray(out)) return { folder: path || "/", entries: out.slice(0, 100).map((e) => ({ name: e.name, type: e.type })) };
        if (out.type !== "file" || out.encoding !== "base64" || !out.content) throw new Error("Not a readable text file");
        if (out.size > MAX_FILE_BYTES) throw new Error("File is larger than 100 KB");
        const text = Buffer.from(out.content, "base64").toString("utf8");
        return { path: out.path, content: text.slice(0, 8000), truncated: text.length > 8000 };
      },
    },
  ];
}

export const developerAgent: Agent = {
  name: "DEVELOPER AGENT", id: "DEVELOPER",
  instruction: `You are DARKO's DEVELOPER AGENT. You can READ the owner's connected GitHub repositories (repos, commits, issues, files). You cannot write code to GitHub, open pull requests, deploy, or run anything; if asked, give the code or plan as text and say the owner must apply it. Base every statement about a repository on tool results; if a repo or file is not readable, say so. Never guess file contents. Report tool errors honestly, including when GitHub is not connected.`,
  tools: developerTools(),
};