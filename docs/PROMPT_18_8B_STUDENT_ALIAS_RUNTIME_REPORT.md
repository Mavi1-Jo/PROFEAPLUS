# PROMPT 18.8B — Student Identity Firewall runtime-only

## 1. Objetivo
Crear la base técnica (librería *runtime-only*) para generar alias seguros de estudiantes. Este módulo permite aislar la identidad real de un estudiante, evitando que se envíe como contexto a la inteligencia artificial, pero permitiendo a Profe A+ enmascarar y desenmascarar los datos dinámicamente en memoria.

## 2. Alcance
- Creación de una librería pura en TypeScript (`src/lib/student-privacy/student-alias.ts`).
- Creación de test runner mínimo usando `tsx` (`src/lib/student-privacy/student-alias.test.ts`).
- Tipado TypeScript estricto.
- Sin alterar server actions, UI actual, base de datos (Supabase remoto/migraciones) o infraestructura comercial.

## 3. Archivos creados
- `src/lib/student-privacy/student-alias.ts`: Archivo base con tipos, y lógicas determinísticas para alias.
- `src/lib/student-privacy/student-alias.test.ts`: Pruebas de verificación de la lógica (ejecutadas localmente con `npx tsx`).
- `docs/PROMPT_18_8B_STUDENT_ALIAS_RUNTIME_REPORT.md`: Este documento de registro.

## 4. Archivos modificados
- `docs/CURRENT_PROJECT_STATUS.md`: Se registró el hito.

## 5. API creada
| Función/tipo | Propósito |
|---|---|
| `StudentAliasInput` | Forma de entrada base (IDs internos, nombres, curso). |
| `StudentAliasMap` | Objeto de mapping seguro devuelto; expone los diccionarios necesarios. |
| `normalizeCourseLabel` | Extrae etiquetas seguras cortas de strings sucios (Ej: "4° Básico B" → "4B"). Si falla o es ambiguo, usa "Curso". |
| `createStudentAlias` | Formatea el string final concatenando prefix, course y el padding del index. |
| `buildStudentAliasMap` | Recibe la lista completa de alumnos de un request. Genera el diccionario. Ordena internamente por `studentId` logrando un alias determinístico sin influencias del nombre de usuario. |
| `stripTeacherOnlyFieldsForAi`| Borra tajantemente toda referencia a `teacherDisplayName` y `studentId` preparando el array mínimo para inyectar en Gemini. |

## 6. Ejemplos de uso
```ts
const aliasMap = buildStudentAliasMap([
  {
    studentId: "student-demo-2",
    displayName: "Estudiante Demo Dos",
    courseName: "4° Básico B",
  },
  {
    studentId: "student-demo-1",
    displayName: "Estudiante Demo Uno RUT 11.22",
    courseName: "4° Básico B",
  },
])

aliasMap.toAiSafeAliases()
// ["Estudiante 4B-001", "Estudiante 4B-002"]

// Para reemplazar en el resultado
aliasMap.getStudentIdByAlias("Estudiante 4B-001") // "student-demo-1"
```

## 7. Qué datos ve el profesor
El docente continúa visualizando el **nombre real y completo** que ingresó en su lista, ya que la UI se renderiza empleando los IDs reales u objetos recuperados directo de la BD, mapeados desde la IA con el resultado del *student alias firewall*. 

## 8. Qué datos recibe la IA
La IA solo recibe el array sanitizado `toAiSafeAliases()` o en forma de diccionario mínimo tras pasarlo por `stripTeacherOnlyFieldsForAi`. Carece de nombre, RUT, apoderados o correos electrónicos, usando exclusivamente `Estudiante 4B-001`.

## 9. Cómo se evita confusión docente
A futuro, si se muestra explícitamente en la plataforma, será con un mensaje amigable: `"Profe A+ utilizará un nombre en clave protegido para preservar el anonimato del estudiante (Ej: Estudiante 4B-001)."` Las herramientas nunca exponen que "un archivo falló por nombre inválido". 

## 10. Por qué no requiere migraciones
Porque todo el flujo de generación del alias se calcula de manera idempotente (determinístico sobre el UUID de la base de datos). Al no persistirlo, si ocurre una filtración de datos de Profe A+, la asociación no existe guardada como columna en Postgres, cortando de raíz cualquier vector de ataque retrospectivo masivo.

## 11. Qué NO se integró todavía
- Server Actions como `report.ts` o `reinforcement.ts`.
- Las UI de reportes y de preparación de correos/mensajes.
- Los módulos de `monthly-planning` (Planificación Mensual).
- Identificadores regex dinámicos en los prompts de IA.

## 12. Pruebas/verificación
Se configuró y corrió `src/lib/student-privacy/student-alias.test.ts`. 
- **Tests ejecutados**:
  1. `normalizeCourseLabel` (extrae `4B` de "4° Básico B", "4 básico b").
  2. `createStudentAlias` (padding de index).
  3. `buildStudentAliasMap` (ordena previsiblemente por ID, preservando el mapping bidireccional).
  4. `stripTeacherOnlyFieldsForAi` (confirma la erradicación de referencias al `teacherDisplayName` y de la PK interna).
- **Cobertura**: Las pure functions están estables. La verificación de tipo es automática vía compilación TSC de Next.js (`npm run build`).

## 13. Riesgos pendientes
El reto real vendrá al parsear los strings que retorna la IA. Dado que Gemini a veces "alucina" inventando nombres similares, o podría retornar variaciones como "El estudiante 4B-1...", la función de traducción inversa deberá utilizar expresiones regulares resilientes para capturar `Estudiante 4B-001` eficientemente, lo cual será tarea de los siguientes prompts de integración.

## 14. Próximo paso recomendado
Dado que la base de anonimización ya opera adecuadamente, el próximo paso recomendado es el **PROMPT 18.8C — Crear AI Safe Payload builder** o su equivalente **18.8D**, en donde esta nueva librería se integraría de manera quirúrgica en un módulo real de pruebas (ej: `students/report` o `reinforcement`), para medir cómo la IA interpreta alias en casos de uso concretos de redacción.
