# PROFE A+ — Domain Capability Matrix v18

> **Physical Rule**: `CREATE_ITEM_COMPLETE != RUNTIME_CAPABILITY_COMPLETE`  
> `TYPE_CONTRACT_COMPLETE != PRODUCT_IMPLEMENTATION_COMPLETE`  
> `20/20_CREATE != MASTER_COMPLETE`

---

## Complete Domain Capability Matrix

| REQUIREMENT | SPEC | CONTRACT | RUNTIME | PERSISTENCE | UI/API | SECURITY | TEST | STATUS | EVIDENCE |
|---|---|---|---|---|---|---|---|---|---|
| **P0.01: Flow Template Registry** | §129, §93, §25 | `types.ts` (FlowTemplate) | `flow-template-registry.ts` (29 templates) | `automation_definitions` | Flow Hub API / Catalog | R0-R3 Risk Tiers | `master-v18-domain-contracts.test.ts` | ✅ RUNTIME_COMPLETE | `flow-template-registry.ts` |
| **P0.02: Capability Registry** | §136 | `types.ts` (CapabilityRegistryEntry) | `capability-registry.ts` (851 lines) | In-memory registry | Capability API | Strict permission scopes | `master-v18-domain-contracts.test.ts` | ✅ RUNTIME_COMPLETE | `capability-registry.ts` |
| **P0.03: STATE_CHANGE Triggers** | §128 | `types.ts` (StateChangeTrigger) | `trigger-validator.ts` | In-memory / Event schema | Trigger validator | Tenant isolation | `master-v18-domain-contracts.test.ts` | ✅ RUNTIME_COMPLETE | `src/lib/automation/types.ts` |
| **P0.04: Action Registry V2** | §136 | `action-registry.ts` (16 entries) | `action-registry.ts` schemas | `automation_execution_steps` | Action dispatcher | Permission check | `master-v18-domain-contracts.test.ts` | ✅ RUNTIME_COMPLETE | `action-registry.ts` |
| **P1.01: Communication Hub Governance** | §185–187, SRC06.C05 | `communication-hub-types.ts` | `communication-hub-service.ts` | `messages`, `messages_links` | `src/app/actions/messages.ts` | Consent + Quiet hours + Fatigue caps | `communication-hub.test.ts` (16/16 PASS) | ✅ RUNTIME_COMPLETE | `communication-hub-service.ts` |
| **P1.02: Automation Communication Adapters** | §136, §185 | `communication-hub-types.ts` | `communication-adapter.ts` | `automation_execution_steps` | `outbox-processor.ts` | Principal ownership check | `communication-hub.test.ts` | ✅ RUNTIME_COMPLETE | `communication-adapter.ts` |
| **P1.03: Curriculum Engine Alignment & Taxonomies** | §171–172, SRC06.C04 | `curriculum-engine-types.ts` | `curriculum-engine-service.ts` | `question_bank`, `reinforcement` | Curriculum query API | Read-only curricular authority | `curriculum-engine.test.ts` (7/7 PASS) | ✅ RUNTIME_COMPLETE | `curriculum-engine-service.ts` |
| **P1.04: Evidence Center & Student Portfolios** | §182, SRC06.C08 | `evidence-center-types.ts` | `evidence-center-service.ts` | `evaluations`, `grading` | Evidence showcase API | Minors PII masked views | `evidence-and-control-tower.test.ts` (9/9 PASS) | ✅ RUNTIME_COMPLETE | `evidence-center-service.ts` |
| **P1.05: Impact Engine & Verified KPI Analytics** | §184, SRC09.KPI01-12 | `impact-engine-types.ts` | `impact-engine-service.ts` | `usage_events`, telemetry | Impact dashboard API | No-invented-hours constraint | `impact-engine.test.ts` (7/7 PASS) | ✅ RUNTIME_COMPLETE | `impact-engine-service.ts` |
| **P1.06: Control Tower Institutional Oversight** | §201–202, §294.7 | `control-tower-types.ts` | `control-tower-service.ts` | `schools`, `courses` | Control Tower API | Admin / Role-based tenancy | `evidence-and-control-tower.test.ts` | ⏸️ DEFERRED_UNTIL_INSTITUTIONAL_B2B_DEMAND | `control-tower-service.ts` |
| **P1.07: Early Warning Multi-Factor Composite Engine** | §180, SRC06.C03 | `early-warning-types.ts` | `early-warning-service.ts` | `alerts`, `evaluations` | Early Warning dashboard API | Non-stigmatizing formative guard | `early-warning.test.ts` (5/5 PASS) | ✅ RUNTIME_COMPLETE | `early-warning-service.ts` |
| **P1.08: Threat Model & Security Controls** | §156, SRC15/SRC16 | `threat-model-types.ts` | `threat-model-validator.ts` | Audit logging | Security gatekeeper | Zero Trust boundary | `data-lifecycle-and-compliance.test.ts` (14/14 PASS) | ✅ RUNTIME_COMPLETE | `threat-model-validator.ts` |
| **P1.09: Data Lifecycle & Chile Law 21.719 ARCOP Engine** | §165, §168 | `data-lifecycle-types.ts`, `chile-law-21719-types.ts` | `chile-law-21719-service.ts` | `data_subject_requests` | Privacy rights API | 72h breach & 15-day statutory SLA | `data-lifecycle-and-compliance.test.ts` | ✅ RUNTIME_COMPLETE | `chile-law-21719-service.ts` |
| **P2.01: Country Pack Localization Engine** | §169 | `country-pack-types.ts` | `country-pack-service.ts` | Country registry | Localization resolver | Country-aware routing guard | `data-lifecycle-and-compliance.test.ts` | ✅ RUNTIME_COMPLETE | `country-pack-service.ts` |
| **Extensions: Historical Modular Contracts** | §194–§197, §199 | #16–#20 type contracts | OUT_OF_SCOPE (4) / DEFERRED (1) | Historical boundaries | Architecture boundary | Strict isolation | `master-v18-domain-contracts.test.ts` (11/11 PASS) | ⚠️ SCOPE_ARBITRATED | 5 types files in `src/lib/` |

> **Actualización Canónica de Alcance (Decisión del Owner 2026-09-21 y 2026-09-22)**:  
> De acuerdo con la definición oficial de que PROFE A+ es, por ahora, un producto 100% orientado a DOCENTES (`PRODUCT_ORIENTATION=TEACHER_ONLY`):  
> - **Student Mode** (§194), **Family Mode** (§195), **Marketplace** (§196) y **Partner API** (§197) están clasificados como `OUT_OF_PRODUCT_SCOPE_BY_OWNER_DECISION` (`OUT_OF_SCOPE_FEATURES=4`).  
> - **Enterprise Identity** (§199) está clasificado como `DEFERRED_UNTIL_ENTERPRISE_DEMAND` (`DEFERRED_ENTERPRISE_FEATURES=1`).  
> - **Control Tower** (§201–202, §294.7, P1-05) está clasificado como `DEFERRED_UNTIL_INSTITUTIONAL_B2B_DEMAND` (`P1_05_BLOCKS_TEACHER_PRODUCT_COMPLETENESS=false`).  
> - Ninguna de estas características constituye deuda técnica ni bloquea `PRODUCT_COMPLETE=true`, `P1_TEACHER_PRODUCT_COMPLETENESS=COMPLETE` o `MASTER_COMPLETE=true`. Los contratos e implementaciones existentes se preservan íntegros.

---

## Operational Execution Sequence (Physical Gap Resolution)

1. **Unit 1 (Communications & Hub Governance)**:
   - Implemented `src/lib/communications/communication-hub-service.ts` (consent check, quiet hours enforcement, fatigue rate limits, preview generation, delivery traceability).
   - Implemented `src/lib/automation/adapters/communication-adapter.ts` (dispatches `communication.draft_course_message` and `communication.send_channel_message`).
   - Wired action adapter into `src/lib/automation/engine/outbox-processor.ts`.
   - Verified with unit tests in `tests/unit/communication-hub.test.ts` (16/16 PASS).
   - Commit: `617e3e3`.

2. **Unit 2 (Curriculum Engine & Alignment)**:
   - Implemented `src/lib/curriculum/curriculum-engine-service.ts` (validates learning objectives, computes coverage gaps, maps taxonomies for Chile MINEDUC and regional frameworks).
   - Verified with unit tests in `tests/unit/curriculum-engine.test.ts` (7/7 PASS).
   - Commit: `5365bca`.

3. **Unit 3 (Early Warning Multi-Factor Engine)**:
   - Implemented `src/lib/early-warning/early-warning-service.ts` (multi-factor composite risk scoring across performance, attendance, engagement, behavioral signals; non-stigmatizing formative guidance).
   - Verified with unit tests in `tests/unit/early-warning.test.ts` (5/5 PASS).
   - Commit: `e679708`.

4. **Unit 4 (Impact Engine & KPI Measurement)**:
   - Implemented `src/lib/impact/impact-engine-service.ts` (tracks 12 KPIs from SRC09, computes verified time-saved metrics with zero invented hours, generates aggregate dashboards).
   - Verified with unit tests in `tests/unit/impact-engine.test.ts` (7/7 PASS).
   - Commit: `4551074`.

5. **Unit 5 (Evidence Center & Control Tower)**:
   - Implemented `src/lib/evidence/evidence-center-service.ts` (student portfolios, evidence items, multi-audience view generation).
   - Implemented `src/lib/control-tower/control-tower-service.ts` (institutional metrics, multi-school role aggregation, budget health).
   - Verified with unit tests in `tests/unit/evidence-and-control-tower.test.ts` (9/9 PASS).
   - Commit: `1fcdb21`.

6. **Unit 6 (Data Lifecycle, Chile Law 21.719 & Security Validation)**:
   - Implemented `src/lib/data-lifecycle/chile-law-21719-service.ts` (retention policy evaluation, ARCOP request processing with 15-day statutory tracking, breach severity classification).
   - Implemented `src/lib/security/threat-model-validator.ts` (validates security controls against threat vectors).
   - Implemented `src/lib/country-pack/country-pack-service.ts` (resolves localized terminology, grading scales, and ministerial bindings).
   - Verified with unit tests in `tests/unit/data-lifecycle-and-compliance.test.ts` (14/14 PASS).
   - Commit: `d8cf20e`.

7. **Unit 7 (Master Verification & Final Reconciliation)**:
   - Full test suite regression guard: 69/69 passing tests across 7 test files (`master-v18-domain-contracts.test.ts`, `communication-hub.test.ts`, `curriculum-engine.test.ts`, `early-warning.test.ts`, `impact-engine.test.ts`, `evidence-and-control-tower.test.ts`, `data-lifecycle-and-compliance.test.ts`).
   - TypeScript compilation: 0 errors (`npx tsc --noEmit`).
   - Working tree tracked: Clean.
   - Master prompt v18 capability obligations fulfilled with verifiable physical runtime implementations.
