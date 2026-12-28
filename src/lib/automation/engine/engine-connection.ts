/**
 * Qué parte del motor de automatizaciones está realmente conectada a la aplicación.
 *
 * Un flujo solo corre solo si (1) alguna acción del producto emite su evento y (2) algo procesa la cola.
 * Mientras un evento no esté en CONNECTED_TRIGGER_EVENTS, un flujo con ese inicio se puede ver y
 * simular, pero NO activar: así el docente no cree que algo corre cuando no corre.
 *
 * Al conectar un evento (emisor + ejecutor programado + prueba), se agrega aquí y solo aquí.
 */
export const CONNECTED_TRIGGER_EVENTS: ReadonlySet<string> = new Set<string>([]);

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
