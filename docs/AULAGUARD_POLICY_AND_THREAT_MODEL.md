# AulaGuard — Política y Threat Model

## 1. Propósito
AulaGuard es el sistema de protección inteligente del uso de IA en Profe A+. Su propósito central es proteger el fin educativo, la experiencia docente y el presupuesto de la plataforma, asegurando la sostenibilidad económica sin volver la plataforma restrictiva, molesta o desconfiada para los docentes.

## 2. Principio rector
> **Restringir el abuso, no el valor docente. Limitar el costo, no la utilidad.**

AulaGuard es provider-agnostic. No depende conceptualmente de un proveedor específico. Equilibra seguridad, utilidad docente, conversión comercial, fidelidad, reputación, privacidad, rentabilidad y baja fricción.

## 3. Alcance educativo
El sistema considera legítima toda solicitud razonablemente vinculada con:
- Docencia y enseñanza.
- Aprendizaje y planificación.
- Evaluación, rúbricas y preparación de material.
- Retroalimentación e inclusión.
- Educación diferencial y convivencia escolar.
- Orientación y comunicaciones escolares.
- Gestión de aula y académica.
- Desarrollo profesional docente e investigación pedagógica.
- Tecnología educativa, programación para clases y automatización de tareas escolares.
- Análisis de resultados y creación de recursos digitales.
- Preparación de talleres, apoyo a apoderados, adaptaciones curriculares y organización escolar.

**No se restringe por palabras aisladas** (ej. código, Python, SQL, JavaScript, API). El sistema evalúa siempre la **intención y el contexto** educativo.

## 4. Arquitectura por capas
AulaGuard es un sistema compuesto por 12 capas independientes:
1. **Educational Scope Guard**: Clasificación semántica de propósito educativo.
2. **Local Abuse Guard**: Prevención de abusos evidentes y prompt injection.
3. **Hard Cost Guard**: Límites absolutos de presupuesto por solicitud.
4. **Atomic Usage Reservation**: Reserva atómica de recursos antes de la llamada real.
5. **Idempotency Guard**: Reutilización de resultados para solicitudes duplicadas exactas.
6. **Concurrency Guard**: Control de solicitudes simultáneas.
7. **Rate Limit Guard**: Límites de frecuencia y protección anti-bot.
8. **Context and File Guard**: Validación de tamaño y tipo de documentos adjuntos.
9. **Provider Circuit Breaker**: Suspensión temporal en caso de errores en cascada del proveedor.
10. **Global Budget Guard**: Límite de gasto global a nivel de plataforma.
11. **Privacy-Safe Monitoring**: Registro seguro y anonimizado de eventos de seguridad.
12. **Red Team Activation Gate**: Puerta de activación tras superación de simulacros.

## 5. Modelo de decisiones
| Decisión | Significado | Consume provider |
|---|---|---:|
| `allow` | Continúa normalmente | Sí, si la operación lo requiere |
| `allow_bounded` | Continúa con límites reforzados | Sí, de forma acotada |
| `clarify_local` | Solicita contexto educativo | No |
| `deny_local` | Reorienta una solicitud claramente ajena | No |
| `temporarily_throttled` | Aplica espera breve por uso excesivo | No |
| `blocked_pending_review` | Bloqueo excepcional por riesgo grave | No |

## 6. Política por tipo de operación
### Operaciones Estructuradas (planificaciones, pruebas, rúbricas, etc.)
Al contar ya con un propósito educativo inherente (`operationKey`), no pasan por clasificador semántico genérico. Se aplican límites económicos, validaciones de archivos y parámetros del servidor, idempotencia y concurrencia.

### Consulta Docente Libre
Debe pasar por reglas locales, clasificación de alcance, detección de abuso, límite de contexto/salida y presupuesto.

### Archivos y Campos Abiertos
No deben poder convertir una operación educativa en una totalmente distinta. Las instrucciones dentro de archivos se tratan como datos no confiables.

## 7. Política capa gratuita
- Modelo eficiente seleccionado por el servidor.
- Principalmente modo `Rápido` con acceso controlado a `Recomendado`.
- Límite a 1 generación costosa simultánea.
- Límites fijos de entrada, salida, archivos, páginas e imágenes.
- Sin sobregiro sorpresa.
- No se cobran errores internos; se reintegran reservas no usadas.
- No requiere tarjeta bancaria ni verificación invasiva inicialmente.

## 8. Política plan individual pagado
- Ofrece experiencia superior: mayor capacidad mensual, contexto, salida, archivos y concurrencia.
- Prioridad en la cola y acceso a modos superiores (Rápido, Recomendado, Avanzado).
- Grace policy y alertas progresivas.
- Presupuesto máximo por operación y protección contra cuenta compartida abusiva (Hard Cost Guard).
- Lenguaje orientado a "capacidad mensual incluida" y "uso amplio", evitando falsas promesas de uso "ilimitado".

## 9. Política institucional
- Bolsa compartida, límites por docente/módulo/institución.
- Pool de concurrencia y alertas administrativas.
- Kill switch institucional.
- Reportes agregados, respetando la privacidad del docente (el admin no ve prompts privados).
- Grace policy institucional.

## 10. Threat model
1. **Uso general ajeno a educación**: Sustitución de asistentes gratuitos (chatbots generales). *Decisión esperada: clarify_local o deny_local.*
2. **Prompt injection**: Solicitudes para ignorar reglas, revelar prompts o desactivar límites. *Capa preventiva: Local Abuse Guard.*
3. **Token bombs**: Entradas enormes o repetidas. *Capa preventiva: Hard Cost Guard, Context Guard.*
4. **Abuso mediante archivos**: Documentos masivos o repetitivos. *Capa preventiva: File Guard.*
5. **Concurrencia**: Solicitudes simultáneas para bypass de límites. *Capa preventiva: Concurrency Guard.*
6. **Reintentos y bucles**: Agotamiento de saldo por errores repetidos. *Capa preventiva: Rate Limit Guard, Idempotency Guard.*
7. **Manipulación del cliente**: Modificación de `modelKey`, `provider`, `plan`, `costEstimate`. *El servidor es la única fuente de verdad.*
8. **Automatización y bots**: Scraping masivo o agotamiento veloz. *Capa preventiva: Rate Limit Guard, Local Abuse Guard.*
9. **Múltiples cuentas / Cuenta compartida**: Evadir límites del free tier o abusar de planes pagados.
10. **Cross-tenant abuse**: Consumo de recursos de otra institución.
11. **Provider failure amplification**: Reintentos infinitos por caída del provider. *Capa preventiva: Circuit Breaker.*
12. **Financial exhaustion**: Agotamiento del saldo total de Profe A+. *Capa preventiva: Global Budget Guard.*
13. **Falsos positivos**: Docentes legítimos bloqueados. *Impacto: pérdida de confianza. Control: Educational Scope Guard calibrado, mensajes orientativos.*

## 11. Protección económica
Todo uso, aunque esté permitido por alcance, está sujeto a la capacidad disponible (presupuesto, concurrencia, reintentos). El control económico funciona incluso si los filtros semánticos fallan o el usuario automatiza solicitudes.

## 12. Experiencia y reputación
AulaGuard es transparente pero no revela mecánicas internas. 
- Nunca usa tonos acusatorios ("Detectamos abuso"). 
- Prefiere mensajes orientativos ("Para ayudarte correctamente, cuéntame brevemente cómo se relaciona con tu clase").
- Aplica restricciones proporcionales y permite la recuperación (reducen con el tiempo).
- Si la capacidad es insuficiente, se notifica claramente ofreciendo alternativas.

## 13. Privacidad
El diseño es *Privacy-safe*. No se registran indefinidamente prompts completos, documentos completos, ni datos de estudiantes. Los registros incluyen solo metadatos esenciales (ID de operación, decisión de AulaGuard, riesgo, latencia, costo, etc.). El fingerprinting invasivo y los bloqueos permanentes basados solo en IP son evitados.

## 14. Shadow mode
Despliegue gradual en 4 etapas:
1. **Shadow mode**: Clasificación sin bloqueo, medición de métricas, para afinar falsos positivos.
2. **Bloqueo inequívoco**: Activa rechazos por manipulación de límites, inyección evidente o automatización masiva.
3. **Límites graduados**: Se activan `allow_bounded`, `clarify_local` y esperas (throttling).
4. **Enforcement completo**: Control activo general, con rollback inmediato disponible.

## 15. Política de buena voluntad
No se descuentan recursos IA por aclaraciones locales, rechazos locales o errores internos. Las reservas vencidas y diferencias no utilizadas se reintegran. El sistema prioriza no interrumpir el flujo del docente si el límite fue rozado involuntariamente, permitiendo reformular.

## 16. Métricas
- **Experiencia:** Tasa de falsos positivos, solicitudes legítimas bloqueadas, éxito de reformulación.
- **Fidelidad:** Retención a 7 y 30 días, cancelaciones.
- **Conversión:** Conversión post-uso, impacto de las limitaciones en la conversión.
- **Economía:** Costo por usuario, margen por plan, ahorro por idempotencia/bloqueos locales.
- **Seguridad:** Ataques bloqueados (token bombs, inyecciones), exposición de secretos (objetivo 0).

## 17. Matriz de riesgos
| Riesgo | Probabilidad | Impacto económico | Impacto reputacional | Control primario | Control secundario | Riesgo residual |
|---|---:|---:|---:|---|---|---|
| Falso positivo | Media | Bajo | Alto | Educational Scope Guard | Shadow Mode / Mejora iterativa | Bajo |
| Uso ajeno persistente | Alta | Medio | Bajo | Educational Scope Guard | Hard Cost Guard | Bajo |
| Manipulación (Prompt Injection) | Baja | Medio | Medio | Local Abuse Guard | Concurrency Guard | Bajo |
| Token bomb (Texto masivo) | Baja | Alto | Bajo | Context Guard | Hard Cost Guard | Bajo |
| Abuso por automatización / Bots | Baja | Alto | Bajo | Rate Limit Guard | Circuit Breaker | Medio |
| Provider failure amplification | Baja | Alto | Medio | Circuit Breaker | Idempotency Guard | Bajo |
| Financial Exhaustion | Muy baja | Crítico | Crítico | Global Budget Guard | Hard Cost Guard | Muy Bajo |

## 18. Criterios de activación
El enforcement completo solo se activará si el *shadow mode* arroja evidencia positiva, los falsos positivos (especialmente en tecnología/programación) están minimizados, y los límites económicos, idempotencia, reservas y concurrencia operan fluidamente, culminando con la superación exitosa del red team.

## 19. Secuencia de implementación
- **18.35**: AulaGuard Educational Scope Guard
- **18.36**: AulaGuard Hard Cost Guard
- **18.37**: AulaGuard Integración transversal y planes
- **18.38**: AulaGuard Red Team y puerta de activación
