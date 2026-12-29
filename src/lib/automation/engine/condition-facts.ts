/**
 * Datos con los que el motor evalúa condiciones al ejecutar un flujo (PROFEA-54).
 *
 * El registro de campos define más datos de los que el procesador alimenta hoy. Una condición sobre un
 * campo sin dato no filtra como el docente espera ("distinto de" se cumpliría siempre), así que:
 *  - el constructor solo ofrece los campos con dato,
 *  - un flujo con una condición sin dato no se puede activar,
 *  - y, por seguridad, si igualmente llegara a ejecutarse, esa condición falla cerrada (no se cumple).
 * Al alimentar un campo nuevo en el procesador, se agrega aquí junto con su prueba.
 */
export const RUNTIME_FED_CONDITION_FIELDS: ReadonlySet<string> = new Set<string>([
  'event.score_percentage',
  'event.score',
  'event.rubric_id',
]);

export const CONDITION_WITHOUT_DATA_MESSAGE =
  'Esta condición usa un dato que aún no está disponible cuando el flujo se ejecuta sola. Elige otra condición o guárdalo como borrador.';

interface ConditionNodeLike {
  node_type?: string;
  field_ref?: string;
  children?: ConditionNodeLike[];
}

/** Campos referenciados por las hojas de un árbol de condiciones. */
export function collectConditionFieldRefs(tree: unknown): string[] {
  const refs: string[] = [];
  const walk = (node: ConditionNodeLike | null | undefined) => {
    if (!node) return;
    if (node.node_type === 'LEAF' && node.field_ref) refs.push(node.field_ref);
    for (const child of node.children ?? []) walk(child);
  };
  walk(tree as ConditionNodeLike);
  return refs;
}

/** true si todas las hojas usan campos que el motor alimenta (un árbol vacío cumple). */
export function conditionTreeHasRuntimeData(tree: unknown): boolean {
  return collectConditionFieldRefs(tree).every((ref) => RUNTIME_FED_CONDITION_FIELDS.has(ref));
}
