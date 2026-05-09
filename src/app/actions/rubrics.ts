"use server";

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
  return [];
}

export async function createRubric(
  _name: string,
  _criteria: RubricCriterion[]
): Promise<{ success?: true; error?: string }> {
  return { success: true };
}

export async function deleteRubric(_id: string): Promise<void> {
  return;
}
