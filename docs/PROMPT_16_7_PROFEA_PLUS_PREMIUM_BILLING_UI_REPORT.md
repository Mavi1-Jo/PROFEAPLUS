# PROMPT 16.7 — PROFEA+ Premium Billing UI

## 1. Objetivo
Rediseñar visualmente la sección de Billing / Plan PROFEA+ para que transmita el valor premium y conectado del ecosistema docente, pausando temporalmente la activación de MercadoPago real para priorizar la experiencia y comunicación de la propuesta de valor.

## 2. Alcance
- `src/app/app/billing/page.tsx`: Se reescribió la página completa con un diseño estructurado en secciones.
- `src/components/subscription/profea-plus-module-flow.tsx`: Nuevo componente visual mostrando la interconexión entre módulos del sistema.
- `src/components/subscription/profea-plus-benefits-grid.tsx`: Nuevo componente con el detalle visual de las 6 características clave.
- `src/components/subscription/profea-plus-faq.tsx`: Componente acordeón ligero para resolver dudas principales de los docentes.

## 3. Hero PROFEA+
- Mensaje claro: "Un solo plan para organizar, crear y conectar tu trabajo docente".
- Precio visible: USD 22/mes.
- CTA seguro: Se mantiene el botón de `ProfeaPlusPlanCard` ("Activación próximamente" o "Probar suscripción STAGING" según flag).
- Badges claros sobre "Sin créditos ni recargas" y "IA con uso justo".

## 4. Beneficios destacados
Se implementó una grilla de 6 beneficios, ilustrando cómo PROFEA+ ayuda en cada etapa del proceso docente, desde la planificación conectada hasta las exportaciones simples de los resultados listos para aula.

## 5. Interconexión entre módulos
El componente `ProfeaPlusModuleFlow` ilustra que una planificación no es un elemento aislado, sino el inicio de una cascada que abarca:
Documentos → Planificación → Materiales → Pruebas → Evaluación → Reportes.

## 6. Antes vs con PROFEA+
Se creó un comparativo visual de dolor/solución, donde se contrastan el "Trabajo manual disperso" frente al "Ecosistema conectado" que representa PROFEA+.

## 7. Uso justo de IA
Se documentó explícitamente y sin lenguaje técnico (ni menciones a "créditos" o "tokens") que el ecosistema cuenta con un modelo sustentable de uso justo, priorizando las operaciones simples cuando los límites intensivos se alcanzan.

## 8. FAQ
- **¿Usa créditos?**: No.
- **¿Reemplaza al docente?**: No.
- **¿Puedo reutilizar materiales?**: Sí.
- **¿Cuándo estará disponible?**: Cuando termine la migración segura.

## 9. QA visual
- El diseño respeta el espaciado y estilos visuales limpios, sobrios y modernos de Tailwind.
- Soporte mobile 100% nativo mediante breakpoints de Tailwind (`md:`, etc.).
- Sin referencias desactualizadas a "Avanza", "Aula" o "Potencia".

## 10. Qué NO se tocó
- MercadoPago Productivo (tokens, webhooks, checkouts).
- Planificación base de Supabase y esquemas de base de datos.
- Archivos `.env.local`.

## 11. Validaciones
- `npm run lint` - Aprobado
- `npx tsc --noEmit` - Aprobado
- `npm run build` - Aprobado

## 12. Seguridad
- Sin exposición de API keys, endpoints expuestos, ni variables reveladas.

## 13. Riesgos pendientes
Ninguno desde el punto de vista del rediseño UI. Sigue pendiente la activación del flujo de pago con el SDK de MercadoPago Suscripciones en el futuro.

## 14. Próximo paso recomendado
Cuando el equipo decida retomar la integración comercial real, habilitar las credenciales en Vercel Preview para probar la Suscripción STAGING y los webhooks mediante la tarjeta de prueba sandbox.
