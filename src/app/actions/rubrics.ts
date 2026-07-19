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
  return { error: "No pudimos guardar este contenido todavía. Puedes mantenerlo abierto o copiarlo antes de salir." };
}

export async function deleteRubric(_id: string): Promise<void> {
  throw new Error("No pudimos guardar este contenido todavía. Puedes mantenerlo abierto o copiarlo antes de salir.");
}
