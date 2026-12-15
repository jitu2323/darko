export type IntegrationProvider = {
  id: string;
  name: string;
  category: string;
  purpose: string;
  requirements: string[];
  envKeys: string[];
};

export const INTEGRATION_PROVIDERS: IntegrationProvider[] = [
  {
    id: "github",
    name: "GitHub",
    category: "Development",
    purpose: "Repository status, issues, pull requests, and approved development workflows.",
    requirements: ["GitHub OAuth App or GitHub App registration", "Repository and organization scopes"],
    envKeys: ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"],
  },
  {
    id: "vercel",
    name: "Vercel",
    category: "Development",
    purpose: "Deployment status, preview links, project diagnostics, and approved deploy workflows.",
    requirements: ["Vercel OAuth app or scoped access token", "Explicit project permissions"],
    envKeys: ["VERCEL_CLIENT_ID", "VERCEL_CLIENT_SECRET"],
  },
  {
    id: "google",
    name: "Google Workspace",
    category: "Productivity",
    purpose: "Gmail and Google Calendar read/write workflows with user consent.",
    requirements: ["Google Cloud OAuth client", "Gmail and Calendar scopes", "OAuth consent screen verification where required"],
    envKeys: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
  },
  {
    id: "meta",
    name: "Meta",
    category: "Marketing",
    purpose: "Facebook Page and Instagram business publishing, inbox, and insights.",
    requirements: ["Meta app", "Business/Page authorization", "Required permissions and App Review"],
    envKeys: ["META_APP_ID", "META_APP_SECRET"],
  },
  {
    id: "email",
    name: "Email delivery",
    category: "Communications",
    purpose: "Transactional notifications and owner-approved client email drafts.",
    requirements: ["Email provider account", "Verified sending domain", "Server-side API key"],
    envKeys: ["EMAIL_PROVIDER_API_KEY", "EMAIL_FROM_ADDRESS"],
  },
];

export function getIntegrationReadiness() {
  return INTEGRATION_PROVIDERS.map((provider) => {
    const configured = provider.envKeys.every((key) => Boolean(process.env[key]));
    return {
      ...provider,
      credentialsConfigured: configured,
      state: configured ? "credentials-present" as const : "credentials-missing" as const,
    };
  });
}
