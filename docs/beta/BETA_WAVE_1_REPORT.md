# PROFE A+ — INFORME DE PREPARACIÓN DE BETA WAVE 1 (CONTROLLED VALIDATION READINESS)

**Fecha:** 2026-09-23  
**Estado:** `STATUS=PREPARED_NOT_EXECUTED`  
**Estado Operativo:** `BETA_WAVE_1_STATUS=NOT_STARTED`  
**Entorno de Staging:** Certificado y Activo (`https://profeaplus-fbniwfd9j-mavi-innovaitions-projects.vercel.app`)  
**Commit Certificado de Producto:** `43fc21abbe4e0fa439a615f17090ec72cd74a0ce`  
**Aislamiento de Producción:** Total (`PRODUCTION_TOUCH_POLICY=DENY_ALL`)  
**Participantes Evaluados Físicamente:** 0 (`BETA_PARTICIPANTS=0`, `REAL_TEACHERS_USED=false`)  
**Reclutamiento Docente:** `READY_FOR_BETA_RECRUITMENT=true`  
**Revisión de Hallazgos:** `READY_FOR_FINDINGS_REVIEW=false` (Pendiente de ejecución real)  
**Pre-Producción:** `READY_FOR_PREPRODUCTION=false`  
**Producción:** `READY_FOR_PRODUCTION=false`  

---

## 1. DECLARACIÓN DE GOBERNANZA E INTEGRIDAD DE EVIDENCIA

> **DIRECTRIZ OBLIGATORIA DE GOBERNANZA:**  
> Los agentes automatizados de IA nunca deben sintetizar, simular o autogenerar resultados de pruebas de usabilidad humana ni feedback de mercado.  
> Los resultados de una beta con usuarios reales exigen indispensablemente **evidencia proporcionada físicamente por personas** (transcripciones, formularios completados, notas de facilitación, telemetría verificable).  
> Cualquier resultado que no cuente con evidencia física comprobable queda invalidado y debe reportarse como `NOT_MEASURED`.

---

## 2. ESTADO REAL DE PREPARACIÓN TÉCNICA

La infraestructura técnica de Staging v2 se encuentra completamente preparada, validada y certificada:

1. **Entorno Staging Activo:**
   * Despliegue en Vercel Preview verificado con HTTP 200 en todas las rutas core.
   * Supabase Staging (`jbwbmdvuqxiladqdtjcq`) con 90/90 migraciones aplicadas.
   * Boundary SSR en `/app/cursos` reparado y validado en suite Playwright.
   * Vercel Protection Bypass rotado y activo.
2. **Cuentas de Acceso Beta Provisionadas:**
   * Cuentas creadas físicamente en Supabase Staging Auth:
     - `beta.teacher.t01@profeaplus.test`
     - `beta.teacher.t02@profeaplus.test`
     - `beta.teacher.t03@profeaplus.test`
     - `beta.teacher.t04@profeaplus.test`
   * **Estado de Asignación Humana:** `BETA_ACCOUNTS_ASSIGNED_TO_REAL_HUMANS=0`. Estas cuentas constituyen slots técnicos de acceso para cuando el owner convoque a los participantes reales.
3. **Flujo de Acceso Seguro Validado (Credential Delivery Ready):**
   * `BETA_ACCOUNT_CREDENTIAL_DELIVERY_READY=true`.
   * `BETA_SECURE_ACCESS_WORKFLOW=PASS`.
   * **Evaluación Técnica de Opciones:**
     - **Opción A (One-Time Recovery / Magic Link):** Evaluada técnicamente. En el proyecto Supabase Staging (`jbwbmdvuqxiladqdtjcq`), la configuración de Auth en dashboard redirige por defecto a `http://localhost:3000` al no estar incluida la URL de preview de Vercel en la whitelist de Redirect URLs del panel de control.
     - **Opción B (Contraseñas Temporales Fuertes Bajo Demanda vía Supabase Admin API):** Implementada y validada integralmente mediante suite automatizada Playwright en el slot técnico `T04`. Demostró generación en memoria, navegación a `/login`, autenticación exitosa, llegada a `/app`, cierre de sesión e invalidación/rotación inmediata de la credencial sin persistencia de secretos en disco ni en Git.

---

## 3. PROTOCOLO Y RECURSOS METODOLÓGICOS PREPARADOS

Se preservan intactas las herramientas metodológicas para operar la Ola 1 tan pronto como se coordinen las sesiones:

* **Objetivo de Muestra:** 3 a 5 docentes reales con diversidad de ciclo escolar (Básica y Media) y disciplinas.
* **Modelo de Acceso:** `BETA_ACCESS_MODEL=INVITE_ONLY` (Cerrado, individual, sin registro público).
* **Política de Datos Estricta:** Uso exclusivo de datos sintéticos (`REAL_STUDENT_PII_ALLOWED=false`, `REAL_TEACHERS_ALLOWED=true`).
* **Matriz de 12 Tareas Core:**
  1. Primera impresión del Dashboard.
  2. Creación / exploración de curso sintético.
  3. Gestión de estudiantes (manual y plantilla CSV).
  4. Planificación curricular y unidades.
  5. Diseño de instrumento de evaluación y rúbrica.
  6. Libro de notas e importación de calificaciones.
  7. Alertas tempranas multi-factor (no estigmatizantes).
  8. Centro de Evidencias (portafolio docente).
  9. Borrador de comunicaciones a apoderados con guardrail docente.
  10. Calendario e hitos con exportación ICS.
  11. Exploración del Centro de Automatizaciones (29 plantillas).
  12. Creación de regla personalizada en Flow Builder (lienzo secuencial accesible).
* **Escala de Asistencia Docente:** Niveles 0 (autonomía total) a 4 (guiado).
* **Cuestionarios:** Plantillas de preguntas de percepción, ahorro de tiempo no inducido, expectativa de precio espontánea y escala NPS en [`docs/beta/BETA_WAVE_1_FEEDBACK.md`](file:///C:\Users\<developer>/Desktop/PROFEAPLUS/PROFEAPLUS/docs/beta/BETA_WAVE_1_FEEDBACK.md).
* **Esquema de Hallazgos:** Estructura JSON para catalogación objetiva en [`docs/beta/BETA_WAVE_1_FINDINGS.json`](file:///C:\Users\<developer>/Desktop/PROFEAPLUS/PROFEAPLUS/docs/beta/BETA_WAVE_1_FINDINGS.json).

---

## 4. INSTRUCCIONES DE ACCESO BETA PARA EL OWNER

Para habilitar a cada docente en su sesión observada, el owner debe seguir este procedimiento seguro y estrictamente confidencial:

1. **Elegir slot técnico:** Seleccionar uno de los 4 slots técnicos disponibles (`T01`, `T02`, `T03` o `T04`).
2. **Generar acceso temporal bajo demanda:** Ejecutar el helper local seguro (sin almacenamiento en disco ni Git):
   ```bash
   node scripts/generate-beta-access.mjs T01
   ```
   Esto asigna una contraseña temporal aleatoria en Supabase Staging Auth.
3. **Entregar privadamente:** Proveer la URL (`https://profeaplus-fbniwfd9j-mavi-innovaitions-projects.vercel.app/login`), el email del slot (`beta.teacher.t01@profeaplus.test`) y la contraseña temporal al docente a través de un canal privado (mensaje directo o presencial).
4. **Confirmar ingreso:** Verificar que el docente inicie sesión y alcance `/app` de forma efectiva.
5. **Registrar solo identificador anónimo:** En la plantilla de recolección ([`docs/beta/BETA_WAVE_1_FEEDBACK.md`](file:///C:\Users\<developer>/Desktop/PROFEAPLUS/PROFEAPLUS/docs/beta/BETA_WAVE_1_FEEDBACK.md)), anotar únicamente el ID `T01` (o correspondiente); nunca registrar nombres reales, colegios, correos personales ni teléfonos.
6. **Vigilar política de privacidad de alumnos:** Recordar y supervisar que no se ingrese RUN/RUT ni nombres de estudiantes reales (utilizar únicamente cursos y estudiantes sintéticos).
7. **Revocar acceso al finalizar:** Concluida la sesión de prueba observada, invalidar y rotar inmediatamente la credencial ejecutando:
   ```bash
   node scripts/generate-beta-access.mjs --revoke T01
   ```

---

## 5. MATRIZ DE RECLAMACIONES DE MERCADO (GUARDRAILS)

En cumplimiento estricto de las reglas del proyecto, se certifica que:

* `WILLINGNESS_TO_PAY_VALIDATED=false`
* `10_HOURS_WEEKLY_SAVED_VALIDATED=false`
* `NPS_GT_60_VALIDATED=false`
* `RETENTION_GT_90_VALIDATED=false`
* `B2B_VIABILITY_VALIDATED=false`
* `LATAM_LEADERSHIP_VALIDATED=false`
* `BETA_MARKET_EVIDENCE_COLLECTED=false`

Ninguna afirmación de mercado puede ser dada por válida sin la ejecución física documentada de las pruebas con usuarios humanos reales.

---

## 6. AUDITORÍA DE SEGURIDAD Y PII EN DOCUMENTOS

* `BETA_DOC_SECRET_SCAN=PASS` (0 contraseñas, 0 tokens de bypass, 0 service role keys en documentos).
* `REAL_PII_IN_BETA_DOCS=0` (0 nombres reales, 0 correos personales, 0 RUN/RUT de estudiantes).
* `PRODUCTION_TOUCH_POLICY=DENY_ALL`
* `PRODUCTION_DATABASE_TOUCHED=false`
* `PRODUCTION_DEPLOYMENT_PERFORMED=false`

---

## 7. PRÓXIMOS PASOS AUTORIZADOS

1. **Reclutamiento de Participantes (`READY_FOR_BETA_RECRUITMENT=true`):**
   - El owner puede invitar a los 3 a 5 docentes reales para agendar las sesiones observadas.
2. **Entrega de Credenciales Segura:**
   - Utilizar el helper `node scripts/generate-beta-access.mjs <slot>` para habilitar cada sesión bajo demanda.
3. **Ejecución Observada:**
   - Durante las sesiones reales, registrar los datos directamente en [`docs/beta/BETA_WAVE_1_FEEDBACK.md`](file:///C:\Users\<developer>/Desktop/PROFEAPLUS/PROFEAPLUS/docs/beta/BETA_WAVE_1_FEEDBACK.md).
4. **Cierre de Fase:**
   - Pre-Producción y Producción permanecen **estrictamente bloqueadas** (`READY_FOR_PREPRODUCTION=false`, `READY_FOR_PRODUCTION=false`) hasta que se complete la recolección física de feedback.
