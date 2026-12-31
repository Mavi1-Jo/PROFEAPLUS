/**
 * Textos para el docente del momento en que se inició una automatización.
 * El registro guarda el código del evento (ej. "task.overdue"); la pantalla nunca debe mostrarlo (PROFEA-122).
 */
export const TRIGGER_IDENTITY_LABELS: Record<string, string> = {
  'assessment.graded': 'Al calificar una evaluación',
  'monthly_plan.approved': 'Al aprobar una planificación mensual',
  'pedagogical_report.approved': 'Al aprobar un informe pedagógico',
  'test_prep.generated': 'Al generar una prueba',
  'test_prep.created': 'Al preparar una prueba o evaluación',
  'reinforcement.suggested': 'Al sugerir un refuerzo',
  'resource.published': 'Al publicar un recurso',
  'meeting.scheduled': 'Al agendar una reunión',
  'absence.detected': 'Al registrar inasistencia a evaluación',
  'task.overdue': 'Cuando una tarea vence',
  'low_performance.detected': 'Al detectar notas deficientes o rezago',
  'unit.completed': 'Al finalizar una unidad',
  'incident.reported': 'Al registrar un incidente de convivencia',
  'project.created': 'Al crear un proyecto',
  'syllabus.updated': 'Al actualizar el programa del curso',
  SCHEDULE: 'De forma periódica',
  MANUAL: 'Cuando tú la ejecutas',
};

/** Nunca devuelve un código técnico: lo desconocido se muestra como un texto genérico. */
export function describeTriggerIdentity(identity: string | null | undefined): string {
  if (!identity) return 'Automático';
  const key = identity.split(':')[0];
  return TRIGGER_IDENTITY_LABELS[key] ?? 'Automático';
}
