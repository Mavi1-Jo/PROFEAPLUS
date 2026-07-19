"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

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
  if (!user) return [];

  const { data } = await supabase
    .from("teacher_rubrics")
    .select("id, title, criteria_json")
    .eq("user_id", user.id)
    .neq("status", "archived")
    .order("created_at", { ascending: false });

  if (!data) return [];

  return data.map((r: any) => ({
    id: r.id,
    name: r.title,
    criteria_json: r.criteria_json as RubricCriterion[],
  }));
}

export async function createRubric(
  name: string,
  criteria: RubricCriterion[]
): Promise<{ success?: true; error?: string }> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: "No autorizado." };

    if (!name || name.trim() === "") return { error: "El nombre es requerido." };

    const { error } = await supabase.from("teacher_rubrics").insert({
      user_id: user.id,
      title: name,
      criteria_json: criteria,
      status: "active"
    });

    if (error) {
      console.error("[CREATE_RUBRIC_ERROR]", error.message);
      return { error: "No se pudo guardar la rúbrica. Inténtalo nuevamente." };
    }

    revalidatePath("/app/evaluar");
    return { success: true };
  } catch (err) {
    return { error: "Ocurrió un error inesperado al guardar la rúbrica." };
  }
}

export async function getRubric(id: string): Promise<Rubric | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("teacher_rubrics")
    .select("id, title, criteria_json")
    .eq("id", id)
    .eq("user_id", user.id)
    .neq("status", "archived")
    .single();

  if (!data) return null;

  return {
    id: data.id,
    name: data.title,
    criteria_json: data.criteria_json as RubricCriterion[],
  };
}

export async function updateRubric(
  id: string,
  name: string,
  criteria: RubricCriterion[]
): Promise<{ success?: true; error?: string }> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: "No autorizado." };

    if (!name || name.trim() === "") return { error: "El nombre es requerido." };

    const { error } = await supabase
      .from("teacher_rubrics")
      .update({
        title: name,
        criteria_json: criteria,
      })
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      return { error: "No se pudo actualizar la rúbrica." };
    }

    revalidatePath("/app/evaluar");
    return { success: true };
  } catch (err) {
    return { error: "Ocurrió un error inesperado al actualizar la rúbrica." };
  }
}

export async function archiveRubric(id: string): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autorizado.");

  const { error } = await supabase
    .from("teacher_rubrics")
    .update({ status: "archived", archived_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    throw new Error("No se pudo archivar la rúbrica.");
  }
  revalidatePath("/app/evaluar");
}

export async function deleteRubricDraft(id: string): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autorizado.");

  // Delete only if draft
  const { error } = await supabase
    .from("teacher_rubrics")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("status", "draft");

  if (error) {
    throw new Error("No se pudo eliminar el borrador.");
  }
  revalidatePath("/app/evaluar");
}

export async function duplicateRubric(id: string, newName: string): Promise<{ success?: true; error?: string }> {
  try {
    const rubric = await getRubric(id);
    if (!rubric) return { error: "Rúbrica original no encontrada." };
    return await createRubric(newName, rubric.criteria_json);
  } catch (err) {
    return { error: "Ocurrió un error inesperado al duplicar la rúbrica." };
  }
}

// Facade compatible for UI
export const deleteRubric = archiveRubric;

