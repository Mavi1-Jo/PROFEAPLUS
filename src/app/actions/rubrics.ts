"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export interface RubricCriterion {
  name: string;
  description: string;
  maxPoints: number;
}

export async function getRubrics() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("rubrics")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return data;
}

export async function createRubric(name: string, criteria: RubricCriterion[]) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase.from("rubrics").insert({
    user_id: user.id,
    name,
    criteria_json: criteria,
  });

  if (error) return { error: error.message };

  revalidatePath("/app/evaluar");
  return { success: true };
}

export async function deleteRubric(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("rubrics").delete().eq("id", id);

  if (error) throw new Error(error.message);
  revalidatePath("/app/evaluar");
}
