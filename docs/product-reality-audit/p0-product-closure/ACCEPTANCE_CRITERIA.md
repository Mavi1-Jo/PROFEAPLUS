# PROFE A+ — Criterios de Aceptación y Definición de Terminado (DoD) P0

**Fase**: `P0_PRODUCT_CLOSURE_PLANNING`  
**Objetivo**: Establecer criterios verificables, medibles y reproducibles para validar el éxito de las 4 líneas de trabajo P0 y los 3 casos de uso killer, sin ambigüedades ni suposiciones.

---

## 1. Criterios de Aceptación Funcionales por Workstream

### P0-01 — Curriculum Engine → UI

| ID | Criterio de Aceptación | Método de Verificación | Resultado Esperado |
| :--- | :--- | :--- | :--- |
| **AC-P01-1** | Filtrado automático por curso y asignatura | Test unitario de componente y prueba manual en `MonthlyPlanWizard` | Al seleccionar "4° Básico" y "Lenguaje", el selector despliega exclusivamente los OAs oficiales correspondientes a dicho nivel y asignatura (ej. OA 01 a OA 28 de MINEDUC Chile). |
| **AC-P01-2** | Búsqueda interactiva en tiempo real | Test de rendimiento en cliente | La búsqueda por texto (ej. "comprensión", "fracciones") o código de OA filtra los resultados en menos de **100 ms** sin llamadas a red recurrentes. |
| **AC-P01-3** | Fallback manual garantizado | Prueba en wizard con opción manual | El docente puede seleccionar *"Ingresar objetivo personalizado"* y escribir libremente en un campo de texto; el formulario valida y persiste con éxito. |
| **AC-P01-4** | Traspaso a preparación de pruebas | Test de integración en flujo de evaluación | Al pulsar *"Crear prueba"* desde una semana planificada con OA ministerial, el wizard de `test-prep` carga automáticamente dicho OA y sus indicadores en el paso 1. |
| **AC-P01-5** | Integridad de base de datos | Inspección de esquema PostgreSQL | No se añade ninguna columna ni tabla nueva; la persistencia utiliza `monthly_plans.general_objective` y `test_prep_questions.learning_objective`. |

---

### P0-02 — Early Warning Multi-Factor → `/app/alertas`

| ID | Criterio de Aceptación | Método de Verificación | Resultado Esperado |
| :--- | :--- | :--- | :--- |
| **AC-P02-1** | Cálculo de riesgo multi-factor ponderado | Test unitario con dataset sintético | Si un alumno tiene 2 o más señales (ej. promedio $< 4.0$ y asistencia $< 85\%$), el sistema calcula el score compuesto usando `computeCompositeRiskScore`. |
| **AC-P02-2** | Umbral mínimo de fuentes para riesgo compuesto | Test de borde con una sola señal | Un alumno con una sola nota deficiente pero asistencia perfecta no recibe alerta de "Riesgo Crítico", evitando estigmatización innecesaria. |
| **AC-P02-3** | Explicabilidad pedagógica (Explainability) | Revisión de UI en `CompositeRiskCard` | La tarjeta de alerta desglosa explícitamente los factores contribuyentes (ej. *"60% Calificaciones recientes, 40% Inasistencias"*). |
| **AC-P02-4** | Lenguaje no estigmatizante y formativo | Linter de contenido y auditoría visual | Los textos usan exclusivamente términos constructivos: *"Acompañamiento Formativo Prioritario"*, *"Oportunidad de Refuerzo"*; prohibido terminología diagnóstica, psicológica o punitiva. |
| **AC-P02-5** | Acción de derivación en 1 clic | Test E2E de navegación | Cada tarjeta de riesgo compuesto incluye el botón *"Contactar Apoderado"* (deriva al wizard de mensajes) y *"Crear Refuerzo"* (deriva a `/app/reforzamiento`) con los datos del estudiante prellenados. |

---

### P0-03 — Comunicación → WhatsApp Deep-Link

| ID | Criterio de Aceptación | Método de Verificación | Resultado Esperado |
| :--- | :--- | :--- | :--- |
| **AC-P03-1** | Sanitización y formateo de teléfono | Test unitario en `phone-utils.ts` | Formatea cadenas como `+56 9 1234 5678`, `912345678`, `56912345678` al formato canónico `56912345678`. Rechaza cadenas con letras o longitud errónea. |
| **AC-P03-2** | Construcción correcta de URI `wa.me` | Test de URL encoding | La URL generada cumple con el esquema `https://wa.me/56912345678?text=...` con todos los caracteres especiales, espacios y saltos de línea codificados con `encodeURIComponent`. |
| **AC-P03-3** | Diálogo de captura rápida si no hay teléfono | Prueba interactiva en wizard de mensaje | Si el alumno no tiene teléfono registrado en el sistema, se abre un diálogo modal de 1 campo solicitándolo; al ingresarlo, se ofrece la opción de recordarlo en la ficha del estudiante. |
| **AC-P03-4** | Fallback de copiado al portapapeles | Prueba de interacción en navegador | El botón *"Copiar al portapapeles"* permanece siempre visible y funcional, mostrando feedback visual (*"Copiado al portapapeles"*) por 3 segundos. |
| **AC-P03-5** | Auditoría y registro de envío sin PII sensible | Consulta SQL tras acción de clic | Se actualiza el estado del borrador a `approved`, se registra `delivery_channel = 'whatsapp_deeplink'` y `whatsapp_opened_at = now()` en `public.messages`. No se envía tráfico a servidores Meta y el número de teléfono se maneja con consentimiento explícito. |

---

### P0-04 — Catálogo y Activación de Automatizaciones (Automation Hub)

| ID | Criterio de Aceptación | Método de Verificación | Resultado Esperado |
| :--- | :--- | :--- | :--- |
| **AC-P04-1** | Descubrimiento de los 29 flujos existentes | Inspección visual en `/app/automatizaciones` | La galería lista las 29 plantillas de `flow-template-registry.ts` organizadas por categoría (*Planificación*, *Evaluación*, *Alertas*, *Recursos*). |
| **AC-P04-2** | Filtrado por necesidad o criticidad | Test de interacción en filtros | El usuario puede filtrar por riesgo (R0 Autonómico, R1 Asistido, R2 Confirmación, R3 Aprobación) o buscar por palabras clave. |
| **AC-P04-3** | Simulación en modo borrador (Dry-Run) | Test de ejecución segura | El botón *"Simular flujo"* ejecuta la lógica de `outbox-processor.ts` en modo simulación y muestra qué eventos o borradores se crearían, **sin escribir en la base de datos de producción**. |
| **AC-P04-4** | Activación y desactivación simple | Test de mutación en `automation_definitions` | Cada tarjeta incluye un switch de activación; al encenderlo, se registra el flujo como activo para el curso del docente; al apagarlo, pasa a pausado inmediatamente. |
| **AC-P04-5** | Historial de ejecuciones visible | Consulta y render de tabla de auditoría | La pestaña *"Historial"* muestra las ejecuciones pasadas registradas en `automation_executions` con estado, fecha y enlace al elemento generado. |

---

## 2. Criterios de Aceptación de los Tres Casos de Uso Killer

### Killer Use Case 1: Planificación Curricular Conectada

1. **Tiempo Total de Creación**: Un docente genera una planificación mensual de 4 semanas con OAs oficiales en menos de **5 minutos**.
2. **Cero Transcripción Manual**: No se requiere tipear a mano ningún texto de OA ministerial.
3. **Continuidad de Evaluación**: Desde la semana planificada se puede generar una prueba en formato DOCX/PDF real en un solo clic de transición.
4. **Verificación de Export**: El archivo descargado contiene los OAs seleccionados, pauta de corrección y membrete institucional.

### Killer Use Case 2: Corrección Asistida con Rúbrica y Libro de Notas

1. **Navegación Eficiente**: El docente puede calificar a 5 estudiantes consecutivos en menos de **3 minutos** mediante atajos de teclado o botón *"Guardar y siguiente alumno"*.
2. **Human-in-the-Loop Garantizado**: La nota sugerida por el modelo de IA nunca se persiste en `gradebook_entries` sin la aprobación expresa y deliberada del docente.
3. **Cierre de Ciclo Formativo**: Una nota insuficiente ($< 4.0$) sugiere automáticamente una acción de refuerzo en `/app/reforzamiento`.
4. **Cálculo Determinista**: La escala de calificación convierte el puntaje de la rúbrica a la nota estándar oficial según la exigencia configurada (ej. 60%).

### Killer Use Case 3: Acompañamiento Escolar (Alerta → Pendiente → Familia)

1. **Velocidad de Respuesta**: El tiempo desde la detección de una alerta crítica hasta tener el chat de WhatsApp abierto con el apoderado es inferior a **60 segundos**.
2. **Coherencia del Mensaje**: El borrador prellenado incluye el motivo formativo sin tecnicismos y en tono empático.
3. **Privacidad del Alumno**: En ningún caso la URL pública `wa.me` incluye el RUT, notas de otros estudiantes ni datos sensibles de salud/diagnósticos.
4. **Trazabilidad Docente**: La alerta pasa automáticamente a estado *En Seguimiento*, quedando registrado el contacto en el historial pedagógico.

---

## 3. Criterios No Funcionales Obligatorios

| Categoría | Criterio | Métrica / Umbral |
| :--- | :--- | :--- |
| **Rendimiento** | Latencia de búsqueda en catálogo de OAs | Filtrado instantáneo en cliente ($< 100$ ms en hilo de UI); consulta server-side $< 200$ ms en entorno local/CI |
| **Rendimiento** | Apertura de enlace WhatsApp (`wa.me`) | Inmediata ($< 50$ ms en navegador del docente) |
| **Seguridad** | Aislamiento multi-inquilino (RLS) | $100\%$ de consultas y Server Actions filtradas por `teacher_id` / `workspace_id` |
| **Seguridad** | Manejo de archivos temporales (C06 EPHEMERAL) | Borrado automático o marca temporal de imágenes subidas para corrección |
| **Costos Operativos** | Dependencia de Meta Cloud API para WhatsApp | **0 USD** (ejecución mediante deep-link del lado del cliente) |
| **Anti-Regresión** | Estabilidad del backend y suite de pruebas | Los **2.425 tests unitarios e integrados** existentes deben mantenerse en estado **PASSED** |
| **Base de Datos** | Modificación o alteración de migraciones históricas | **0 cambios** en migraciones 0001 a 0080 (inmutabilidad histórica preservada); **1 migración aditiva canónica** para P0-03 (`20260921000000_p0_guardian_contacts.sql`) |

---

## 4. Definición de Terminado (Definition of Done - DoD)

Una línea de trabajo o caso de uso se considera completada únicamente cuando se cumplen la totalidad de las siguientes condiciones:

- [ ] **Código Fuente**: Implementado siguiendo la arquitectura de Server Actions y componentes modulares de Next.js, sin dependencias externas innecesarias.
- [ ] **Pruebas Automatizadas**: Tests unitarios y de integración correspondientes agregados en `tests/unit/` o `tests/integration/` con 100% de éxito.
- [ ] **Suite Existente Intacta**: Los 2.425 tests históricos de PROFE A+ siguen pasando sin regresiones ni debilitamiento de aserciones.
- [ ] **Migraciones Canónicas**: Migraciones históricas 0001-0080 intactas; nueva migración aditiva para apoderado/contacto aplicada y verificada bajo RLS.
- [ ] **Auditoría de Privacidad y PII**: No se expone información sensible de menores en URLs ni logs; números de teléfono enmascarados en auditoría.
- [ ] **Verificación de Flujo Real**: Un usuario docente real puede recorrer el flujo de inicio a fin desde la interfaz gráfica sin bloqueos ni errores en consola del navegador.
- [ ] **Documentación y Checkpoint**: Documentación de cierre actualizada y checkpoint seguro registrado en el Control Plane.
