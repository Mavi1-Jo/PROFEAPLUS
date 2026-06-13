"use server";

import { createClient } from "@/lib/supabase/server";

export interface RubricCriterion {
  name: string;
  description: string;
  maxPoints: number;
}

export interface Rubric {
  id: string;
  name: string;
  criteria_json: RubricCriterion[];
}

export async function getRubrics(): Promise<Rubric[]> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorized");
  }

  return [];
}

export async function createRubric(
  _name: string,
  _criteria: RubricCriterion[]
): Promise<{ success?: true; error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorized");
  }

  return { success: true };
}

export async function deleteRubric(_id: string): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorized");
  }

  return;
}
