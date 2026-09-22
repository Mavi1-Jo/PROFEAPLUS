# PROFE A+ — Contradiction Register v18

> Per §238: Every conflict requires source, authority, resolution, residual risk.

| # | Conflict | Source A | Source B | Authority | Resolution | Residual Risk |
|---|---|---|---|---|---|---|
| 1 | Historical four plans vs current two | SRC08 §36 (Free Docente/Pro/Escuela/Red) | Product contract §5 (Gratis + Profe A+) | §5 product contract | Current: Gratis + Profe A+ USD 22/month. Historical plans = SUPERSEDED_COMMERCIAL_STRUCTURE | None currently |
| 2 | Automatic family notifications vs approval/consent | SRC05 RF05 §25 AUTOMATIC_FAMILY_NOTIFICATION | §8 safety boundaries, §185-186 consent/approval | Risk-based governance §14 | Source recommendation preserved; actual execution requires consent + approval + governance | Risk of over-notification or under-notification |
| 3 | Automatic publication vs governance | SRC05 RF09 §25 automatic publication | §22 guardrails, §14 HITL | Risk-based governance | Publication can be automated for R0/R1; R2+ requires approval | Low-risk default with governance gate |
| 4 | Own-model aspirations vs economics/evidence | SRC13 §71 Phase 4 own models in production | Economics reality, no current authorization | §71 classifies as HISTORICAL_ROADMAP_RECOMMENDATION | FUTURE_R_AND_D_OPTION only; no production authorization | Business sustainability risk if pursued prematurely |
| 5 | Multi-region recommendation vs actual infra | SRC10 §50 multi-region | Physical infra (single-region staging) | Physical evidence | Multi-region = FUTURE_READY recommendation only | Latency for non-primary regions |
| 6 | >=99.9% availability target vs real SLO | SRC13 §73 >=99.9% | No current SLO measurement | Physical evidence required | Target only, not current fact | Over-promising risk |
| 7 | 100% regulatory target vs legal reality | SRC12 §65 100% normative compliance | Legal complexity across countries | Evidence-based | NON_ASSERTABLE_TARGET; use readiness language | Compliance gaps possible |
| 8 | Generic-AI comparison claims vs vendor-specific revalidation | SRC11 §58 multiple claims | Current vendor reality | Current vendor policies | SOURCE_COMPARISON_CLAIM requiring vendor-specific revalidation | Outdated claims if not revalidated |
| 9 | Plagiarism detection recommendation vs unreliable-proof prohibition | SRC10 §48 plagiarism mechanisms | §176 no unreliable detector as conclusive evidence | Prompt §176 | Mechanisms allowed; never conclusive proof | False positive/negative risk |
| 10 | SRC20 Staging label vs canonical identifier | Source renders "profe-plus-staging-clean-20260714" | Physical evidence "profeaplus-staging-clean-20260714" | Physical evidence | RESOLVED_BY_PHYSICAL_EVIDENCE | None |
| 11 | Source "hide costs/consumption" warning vs authorized cost governance | SRC06 §28 don't hide costs | §7 no credits/wallet visible | Both valid at different levels | Don't expose token economics to teachers; authorized governance can see costs | Balance between teacher simplicity and admin transparency |
| 12 | "Always human control" vs risk-proportional approvals | SRC01 §14 "siempre con control humano" | Practical automation needs | §14 interpretation | HUMAN_GOVERNANCE_ALWAYS=True; DIRECT_HUMAN_APPROVAL=RISK_BASED | Some R0 automations run without per-action approval |
| 13 | "Siempre gratuito" vs future contractual flexibility | SRC11 §59 "Siempre gratuito" | Future business needs | §59 classification | SOURCE_PLAN_POSITIONING; not irrevocable perpetual contract | User expectation management needed |
| 14 | "Cumplimiento legal y ético garantizado" vs unsupported guarantee | SRC11 §55 guarantee language | §258 legal claim hygiene | Prompt §258 | NON_ASSERTABLE_SOURCE_TARGET; use evidence-based readiness language | Marketing/legal disconnect |
| 15 | Own models "in production" roadmap vs current R&D status | SRC13 §71 Phase 4 | No current authorization | §71 classification | HISTORICAL_ROADMAP_RECOMMENDATION; FUTURE_R_AND_D_OPTION only | Expectation management |
| 16 | Automatic meeting summary vs factual human validation | SRC05 RF07 §25 RESUMEN_AUTOMÁTICO | §179 teacher retains judgment | Governance | AI can prepare borrador/resumen; never invent acuerdos; teacher validates | Summary errors if not reviewed |
| 17 | Strategic "can win/#1/standard" vs no guaranteed market outcome | SRC10/SRC11/SRC12 aspirational language | §261 success claim hygiene | Prompt §261 | STRATEGIC_ASPIRATION; never assert guaranteed victory/leadership | Overpromising risk |
| 18 | "All IA passes AulaGuard" vs "AulaGuard when applicable" | SRC19 bottom note (all) | SRC19 Stage 7 (when applicable) | §104 canonical resolution | AULAGUARD_CONTROL_BOUNDARY_FOR_ALL_AI=True; ACTIVE_RULESET=CONDITIONAL | Unnecessary processing if over-applied |
| 19 | Historical generic-AI "data may be used for training" vs vendor-specific reality | SRC11 §58 | Current vendor policies vary | Current vendor policies | SOURCE_COMPARISON_CLAIM_REQUIRING_VENDOR_SPECIFIC_REVALIDATION | Outdated if not verified |
| 20 | "Calidad pedagógica garantizada" vs probabilistic AI + evidence requirements | SRC19 §105 | §260 quality claim hygiene | Prompt §260 | NON_ASSERTABLE_SOURCE_TARGET; use measured quality evidence | Quality gap risk |
| 21 | Historical Q1-Q2 backlog label vs current calendar | SRC12 §64 Q1-Q2 | Current timeline | Current calendar | Source roadmap notation; not current calendar commitment | Expectation mismatch |
| 22 | Automatic reminders vs consent/quiet-hours/frequency governance | SRC01/SRC11 automatic reminders | §186 notification fatigue, consent | §186 governance | SOURCE_AUTOMATION_RECOMMENDATION; subject to consent, quiet hours, frequency caps | Over/under notification |
| 23 | "Planes escalables" vs current two-plan commercial contract | SRC11 §63 scalable plans | §5 Gratis + Profe A+ only | Product contract §5 | SOURCE_ARCHITECTURAL_RECOMMENDATION for cost sustainability; does NOT authorize new visible tiers | Internal architecture vs visible plans disconnect |
| 24 | Future enterprise SSO/OIDC/SAML vs current Supabase Auth authority | §199 future SSO | SRC20 §106 Supabase Auth | SRC20 Supabase Auth = current | FUTURE_READY; must integrate with, not bypass, canonical auth model | Migration complexity when implemented |

**UNRESOLVED_SOURCE_BASELINE_CONFLICTS = []** (all 24 baseline source conflicts resolved above)

---

## Canonical Scope Override Register (Owner Decision 2026-09-21)

| Scope Conflict Family | Prior Baseline (§194–§199 / REUSE #16–#20) | Latest Explicit Owner Instruction | Authority | Canonical Resolution | Residual Risk |
|---|---|---|---|---|---|
| **Future-Ready Extension Scope vs Teacher-Only Product** | 5 Future-Ready modules contemplated as future roadmap expansion (Student Mode, Family Mode, Marketplace, Partner API, Enterprise Identity) | Official product definition: "PROFE A+ es, por ahora, un producto 100% orientado a DOCENTES". No portals for students, families, marketplace, or public partner API. Enterprise Identity deferred. | Hierarchy Rule 1: Latest explicit owner instruction prevails over prior documentation | `LATEST_OWNER_SCOPE_DECISION_OVERRIDES_PRIOR_FUTURE_READY_CONTRACT`: Reclassified as `OUT_OF_PRODUCT_SCOPE_BY_OWNER_DECISION` (Student Mode, Family Mode, Marketplace, Partner API) and `DEFERRED_UNTIL_ENTERPRISE_DEMAND` (Enterprise Identity). These do NOT block `PRODUCT_COMPLETE=true` or `MASTER_COMPLETE=true`. | None for teacher product completeness. Interfaces remain typed in `src/lib/` as historical boundaries without runtime obligation. |

> **Metodología y Trazabilidad de Contradicciones**: El inventario histórico de contradicciones entre las 20 láminas originales (SRC01–SRC20) y el contrato canónico se mantiene exactamente en **24/24 resueltas**. La resolución canónica superior de gobernanza (`LATEST_OWNER_SCOPE_DECISION_OVERRIDES_PRIOR_FUTURE_READY_CONTRACT`) formaliza la decisión del owner que prevalece sobre el contrato previo de extensiones futuras sin alterar el cómputo histórico de las 24 contradicciones de origen.
