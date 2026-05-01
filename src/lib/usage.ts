import { createClient } from "@/lib/supabase/server";
import { getCurrentMonthWindow, getPlanLimits, PlanType } from "./plans";

export async function getMonthlyUsage(userId: string): Promise<number> {
  const supabase = await createClient();
  const { start, end } = getCurrentMonthWindow();

  const { data, error } = await supabase
    .from("usage_events")
    .select("units")
    .eq("user_id", userId)
    .gte("created_at", start.toISOString())
    .lte("created_at", end.toISOString());

  if (error) {
    console.error("Error fetching usage:", error.message);
    return 0;
  }

  return (data || []).reduce((sum, row) => sum + (row.units || 1), 0);
}

export async function assertWithinPlanLimit(
  userId: string,
  _eventType: string,
  units = 1
): Promise<boolean> {
  const supabase = await createClient();

  // Get user's current plan
  const { data: profile } = await supabase
    .from("profiles")
    .select("plan")
    .eq("user_id", userId)
    .single();

  const plan = (profile?.plan || "free") as PlanType;
  const { limit } = getPlanLimits(plan);

  // Get current month usage
  const used = await getMonthlyUsage(userId);

  return (used + units) <= limit;
}
