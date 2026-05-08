"use server";

import { createClient } from "@/lib/supabase/server";
import type { NavigationGroupId } from "@/lib/navigation";
import { NAVIGATION_GROUP_IDS } from "@/lib/navigation";

function sanitizeExpandedGroups(
  input: unknown
): Partial<Record<NavigationGroupId, boolean>> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const result: Partial<Record<NavigationGroupId, boolean>> = {};
  for (const [key, value] of Object.entries(
    input as Record<string, unknown>
  )) {
    if (NAVIGATION_GROUP_IDS.has(key as NavigationGroupId) && typeof value === "boolean") {
      result[key as NavigationGroupId] = value;
    }
  }
  return result;
}

export async function getNavigationPreferences(): Promise<Partial<Record<NavigationGroupId, boolean>> | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("user_navigation_preferences")
    .select("expanded_groups")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!data) return null;
  return sanitizeExpandedGroups(data.expanded_groups);
}

export async function updateNavigationGroupPreference(
  groupId: string,
  isExpanded: boolean
): Promise<void> {
  if (!NAVIGATION_GROUP_IDS.has(groupId as NavigationGroupId)) return;
  if (typeof isExpanded !== "boolean") return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: current } = await supabase
    .from("user_navigation_preferences")
    .select("expanded_groups")
    .eq("user_id", user.id)
    .maybeSingle();

  const currentGroups = sanitizeExpandedGroups(current?.expanded_groups ?? {});
  const updated = { ...currentGroups, [groupId]: isExpanded };

  await supabase
    .from("user_navigation_preferences")
    .upsert(
      { user_id: user.id, expanded_groups: updated },
      { onConflict: "user_id" }
    );
}
