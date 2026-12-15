"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function createWorkspace(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const displayName = String(formData.get("displayName") ?? "").trim();

  if (name.length < 2 || name.length > 120) {
    redirect("/onboarding?error=workspace_name");
  }
  if (description.length > 2000 || displayName.length > 100) {
    redirect("/onboarding?error=invalid_input");
  }

  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (claimsError || !userId) redirect("/login");

  // Profile is created explicitly after verified sign-in; no user metadata is used for authorization.
  const { data: existingProfile, error: profileReadError } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();

  if (profileReadError) redirect("/onboarding?error=profile");
  if (existingProfile) {
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: displayName || null, locale: "en", timezone: "Asia/Dhaka" })
      .eq("id", userId);
    if (error) redirect("/onboarding?error=profile");
  } else {
    const { error } = await supabase.from("profiles").insert({
      id: userId,
      display_name: displayName || null,
      locale: "en",
      timezone: "Asia/Dhaka",
    });
    if (error) redirect("/onboarding?error=profile");
  }

  const { data: organization, error: organizationError } = await supabase
    .from("organizations")
    .insert({ owner_id: userId, name, description: description || null })
    .select("id")
    .single();

  if (organizationError || !organization) {
    redirect("/onboarding?error=workspace");
  }

  const { error: logError } = await supabase.from("activity_logs").insert({
    organization_id: organization.id,
    actor_id: userId,
    event_type: "workspace.created",
    entity_type: "organization",
    entity_id: organization.id,
    summary: "Created the DARKO workspace",
    metadata: { source: "onboarding" },
  });

  if (logError) {
    // The workspace exists; do not pretend the entire operation rolled back.
    revalidatePath("/");
    redirect("/?notice=workspace_created");
  }

  revalidatePath("/");
  redirect("/");
}
