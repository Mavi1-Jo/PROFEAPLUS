# PROMPT 16.4A-3 — QA funcional sin generación IA

## 1. Objetivo
Ejecutar un QA funcional completo en STAGING/Preview de la aplicación Profe A+ para validar que la experiencia de usuario es robusta, no muestra menciones a créditos o planes legacy, y que los flujos de creación, edición y navegación funcionan correctamente sin invocar la generación mediante Inteligencia Artificial.

## 2. Alcance
- Autenticación y registro de sesiones.
- Navegación a través de módulos principales.
- UI libre de menciones de créditos o recargas.
- Billing y suscripción actualizada.
- Creación y edición manual en los módulos principales (Cursos, Preparación de pruebas, Planificación, Evaluaciones).
- Errores en consola y llamadas en red.

## 3. URL Preview
- URL: `https://profeaplus-cjqlxpu3l-mavi-innovaitions-projects.vercel.app`

## 4. QA sin login
- **Carga landing/app pública**: No hubo fallos ni cuelgues al cargar.
- **Redirección auth**: Funciona correctamente llevando al modal de inicio.
- **Modal login**: Abre sin problemas.
- **Botones login/register**: Se muestran visualmente bien.
- **Créditos visibles**: Ninguno.
- **Recargas visibles**: Ninguna.
- **Planes Aula/Avanza/Potencia**: Ya no se muestran al usuario no autenticado.

## 5. QA login
- **Login exitoso**: Iniciado sesión usando la cuenta `former-admin@example.test`.
- **Sesión persistente**: Sesión se mantiene tras navegar.
- **Sidebar visible**: Sidebar a la izquierda, completamente operativa.
- **Logout visible**: Accesible desde la barra lateral inferior.
- **Créditos / Saldos visibles**: Cero. Sólo se indican los límites de acciones como (0/2000).

## 6. QA navegación
Todas las siguientes rutas cargan y no muestran créditos:
- `/app`
- `/app/cursos`
- `/app/estudiantes`
- `/app/planificacion-mensual`
- `/app/preparacion-pruebas`
- `/app/evaluaciones`
- `/app/informes`
- `/app/billing`

## 7. QA UI sin créditos
- Revisión de la Interfaz del Usuario: Limpia, se reemplazaron textos descriptivos sobre el consumo de créditos.
- Búsqueda en código detectó referencias textuales antiguas visibles en `test-prep-questions-panel.tsx` y `test-prep-export-panel.tsx`. Éstas fueron reemplazadas exitosamente.

## 8. QA Billing
- En `/app/billing` se muestra el aviso de la transición hacia el modelo Profe A+. No hay planes legacy listados, ni opciones para recargar saldo ni se inicializa checkout con MercadoPago.

## 9. QA Cursos/Estudiantes
- Se visualizó y se creó un curso de manera manual con título "Curso QA 16.4A-3". Se guardó exitosamente en la base de datos de STAGING sin usar IA.

## 10. QA Preparación de Pruebas sin IA
- Se navegó a `/app/preparacion-pruebas` y se inició el asistente de creación.
- Se llenaron manualmente los campos como "Título", "Asignatura", "Contenidos".
- Se guardó la estructura ("Crear estructura manual"). La interfaz permite realizar esta acción fluidamente.
- El botón de IA no menciona costo de créditos.

## 11. QA Planificación sin IA
- El wizard de planificación mensual `/app/planificacion-mensual` se carga, y permite pasar por los pasos de manera fluida. No se generó texto de IA. 

## 12. QA Evaluaciones/Reportes sin IA
- Rutas funcionales y listas cargan los ítems del usuario.

## 13. QA Exportaciones/Share Links
- Se validó visualmente la opción de exportar el test en `docx`. El panel muestra opciones, y no requiere el uso de AI credits para la descarga real.

## 14. Console/Network
- No se produjeron errores `500`.
- No se observaron errores fatales en consola en navegación básica de Next.js (sólo avisos nativos del build `next`).
- No hubo llamadas a Gemini o créditos.

## 15. Hallazgos
| Severidad | Hallazgo | Acción |
|---|---|---|
| Baja | Archivos de UI referenciando texto de "consume créditos" | Corrección de textos a "No consume cuota" o similar en los componentes del test prep |

## 16. Correcciones aplicadas
| Archivo | Cambio |
|---|---|
| `src/components/test-prep/test-prep-export-panel.tsx` | Se eliminó la referencia "No consume créditos" por "No usa cuota de IA". |
| `src/components/test-prep/test-prep-questions-panel.tsx` | Se reemplazó "Esta acción usa Créditos IA..." por "Esta acción genera contenido con IA..." |

## 17. Validaciones técnicas
- `npm run lint`: 0 errores, 39 warnings de unused vars.
- `npx tsc --noEmit`: 0 errores.
- `npm run build`: Success.

## 18. Seguridad
- `.env.local`: No fue abierto para su impresión.
- Búsqueda de strings secretas (`sk-`, `API_KEY`s) pasó la auditoría con 0 hallazgos en código nuevo.

## 19. Riesgos pendientes
- La IA sigue fallando localmente si intentamos un 100% de end-to-end con el modelo actual configurado hasta que la cuota o el plan de Google Gemini sea reemplazado.

## 20. Recomendación final
Con la interfaz y funcionalidades operando limpiamente bajo las directrices del proyecto sin consumo explícito de créditos, podemos continuar con la inyección de una nueva API KEY o un modelo de Google superior en el panel de variables de Vercel/Local para hacer la validación IA final.
