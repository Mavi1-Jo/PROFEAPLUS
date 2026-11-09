# PROFE A+ — CONTRATO DE ENTORNOS

> Este documento explica cómo tratar variables y entornos.
> No contiene valores secretos.
> `.env.example` sigue siendo la lista canónica de claves versionadas.

## 1. Principio básico

Nunca copiar secretos desde chats, documentos de auditoría, screenshots, logs, commits o archivos históricos.

Los valores deben entregarse por un canal seguro aprobado por el propietario.

## 2. Archivos

### `.env.example`
Archivo versionado que define el contrato base.

### `.env.local`
Archivo local del desarrollador. No debe trackearse.

PowerShell:

```powershell
Copy-Item .env.example .env.local
```

Unix:

```bash
cp .env.example .env.local
```

## 3. Variables físicamente relevantes para el runtime

### Supabase

`NEXT_PUBLIC_SUPABASE_URL`
- pública;
- debe apuntar al entorno correcto;
- Staging certificado: proyecto `jbwb***jcq`.

`NEXT_PUBLIC_SUPABASE_ANON_KEY`
- clave pública/cliente;
- no sustituye RLS.

`SUPABASE_SERVICE_ROLE_KEY`
- **SECRETA**;
- server-side;
- nunca exponer al navegador ni commitear.

### Aplicación / origen

`APP_URL`
- origen canónico server-side cuando aplique.

`NEXT_PUBLIC_SITE_URL`
- origen público cuando sea requerido.

`APP_ENV`
- etiqueta de entorno usada por código cuando corresponda.

`NEXT_PUBLIC_APP_ENV`
- variante pública de etiqueta de entorno.

`APP_ENV` y `NEXT_PUBLIC_APP_ENV` fueron detectadas en source aunque no estaban documentadas en `.env.example` durante la auditoría.

### Base de datos

`DATABASE_URL`
- **SECRETA**;
- no imprimir;
- puede estar feature-gated;
- no usar una URL Production para desarrollo ordinario.

### AI / providers

`GEMINI_API_KEY`
- **SECRETA**.

`GOOGLE_API_KEY`
- **SECRETA**;
- detectada como fallback/compatibilidad.

`AI_GATEWAY_API_KEY`
- **SECRETA**;
- fallback opcional cuando la arquitectura lo permita.

`VERCEL_AI_GATEWAY_API_KEY`
- **SECRETA**;
- puede ser administrada por plataforma.

`VERCEL_AI_GATEWAY_BASE_URL`
- configuración del Gateway.

`VERCEL_OIDC_TOKEN`
- **SECRETO / efímero / administrado por Vercel**;
- no persistir manualmente.

La configuración certificada para Preview usa OIDC.

### MercadoPago

`MP_ACCESS_TOKEN`
- **SECRETO**;
- no usar credenciales Production para pruebas no autorizadas.

`MP_WEBHOOK_SECRET`
- **SECRETO**;
- nunca imprimir.

## 4. Variables administradas por plataforma

Detectadas durante la auditoría:
- `VERCEL_AI_GATEWAY_API_KEY`
- `VERCEL_AI_GATEWAY_BASE_URL`
- `VERCEL_OIDC_TOKEN`

Antes de agregarlas a `.env.local`, comprobar si realmente son necesarias para ejecución local.

## 5. Variables usadas en source pero ausentes de `.env.example`

La auditoría de handoff detectó:
- `AI_GATEWAY_API_KEY`
- `APP_ENV`
- `GOOGLE_API_KEY`
- `NEXT_PUBLIC_APP_ENV`
- `VERCEL_AI_GATEWAY_API_KEY`
- `VERCEL_AI_GATEWAY_BASE_URL`
- `VERCEL_OIDC_TOKEN`

Esto es **deuda documental**, no autorización para agregar valores ni cambiar comportamiento.

Recomendación futura: documentar en `.env.example` sólo las claves que el desarrollador realmente deba configurar, distinguiendo:
- required;
- optional;
- platform-managed;
- local-only;
- Preview/Staging;
- Production-only.

## 6. Staging certificado

Supabase:
- nombre: `profeaplus-staging-clean-20260714`
- ref enmascarado: `jbwb***jcq`

Vercel:
- proyecto: `profeaplus`
- Preview conectado a ese Staging.

Antes de una operación remota, validar el proyecto real; no confiar sólo en un nombre de `.env`.

## 7. Production

Production está fuera del alcance de esta entrega.

No proporcionar credenciales Production salvo autorización separada y necesidad real.

Principio de mínimo privilegio:

> Si el desarrollador puede cumplir la tarea con Local + Staging + Preview, no necesita Production.

## 8. Clasificación

### No secretos
Normalmente pueden estar versionados como nombres/placeholders:
- URLs públicas;
- nombres de entorno;
- refs públicos;
- flags no sensibles.

### Secretos
Nunca versionar con valor real:
- service role keys;
- passwords/connection strings;
- provider API keys;
- MercadoPago tokens;
- webhook secrets;
- Vercel auth tokens;
- OIDC tokens;
- private keys.

## 9. Rotación

Rotar un secreto si:
- fue commiteado;
- apareció en un issue público;
- se pegó en documentación versionada;
- se compartió por canal inseguro;
- existe sospecha razonable de exposición.

## 10. Checklist

- [ ] Sé qué entorno estoy usando.
- [ ] Sé qué Supabase ref tengo configurado.
- [ ] No uso Production accidentalmente.
- [ ] Ningún secreto aparece en terminal compartida/log.
- [ ] `.env.local` no está trackeado.
- [ ] Los comandos remotos están autorizados.
