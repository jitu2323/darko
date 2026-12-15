"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function markNotificationRead(formData: FormData) {
  const id = formData.get("notificationId");
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return;

  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getClaims();
  const ownerId = auth?.claims?.sub;
  if (authError || !ownerId) return;

  await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("id", id)
    .eq("owner_id", ownerId)
    .eq("is_read", false);

  revalidatePath("/notifications");
  revalidatePath("/");
}
