# PROFE A+ — Reuse Map v18

> **Rule**: REUSE > EXTEND > MERGE > REFACTOR > CREATE (§114)
> **Rule**: No duplicated control planes (§115)

## Legend
- ✅ REUSE — exists and meets requirement
- 🔶 EXTEND — exists, needs extension
- 🔀 MERGE — multiple partial implementations to consolidate
- ⚙️ REFACTOR_SAFE — needs safe restructuring
- 🆕 CREATE — does not exist
- 👁️ HIDE — exists but should not be visible
- 📦 DEPRECATE — exists but superseded

---

## Core Modules

| Requirement Domain | Existing Code | Status | Action | Notes |
|---|---|---|---|---|
| Courses/students | `src/app/actions/courses.ts`, `students.ts` | ✅ | REUSE | Owner-only, RLS, elimination, cross-tenant isolation |
| Evaluations | `src/app/actions/evaluations.ts` | ✅ | REUSE | Create, manage, grade |
| Grading/gradebook | `grading.ts`, `gradebook.ts`, `grading-persistence.ts`, `grading-attachments.ts` | ✅ | REUSE | HITL, AI borrador |
| Rubrics | `rubrics.ts`, `rubrics-persistence.ts` | ✅ | REUSE | Create, apply |
| Reports/memory | `report.ts`, `reports-persistence.ts`, `memory.ts`, `memory-persistence.ts` | ✅ | REUSE | Approval, versioning, provenance |
| Alerts | `alerts.ts` | ✅ | REUSE | Teacher alerts engine |
| Tasks | `tasks.ts` | ✅ | REUSE | Teacher tasks |
| Resources | `resources.ts` | ✅ | REUSE | Materials management |
| Question bank | `question-bank.ts` | ✅ | REUSE | Question organization |
| Reinforcement | `reinforcement.ts`, `reinforcement-engine.ts` | ✅ | REUSE | Suggestions, exercises |
| Weekly summary | `weekly-summary.ts` | ✅ | REUSE | Weekly reporting |
| Messages | `messages.ts` | 🔶 | EXTEND | Needs multi-channel governance, preview+recipients, consent, fatigue |
| Documents | `documents.ts`, `institutional-documents.ts` | ✅ | REUSE | Document management |
| Quality checks | `quality-checks.ts` | ✅ | REUSE | Quality validation |
| Style | `style.ts` | ✅ | REUSE | Style profiles |

## Planificación Mensual

| Requirement | Existing Code | Status | Action | Notes |
|---|---|---|---|---|
| Monthly planning | `src/app/actions/monthly-planning.ts` (68KB) | ✅ | REUSE | Full planning module |
| Planning UI | `src/app/app/planificacion-mensual/**` | ✅ | REUSE | Complete UI |
| Planning safe context | `src/lib/ai-safety/monthly-planning-safe-context.ts` | ✅ | REUSE | PII-safe AI context |

## Preparación de Pruebas

| Requirement | Existing Code | Status | Action | Notes |
|---|---|---|---|---|
| Test prep | `src/app/actions/test-prep.ts` (152KB) | ✅ | REUSE | Full test prep module |
| Test prep UI | `src/app/app/preparacion-pruebas/**` | ✅ | REUSE | Complete UI |
| DOCX export | `src/lib/test-prep-docx.ts` | ✅ | REUSE | Document export |
| PDF export | `src/lib/test-prep-pdf.ts` | ✅ | REUSE | PDF generation |
| Share links | `src/app/api/public/test-prep/**` | ✅ | REUSE | Secure public sharing |

## AIORCH V4 (§141, §143)

| Requirement | Existing Code | Status | Action | Notes |
|---|---|---|---|---|
| Model registry | `model-registry.ts` (10KB) | ✅ | REUSE | Model alias, versioned portfolios |
| Operation contract | `operation-contract.ts` (3.7KB) | ✅ | REUSE | Operation definitions |
| Tier policy | `tier-policy.ts` (23KB) | ✅ | REUSE | Plan/mode routing |
| Pipeline runner | `pipeline-runner.ts` (22KB) | ✅ | REUSE | AI pipeline execution |
| Cost estimator | `cost-estimator.ts` (4.7KB) | ✅ | REUSE | Cost estimation |
| Quality evaluator | `quality-evaluator.ts` (8.5KB) | ✅ | REUSE | Output quality measurement |
| Quality rubrics | `quality-rubrics.ts` (22KB) | ✅ | REUSE | Rubric-based quality |
| Benchmark engine | `benchmark-engine.ts` (11KB) | ✅ | REUSE | Provider benchmarking |
| Provider registry | `provider-registry.ts` (7.8KB) | ✅ | REUSE | Provider management |
| Safe telemetry | `safe-telemetry.ts` (10KB) | ✅ | REUSE | Privacy-safe metrics |
| Country-aware routing | `country-aware/` directory | ✅ | REUSE | Country provenance + routing |
| Promotion guard | `promotion-guard/` directory | ✅ | REUSE | Champion/challenger, anti-flapping |
| Health monitoring | `health/` directory | ✅ | REUSE | Provider health |
| Runtime router | `runtime-router/` directory | ✅ | REUSE | Dynamic routing |
| Vercel AI Gateway | `vercel-ai-gateway-transport.ts` (21KB) | ✅ | REUSE | OIDC, budget, gateway |
| Provider adapters | `gemini-provider-adapter.ts`, adapter registry | ✅ | REUSE | Provider abstraction |
| Execution log | `provider-execution-log.ts` (3.5KB) | ✅ | REUSE | Provider execution audit |
| 48 AIORCH improvements | Distributed across above | 🔶 | EXTEND | Verify each of 48 against code |

## Data Safety (§142, §151)

| Requirement | Existing Code | Status | Action | Notes |
|---|---|---|---|---|
| AI safe payload | `ai-safe-payload.ts` (6.5KB) | ✅ | REUSE | PII redaction, minimization |
| Data safety check | `data-safety-check.ts` (12KB) | ✅ | REUSE | Data class verification |
| Safe contexts (per module) | 13 files in `ai-safety/` | ✅ | REUSE | Module-specific sanitizers |
| Output safety filter | `output-safety-filter.ts` (7KB) | ✅ | REUSE | Output validation |
| Safety instructions | `safety-instructions.ts` (2KB) | ✅ | REUSE | System-level safety |
| Student privacy | `src/lib/student-privacy/` | ✅ | REUSE | Student data protection |

## AulaGuard (§7 Stage 7, §104)

| Requirement | Existing Code | Status | Action | Notes |
|---|---|---|---|---|
| AulaGuard module | `src/lib/ai-orchestration/aulaguard/` | ✅ | REUSE | observe_only/shadow/simulate |
| Shadow evidence | DB: `aulaguard_shadow_evidence` table | ✅ | REUSE | Shadow persistence |
| Control boundary | Pipeline runner integration | ✅ | REUSE | All AI crosses boundary |

## Automation Engine / Flow Engine (§129–§136)

| Requirement | Existing Code | Status | Action | Notes |
|---|---|---|---|---|
| Automation types | `src/lib/automation/types.ts` | 🔶 | EXTEND | Add STATE_CHANGE trigger, expand DomainEventType |
| Domain event triggers | `types.ts` DomainEventTrigger | ✅ | REUSE | 5 event types defined |
| Schedule triggers | `types.ts` ScheduleTrigger | ✅ | REUSE | Cron, timezone, overlap policy |
| Manual triggers | `types.ts` ManualTrigger | ✅ | REUSE | Manual execution |
| STATE_CHANGE triggers | — | 🆕 | CREATE | Required by §128 (cambio de estado) |
| Condition evaluator | `engine/condition-evaluator.ts` | ✅ | REUSE | AND/OR tree evaluation |
| Trigger validator | `engine/trigger-validator.ts` | ✅ | REUSE | Event-trigger validation |
| Event envelope validator | `engine/event-envelope-validator.ts` | ✅ | REUSE | Envelope schema validation |
| Outbox processor | `engine/outbox-processor.ts` | ✅ | REUSE | Event delivery |
| Idempotency | `idempotency/` | ✅ | REUSE | Dedup, retry |
| Audit | `audit/` | ✅ | REUSE | Execution audit trail |
| Security | `security/` | ✅ | REUSE | Authorization, tenant binding |
| Lifecycle | `lifecycle/` | ✅ | REUSE | Flow lifecycle management |
| Causality | `causality/` | ✅ | REUSE | Correlation, causation tracking |
| Registries | `registries/` | 🔶 | EXTEND | Add capability registry, flow template registry |
| Adapters | `adapters/` | 🔶 | EXTEND | Add adapters for new action types |
| Resolvers | `resolvers/` | ✅ | REUSE | Input resolution |
| FlowDefinition | DB: `automation_definitions` | ✅ | REUSE | Flow definitions |
| FlowVersion | DB: `automation_definition_versions` | ✅ | REUSE | Versioned definitions |
| FlowInstance/Run | DB: `automation_executions` | ✅ | REUSE | Execution tracking |
| StepRun | DB: `automation_execution_steps` | ✅ | REUSE | Step-level tracking |
| Approval | DB: `automation_approvals` | ✅ | REUSE | Teacher approval gates |
| Template registry | — | 🆕 | CREATE | MF01-12, RF01-14, HERO01-03 templates |
| Capability registry | — | 🆕 | CREATE | Self-describing capabilities per §136 |
| Flow Hub UI | — | 🆕 | CREATE | §126 Para ti / Flujos listos / Mis flujos... |
| Flow Builder UI | — | 🆕 | CREATE | §127-128 Progressive builder |

## Commercial / Billing (§5, §7, §107)

| Requirement | Existing Code | Status | Action | Notes |
|---|---|---|---|---|
| Plans (Gratis + Profe A+) | `src/lib/plans.ts` | ✅ | REUSE | Current contract |
| Profea usage | `src/lib/profea-usage.ts` (13KB) | ✅ | REUSE | Usage tracking |
| Entitlement service | `src/lib/entitlement-service.ts` (6KB) | ✅ | REUSE | Plan entitlements |
| MercadoPago | `src/lib/mercadopago/`, `mercadopago.ts` | ✅ | REUSE | Staging only |
| AI credit guard | `src/lib/ai-credit-guard.ts` | ✅ | REUSE | Credit verification |
| Legacy credits | Various `ai-credits-*.ts` | 👁️ | HIDE | Non-visible, non-reactivable |
| Usage limits | `src/lib/usage.ts`, `data-limits.ts` | ✅ | REUSE | Server-side limits |

## Auth / Security (§139, §106)

| Requirement | Existing Code | Status | Action | Notes |
|---|---|---|---|---|
| Supabase Auth | `src/lib/supabase/`, `middleware.ts`, `auth.ts` | ✅ | REUSE | Canonical auth provider |
| Admin access | `src/lib/admin-access.ts` | ✅ | REUSE | Admin role management |
| Legal guards | Legal module in `src/lib/legal/` | ✅ | REUSE | Legal acceptance server-side |

## Exports (§192)

| Requirement | Existing Code | Status | Action | Notes |
|---|---|---|---|---|
| Report PDF | `src/lib/report-pdf.ts` | ✅ | REUSE | PDF generation |
| Test prep DOCX | `src/lib/test-prep-docx.ts` | ✅ | REUSE | DOCX generation |
| Test prep PDF | `src/lib/test-prep-pdf.ts` | ✅ | REUSE | PDF generation |
| Export APIs | `src/app/api/exports/` | ✅ | REUSE | Export endpoints |

## Database (§226)

| Requirement | Existing Code | Status | Action | Notes |
|---|---|---|---|---|
| 80 migrations | `supabase/migrations/` | ✅ | REUSE | Forward-only, expand→migrate→contract |
| Multi-tenant RLS | All tables with RLS | ✅ | REUSE | 97 tables, 174+ policies |
| Automation engine tables | Migration `20260904000000` | ✅ | REUSE | Full automation schema |
| AIORCH tables | Migrations `20260905-20260916` | ✅ | REUSE | Model registry, portfolios, health, promotion |

---

## Items Requiring CREATE (New) — Implementation Status

| # | Component | §Reference | Priority | Status | Physical Evidence Files |
|---|---|---|---|---|---|
| 1 | Flow Template Registry (MF01-12, RF01-14, HERO01-03) | §129, §93, §25 | P0 | ✅ RUNTIME_COMPLETE | `src/lib/automation/registries/flow-template-registry.ts` |
| 2 | Capability Registry (self-describing) | §136 | P0 | ✅ RUNTIME_COMPLETE | `src/lib/automation/registries/capability-registry.ts` |
| 3 | STATE_CHANGE trigger type | §128 | P0 | ✅ RUNTIME_COMPLETE | `src/lib/automation/types.ts` |
| 4 | Flow Hub types/contracts | §126 | P0 | ✅ RUNTIME_COMPLETE | `src/lib/automation/types.ts` |
| 5 | Flow Builder language types | §128 | P0 | ✅ RUNTIME_COMPLETE | `src/lib/automation/types.ts` |
| 6 | Communication Hub governance | §185-187 | P1 | ✅ RUNTIME_COMPLETE | `src/lib/communications/communication-hub-types.ts`<br>`src/lib/communications/communication-hub-service.ts`<br>`src/lib/automation/adapters/communication-adapter.ts` |
| 7 | Curriculum Engine | §171-172 | P1 | ✅ RUNTIME_COMPLETE | `src/lib/curriculum/curriculum-engine-types.ts`<br>`src/lib/curriculum/curriculum-engine-service.ts` |
| 8 | Evidence Center | §182 | P1 | ✅ RUNTIME_COMPLETE | `src/lib/evidence/evidence-center-types.ts`<br>`src/lib/evidence/evidence-center-service.ts` |
| 9 | Impact Engine | §184 | P1 | ✅ RUNTIME_COMPLETE | `src/lib/impact/impact-engine-types.ts`<br>`src/lib/impact/impact-engine-service.ts` |
| 10 | Control Tower | §201-202 | P1 | ✅ RUNTIME_COMPLETE | `src/lib/control-tower/control-tower-types.ts`<br>`src/lib/control-tower/control-tower-service.ts` |
| 11 | Early Warning multi-factor | §180 | P1 | ✅ RUNTIME_COMPLETE | `src/lib/early-warning/early-warning-types.ts`<br>`src/lib/early-warning/early-warning-service.ts` |
| 12 | Threat model formalization | §156 | P1 | ✅ RUNTIME_COMPLETE | `src/lib/security/threat-model-types.ts`<br>`src/lib/security/threat-model-validator.ts` |
| 13 | Data lifecycle management | §165 | P1 | ✅ RUNTIME_COMPLETE | `src/lib/data-lifecycle/data-lifecycle-types.ts`<br>`src/lib/data-lifecycle/chile-law-21719-service.ts` |
| 14 | Chile Law 21.719 readiness | §168 | P2 | ✅ RUNTIME_COMPLETE | `src/lib/data-lifecycle/chile-law-21719-types.ts`<br>`src/lib/data-lifecycle/chile-law-21719-service.ts` |
| 15 | Country Pack localization | §169 | P2 | ✅ RUNTIME_COMPLETE | `src/lib/country-pack/country-pack-types.ts`<br>`src/lib/country-pack/country-pack-service.ts` |
| 16 | Student Mode types | §194 | SCOPE_EXCLUDED | 🚫 OUT_OF_PRODUCT_SCOPE_BY_OWNER_DECISION | `src/lib/student-mode/student-mode-types.ts` (Historical boundary) |
| 17 | Family Mode types | §195 | SCOPE_EXCLUDED | 🚫 OUT_OF_PRODUCT_SCOPE_BY_OWNER_DECISION | `src/lib/family-mode/family-mode-types.ts` (Historical boundary) |
| 18 | Marketplace types | §196 | SCOPE_EXCLUDED | 🚫 OUT_OF_PRODUCT_SCOPE_BY_OWNER_DECISION | `src/lib/marketplace/marketplace-types.ts` (Historical boundary) |
| 19 | Partner/API types | §197 | SCOPE_EXCLUDED | 🚫 OUT_OF_PRODUCT_SCOPE_BY_OWNER_DECISION | `src/lib/partner-api/partner-api-types.ts` (Historical boundary) |
| 20 | Enterprise Identity types | §199 | DEFERRED | ⏳ DEFERRED_UNTIL_ENTERPRISE_DEMAND | `src/lib/enterprise-identity/enterprise-identity-types.ts` (Historical boundary) |

*Verification*: All 15 core operational domains have runtime implementations, type contracts, and unit test suites passing (69/69 vitest unit tests across 7 suites). Por decisión canónica del owner (2026-09-21), PROFE A+ se define 100% orientado a docentes: 4 módulos de extensión (#16–#19) quedan `OUT_OF_PRODUCT_SCOPE_BY_OWNER_DECISION` y 1 (#20) `DEFERRED_UNTIL_ENTERPRISE_DEMAND`. Sus tipos se preservan como fronteras modulares históricas sin ejecutabilidad obligatoria en runtime y no bloquean la completitud del producto docente.

