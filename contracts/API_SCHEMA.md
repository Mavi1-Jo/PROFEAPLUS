# API_SCHEMA — Endpoints internos (v0.1)

## Stripe
POST /api/stripe/checkout
- input: { priceId: string, successUrl: string, cancelUrl: string }
- output: { url: string }

POST /api/stripe/portal
- input: { returnUrl: string }
- output: { url: string }

POST /api/stripe/webhook
- raw body (Stripe signature)
- updates: subscriptions + profiles.plan

## OpenAI (futuro, desde FASE 4)
POST /api/ai/style-profile
POST /api/ai/report
POST /api/ai/grading
POST /api/ai/message

Todos deben:
- verificar plan/usage
- registrar usage_events
- loggear tokens estimados (si aplica)
