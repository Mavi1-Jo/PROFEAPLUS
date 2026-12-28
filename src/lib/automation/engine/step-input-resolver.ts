/**
 * Resuelve las entradas de un paso con los datos del evento que lo disparó.
 *
 * Las plantillas declaran entradas como 'auto:task_overdue'. Antes de esto el motor pasaba ese texto
 * literal a las acciones; ahora se reemplaza por el dato real del evento (por ejemplo, el id de la tarea
 * vencida). Un valor 'auto:' que el evento no puede resolver se deja tal cual (comportamiento anterior),
 * y se informa en `unresolved` para que cada acción decida si falla.
 */
export interface EventForInputs {
  reference_ids?: Record<string, unknown> | null;
  minimal_facts?: Record<string, unknown> | null;
}

const AUTO_PREFIX = 'auto:';

/** Alias de las plantillas -> clave en reference_ids / minimal_facts del evento. */
const AUTO_ALIASES: Record<string, string> = {
  task_overdue: 'task_id',
  student: 'student_id',
  course: 'course_id',
  course_default: 'course_id',
  objective: 'objective_id',
};

function resolveOne(value: unknown, event: EventForInputs, unresolved: string[]): unknown {
  if (Array.isArray(value)) return value.map((v) => resolveOne(v, event, unresolved));
  if (typeof value !== 'string' || !value.startsWith(AUTO_PREFIX)) return value;
  const name = value.slice(AUTO_PREFIX.length);
  const key = AUTO_ALIASES[name] ?? name;
  const found = event.reference_ids?.[key] ?? event.minimal_facts?.[key];
  if (found === undefined || found === null || found === '') {
    unresolved.push(value);
    return value;
  }
  return found;
}

export function resolveStepInputs(
  mapping: Record<string, unknown> | null | undefined,
  event: EventForInputs
): { inputs: Record<string, unknown>; unresolved: string[] } {
  const unresolved: string[] = [];
  const inputs: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(mapping ?? {})) {
    inputs[k] = resolveOne(v, event, unresolved);
  }
  return { inputs, unresolved };
}
