/**
 * Qué parte del motor de automatizaciones está realmente conectada a la aplicación.
 *
 * Un flujo solo corre solo si (1) alguna acción del producto emite su evento y (2) algo procesa la cola.
 * Mientras un evento no esté en CONNECTED_TRIGGER_EVENTS, un flujo con ese inicio se puede ver y
 * simular, pero NO activar: así el docente no cree que algo corre cuando no corre.
 *
 * Al conectar un evento (emisor + ejecutor programado + prueba), se agrega aquí y solo aquí.
 */
export const CONNECTED_TRIGGER_EVENTS: ReadonlySet<string> = new Set<string>([
  // MF04 (piloto, aprobado por el Owner el 30-12): el ciclo diario /api/cron/automatizaciones emite
  // un evento por tarea vencida y deja solo borradores y pendientes; nunca envía mensajes.
  'task.overdue',
]);

export const ENGINE_NOT_CONNECTED_MESSAGE =
  'Aún no se ejecuta sola en Profe A+. Hoy puedes ver cómo funciona y su simulación; la activaremos cuando esté conectada.';

export interface TriggerLike {
  trigger_type?: string;
  event_type?: string;
}

/** Solo los flujos que parten de un evento ya conectado pueden activarse. */
export function isTriggerEngineConnected(trigger: TriggerLike): boolean {
  return trigger.trigger_type === 'DOMAIN_EVENT' && !!trigger.event_type && CONNECTED_TRIGGER_EVENTS.has(trigger.event_type);
}

/**
 * Espera de aprobación (PROFEA-938, decisión del Owner, opción b): el motor aún no se detiene a esperar la
 * aprobación del docente en flujos que parten por un evento. Un flujo así (no manual) que pide aprobación
 * ejecutaría sus acciones sin preguntar, por lo que no se puede activar. Los flujos manuales conservan
 * su aprobación al momento de confirmar.
 */
export const APPROVAL_WAIT_NOT_CONNECTED_MESSAGE =
  'Este flujo pide tu aprobación antes de actuar, y los flujos automáticos aún no esperan esa aprobación. Puedes guardarlo como borrador o elegir otra opción de aprobación.';

/**
 * true cuando activar el flujo lo haría actuar sin esperar la aprobación que exige.
 * `approvals` incluye la preferencia general y la de cada paso.
 */
export function isApprovalWaitMissing(
  triggerType: string | undefined,
  approvals: ReadonlyArray<string | null | undefined>
): boolean {
  if (triggerType === 'MANUAL') return false;
  return approvals.some((a) => a === 'ALWAYS_HUMAN_APPROVAL');
}
