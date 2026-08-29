# Next.js y TypeScript — Profe A+

Aplicar a `src/**/*.ts`, `src/**/*.tsx`, `tests/**/*.ts` y configuración TypeScript/Next.

- Mantener TypeScript strict; no usar `any`, `@ts-ignore` ni casts inseguros para ocultar errores.
- Preferir Server Actions y utilidades server-only según patrones existentes.
- Nunca importar secretos o service role en componentes cliente.
- Validar inputs server-side con esquemas existentes o Zod.
- Mantener errores públicos seguros y sin nombres de proveedor/infraestructura.
- Respetar App Router, React 19 y convenciones existentes.
- Añadir o actualizar tests focales cuando cambie comportamiento.
- No cambiar dependencias salvo necesidad explícita y aprobada.
