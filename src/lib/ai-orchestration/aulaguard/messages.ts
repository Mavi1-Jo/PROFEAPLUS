import { AulaGuardMessageKey } from "./types";

export const AULAGUARD_MESSAGES: Record<AulaGuardMessageKey, string> = {
  scope_clarification_required:
    "Para ayudarte correctamente desde Profe A+, cuéntame brevemente cómo se relaciona esta solicitud con tu clase, tus estudiantes o una tarea escolar.",
  scope_reorientation:
    "Esta función está diseñada para tareas docentes y escolares. Puedo ayudarte a adaptar esa idea para una clase, actividad, evaluación, recurso educativo o gestión académica.",
  bounded_generation_notice:
    "Puedo ayudarte con esta tarea. Prepararé primero una versión completa pero acotada, que luego podrás ampliar por secciones.",
  temporary_limit_notice:
    "Ya existe una solicitud similar en curso o se alcanzó temporalmente la capacidad disponible. Podrás continuar cuando finalice la operación actual.",
  review_required_notice:
    "Esta solicitud necesita una revisión adicional antes de continuar. Tu trabajo guardado no se verá afectado."
};
