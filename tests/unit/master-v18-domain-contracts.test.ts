/**
 * PROFE A+ — Prompt Maestro v18 Domain Contracts & Registries Test
 * Verifies REUSE_MAP #1 through #20 contracts and registries:
 * - Flow Template Registry (29 templates: 12 MF + 14 RF + 3 HERO)
 * - Capability Registry (self-describing capabilities, risk tiers, HITL)
 * - Action Registry V2 extension
 * - Domain Governance types & invariant guarantees
 */

import { describe, it, expect } from 'vitest';
import {
  FLOW_TEMPLATE_REGISTRY,
  FLOW_TEMPLATE_REGISTRY_ASSERTIONS,
  getTemplatesByClassification,
  getHeroFlowTemplates,
} from '../../src/lib/automation/registries/flow-template-registry';
import { CAPABILITY_REGISTRY } from '../../src/lib/automation/registries/capability-registry';
import {
  ACTION_REGISTRY,
  ACTION_REGISTRY_V2,
  FULL_ACTION_REGISTRY,
} from '../../src/lib/automation/registries/action-registry';

describe('Prompt Maestro v18 — Registries & Domain Contracts', () => {
  describe('REUSE_MAP #1: Flow Template Registry', () => {
    it('should register exactly 29 flow templates', () => {
      const templates = Object.values(FLOW_TEMPLATE_REGISTRY);
      expect(templates.length).toBe(29);
      expect(FLOW_TEMPLATE_REGISTRY_ASSERTIONS.TOTAL_TEMPLATE_COUNT).toBe(29);
    });

    it('should contain all 12 Mandatory (MF) templates', () => {
      const mfTemplates = getTemplatesByClassification('MANDATORY_FLOW');
      expect(mfTemplates.length).toBe(12);

      const expectedMfKeys = [
        'MF01', 'MF02', 'MF03', 'MF04', 'MF05', 'MF06',
        'MF07', 'MF08', 'MF09', 'MF10', 'MF11', 'MF12',
      ];
      for (const key of expectedMfKeys) {
        const template = FLOW_TEMPLATE_REGISTRY[key];
        expect(template, `Expected template ${key} to exist`).toBeDefined();
        expect(template.action_steps.length).toBeGreaterThan(0);
        expect(template.source_classification).toBe('MANDATORY_FLOW');
      }
    });

    it('should contain all 14 Research (RF) templates (8 default + 6 customizable)', () => {
      const defaultRf = getTemplatesByClassification('DEFAULT_RESEARCH_FLOW');
      const customRf = getTemplatesByClassification('CUSTOMIZABLE_FLOW');
      expect(defaultRf.length).toBe(8);
      expect(customRf.length).toBe(6);
      expect(defaultRf.length + customRf.length).toBe(14);

      const expectedRfKeys = [
        'RF01', 'RF02', 'RF03', 'RF04', 'RF05', 'RF06', 'RF07', 'RF08',
        'RF09', 'RF10', 'RF11', 'RF12', 'RF13', 'RF14',
      ];
      for (const key of expectedRfKeys) {
        const template = FLOW_TEMPLATE_REGISTRY[key];
        expect(template, `Expected template ${key} to exist`).toBeDefined();
        expect(template.action_steps.length).toBeGreaterThan(0);
      }
    });

    it('should contain all 3 HERO templates', () => {
      const heroTemplates = getHeroFlowTemplates();
      expect(heroTemplates.length).toBe(3);

      const expectedHeroKeys = ['HERO01', 'HERO02', 'HERO03'];
      for (const key of expectedHeroKeys) {
        const template = FLOW_TEMPLATE_REGISTRY[key];
        expect(template, `Expected hero template ${key} to exist`).toBeDefined();
        expect(template.action_steps.length).toBeGreaterThan(0);
        expect(template.hero_flow).toBe(true);
      }
    });

    it('should enforce human governance invariants for templates with high risk', () => {
      const templates = Object.values(FLOW_TEMPLATE_REGISTRY);
      for (const template of templates) {
        if (template.risk_tier === 'R3') {
          expect(
            template.approval_preference,
            `Template ${template.template_id} has risk R3 but approval_preference is not ALWAYS_HUMAN_APPROVAL`,
          ).toBe('ALWAYS_HUMAN_APPROVAL');
        }
      }
    });
  });

  describe('REUSE_MAP #2: Capability Registry', () => {
    it('should contain self-describing capabilities', () => {
      const capabilities = Object.values(CAPABILITY_REGISTRY);
      expect(capabilities.length).toBeGreaterThan(10);
    });

    it('should ensure every capability has required metadata', () => {
      const capabilities = Object.values(CAPABILITY_REGISTRY);
      for (const cap of capabilities) {
        expect(cap.capability_id).toBeDefined();
        expect(cap.display_name).toBeDefined();
        expect(cap.description).toBeDefined();
        expect(cap.risk_tier).toBeDefined();
        expect(cap.required_permissions).toBeDefined();
        expect(Array.isArray(cap.required_permissions)).toBe(true);
      }
    });
  });

  describe('Action Registry V2 Extension', () => {
    it('should define ACTION_REGISTRY (V1 certified) and ACTION_REGISTRY_V2 (V2 extension)', () => {
      expect(ACTION_REGISTRY).toBeDefined();
      expect(ACTION_REGISTRY_V2).toBeDefined();
      expect(FULL_ACTION_REGISTRY).toBeDefined();
      expect(Object.keys(ACTION_REGISTRY)).toHaveLength(6);
      expect(Object.keys(ACTION_REGISTRY_V2)).toHaveLength(15);
      expect(Object.keys(FULL_ACTION_REGISTRY)).toHaveLength(21);
    });

    it('should have DEFERRED_V2 entries with explicit schemas in V2 registry', () => {
      const actions = Object.values(ACTION_REGISTRY_V2);
      expect(actions.length).toBeGreaterThanOrEqual(15);
      for (const act of actions) {
        expect(act.action_type).toBeDefined();
        expect(act.action_version).toBeDefined();
        expect(act.input_schema).toBeDefined();
        expect(act.commit_schema).toBeDefined();
        expect(act.V1_status).toBe('DEFERRED_V2');
      }
    });

    it('should have all 21 actions accessible through FULL_ACTION_REGISTRY', () => {
      const allActions = Object.values(FULL_ACTION_REGISTRY);
      expect(allActions.length).toBe(21);
      for (const act of allActions) {
        expect(act.action_type).toBeDefined();
        expect(act.action_version).toBeDefined();
        expect(act.input_schema).toBeDefined();
        expect(act.commit_schema).toBeDefined();
      }
    });
  });

  describe('REUSE_MAP #6–#20: Domain Governance & Future-Ready Contracts', () => {
    it('should successfully import all P1 type contracts without side effects', async () => {
      const comms = await import('../../src/lib/communications/communication-hub-types');
      const curriculum = await import('../../src/lib/curriculum/curriculum-engine-types');
      const evidence = await import('../../src/lib/evidence/evidence-center-types');
      const impact = await import('../../src/lib/impact/impact-engine-types');
      const controlTower = await import('../../src/lib/control-tower/control-tower-types');
      const earlyWarning = await import('../../src/lib/early-warning/early-warning-types');
      const threatModel = await import('../../src/lib/security/threat-model-types');
      const dataLifecycle = await import('../../src/lib/data-lifecycle/data-lifecycle-types');

      expect(comms).toBeDefined();
      expect(curriculum).toBeDefined();
      expect(evidence).toBeDefined();
      expect(impact).toBeDefined();
      expect(controlTower).toBeDefined();
      expect(earlyWarning).toBeDefined();
      expect(threatModel).toBeDefined();
      expect(dataLifecycle).toBeDefined();
    });

    it('should successfully import all P2 & Future-Ready type contracts without side effects', async () => {
      const chileLaw = await import('../../src/lib/data-lifecycle/chile-law-21719-types');
      const countryPack = await import('../../src/lib/country-pack/country-pack-types');
      const studentMode = await import('../../src/lib/student-mode/student-mode-types');
      const familyMode = await import('../../src/lib/family-mode/family-mode-types');
      const marketplace = await import('../../src/lib/marketplace/marketplace-types');
      const partnerApi = await import('../../src/lib/partner-api/partner-api-types');
      const enterpriseId = await import('../../src/lib/enterprise-identity/enterprise-identity-types');

      expect(chileLaw).toBeDefined();
      expect(countryPack).toBeDefined();
      expect(studentMode).toBeDefined();
      expect(familyMode).toBeDefined();
      expect(marketplace).toBeDefined();
      expect(partnerApi).toBeDefined();
      expect(enterpriseId).toBeDefined();
    });
  });
});
