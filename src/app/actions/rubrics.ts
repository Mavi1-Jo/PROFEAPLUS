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
  // TODO: Completar modelo de persistencia definitivo (COMPLETION-01)
  return [];
}

export async function createRubric(
  _name: string,
  _criteria: RubricCriterion[]
): Promise<{ success?: true; error?: string }> {
  return { error: "El guardado de rúbricas estará disponible en la próxima versión. Puedes copiar tu borrador." };
}

export async function deleteRubric(_id: string): Promise<void> {
  throw new Error("El borrado de rúbricas estará disponible en la próxima versión.");
}
