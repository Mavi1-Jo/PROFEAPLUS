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
| **P1.01: Communication Hub Governance** | §185–187, SRC06.C05 | `communication-hub-types.ts` | `communication-hub-service.ts` | `messages`, `messages_links` | `src/app/actions/messages.ts` | Consent + Quiet hours + Fatigue caps | `communication-hub.test.ts` | 🔶 RUNTIME_PENDING | `communication-hub-service.ts` |
| **P1.02: Automation Communication Adapters** | §136, §185 | `communication-hub-types.ts` | `communication-adapter.ts` | `automation_execution_steps` | `outbox-processor.ts` | Principal ownership check | `automation-adapters.test.ts` | 🔶 RUNTIME_PENDING | `communication-adapter.ts` |
| **P1.03: Curriculum Engine Alignment & Taxonomies** | §171–172, SRC06.C04 | `curriculum-engine-types.ts` | `curriculum-engine-service.ts` | `question_bank`, `reinforcement` | Curriculum query API | Read-only curricular authority | `curriculum-engine.test.ts` | 🔶 RUNTIME_PENDING | `curriculum-engine-service.ts` |
| **P1.04: Evidence Center & Student Portfolios** | §182, SRC06.C08 | `evidence-center-types.ts` | `evidence-center-service.ts` | `evaluations`, `grading` | Evidence showcase API | Minors PII masked views | `evidence-center.test.ts` | 🔶 RUNTIME_PENDING | `evidence-center-service.ts` |
| **P1.05: Impact Engine & Verified KPI Analytics** | §184, SRC09.KPI01-12 | `impact-engine-types.ts` | `impact-engine-service.ts` | `usage_events`, telemetry | Impact dashboard API | No-invented-hours constraint | `impact-engine.test.ts` | 🔶 RUNTIME_PENDING | `impact-engine-service.ts` |
| **P1.06: Control Tower Institutional Oversight** | §201–202 | `control-tower-types.ts` | `control-tower-service.ts` | `schools`, `courses` | Control Tower API | Admin / Role-based tenancy | `control-tower.test.ts` | 🔶 RUNTIME_PENDING | `control-tower-service.ts` |
| **P1.07: Early Warning Multi-Factor Composite Engine** | §180, SRC06.C03 | `early-warning-types.ts` | `early-warning-service.ts` | `alerts`, `evaluations` | Early Warning dashboard API | Non-stigmatizing formative guard | `early-warning.test.ts` | 🔶 RUNTIME_PENDING | `early-warning-service.ts` |
| **P1.08: Threat Model & Security Controls** | §156, SRC15/SRC16 | `threat-model-types.ts` | `threat-model-validator.ts` | Audit logging | Security gatekeeper | Zero Trust boundary | `threat-model.test.ts` | 🔶 RUNTIME_PENDING | `threat-model-validator.ts` |
| **P1.09: Data Lifecycle & Chile Law 21.719 ARCOP Engine** | §165, §168 | `data-lifecycle-types.ts`, `chile-law-21719-types.ts` | `data-lifecycle-service.ts` | `data_subject_requests` | Privacy rights API | 72h breach & 15-day statutory SLA | `data-lifecycle.test.ts` | 🔶 RUNTIME_PENDING | `data-lifecycle-service.ts` |
| **P2.01: Country Pack Localization Engine** | §169 | `country-pack-types.ts` | `country-pack-service.ts` | Country registry | Localization resolver | Country-aware routing guard | `country-pack.test.ts` | 🔶 RUNTIME_PENDING | `country-pack-service.ts` |
| **Future-Ready: Extension Contracts** | §194, §195, §196, §197, §199 | #16–#20 type contracts | Future-ready specifications | Modular extensions | Architecture boundary | Strict isolation | `master-v18-domain-contracts.test.ts` | ✅ CONTRACT_COMPLETE | 5 types files in `src/lib/` |

---

## Operational Execution Sequence (Physical Gap Resolution)

1. **Unit 1 (Communications & Hub Governance)**:
   - Implement `src/lib/communications/communication-hub-service.ts` (consent check, quiet hours enforcement, fatigue rate limits, preview generation, delivery traceability).
   - Implement `src/lib/automation/adapters/communication-adapter.ts` (dispatches `communication.draft_course_message` and `communication.send_channel_message`).
   - Wire action adapter into `src/lib/automation/engine/outbox-processor.ts`.
   - Add unit tests in `tests/unit/communication-hub.test.ts`.

2. **Unit 2 (Curriculum Engine & Alignment)**:
   - Implement `src/lib/curriculum/curriculum-engine-service.ts` (validates learning objectives, computes coverage gaps, maps taxonomies for Chile MINEDUC and regional frameworks).
   - Add unit tests in `tests/unit/curriculum-engine.test.ts`.

3. **Unit 3 (Early Warning Multi-Factor Engine)**:
   - Implement `src/lib/early-warning/early-warning-service.ts` (multi-factor composite risk scoring across performance, attendance, engagement, behavioral signals; non-stigmatizing formative guidance).
   - Add unit tests in `tests/unit/early-warning.test.ts`.

4. **Unit 4 (Impact Engine & KPI Measurement)**:
   - Implement `src/lib/impact/impact-engine-service.ts` (tracks 12 KPIs from SRC09, computes verified time-saved metrics with zero invented hours, generates aggregate dashboards).
   - Add unit tests in `tests/unit/impact-engine.test.ts`.

5. **Unit 5 (Evidence Center & Control Tower)**:
   - Implement `src/lib/evidence/evidence-center-service.ts` (student portfolios, evidence items, multi-audience view generation).
   - Implement `src/lib/control-tower/control-tower-service.ts` (institutional metrics, multi-school role aggregation, budget health).
   - Add unit tests in `tests/unit/evidence-and-control-tower.test.ts`.

6. **Unit 6 (Data Lifecycle, Chile Law 21.719 & Security Validation)**:
   - Implement `src/lib/data-lifecycle/data-lifecycle-service.ts` (retention policy evaluation, ARCOP request processing with 15-day statutory tracking, breach severity classification).
   - Implement `src/lib/security/threat-model-validator.ts` (validates security controls against threat vectors).
   - Implement `src/lib/country-pack/country-pack-service.ts` (resolves localized terminology, grading scales, and ministerial bindings).
   - Add unit tests in `tests/unit/data-lifecycle-and-compliance.test.ts`.

7. **Unit 7 (Master Verification & Final Reconciliation)**:
   - Execute full test suite regression guard (`tsc --noEmit` + `vitest run`).
   - Update `SOURCE_ATOM_LEDGER.md` with implementation status for all 419 atoms.
   - Update `CURRENT.json` / `CURRENT.md` with physical evidence proof for `MASTER_COMPLETE=true`.
