/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO)
 * Pilot Candidate Population & Gold Benchmark Pilot Unit Tests
 *
 * Provider-Free / Database-Free Invariant Tests.
 */

import { describe, it, expect } from "vitest";
import {
  PILOT_CANDIDATE_SPECS,
  PILOT_DEV_SUITE,
  PILOT_VAL_SUITE,
  buildHiddenHoldoutManifest,
  GOLD_CASE_CONTRACT_HASH_VERSION,
  createGoldCaseContractHash,
} from "@/lib/ai-orchestrator-economics/benchmark/pilot-population";
import { PILOT_BENCHMARK_POLICY } from "@/lib/ai-orchestrator-economics/benchmark/pilot-policy";
import {
  createBenchmarkCanonicalHash,
} from "@/lib/ai-orchestrator-economics/benchmark/hashing";
import {
  evaluateDeterministicAssertion,
} from "@/lib/ai-orchestrator-economics/benchmark/deterministic-engine";
import hiddenManifestJson from "@/lib/ai-orchestrator-economics/benchmark/fixtures/pilot-hidden-holdout-manifest.json";

describe("AIORCH-ECO — Pilot Candidate Population & Provenance Invariants", () => {
  it("defines exactly 3 source-certified Gemini candidates with valid official references", () => {
    expect(PILOT_CANDIDATE_SPECS).toHaveLength(3);

    const modelIds = PILOT_CANDIDATE_SPECS.map((c) => c.providerModelId);
    expect(modelIds).toEqual(["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-3.6-flash"]);

    for (const candidate of PILOT_CANDIDATE_SPECS) {
      expect(candidate.provider).toBe("google_gemini");
      expect(candidate.providerRevision).toBeNull();
      expect(candidate.officialModelStatus).toBe("ACTIVE");
      expect(candidate.officialSourceUrl).toMatch(/^https:\/\/ai\.google\.dev\//);
      expect(candidate.capabilityEvidenceReference).toMatch(/^https:\/\/ai\.google\.dev\//);
      expect(candidate.pricingEvidenceReference).toMatch(/^https:\/\/ai\.google\.dev\//);
      expect(candidate.sourceObservedAt).toBe("2026-09-06T00:00:00.000Z");
    }
  });

  it("verifies all candidates satisfy required pilot capabilities with zero UNKNOWN values", () => {
    for (const candidate of PILOT_CANDIDATE_SPECS) {
      expect(candidate.capabilities.textGeneration).toBe("SUPPORTED");
      expect(candidate.capabilities.structuredOutput).toBe("SUPPORTED");
      expect(candidate.capabilities.jsonModeNative).toBe("SUPPORTED");
      expect(candidate.capabilities.systemInstruction).toBe("SUPPORTED");
      expect(candidate.capabilities.toolCalling).toBe("SUPPORTED");
      expect(candidate.capabilities.multimodal).toBe("SUPPORTED");
      expect(candidate.capabilities.contextWindowTokens).toBeGreaterThanOrEqual(1000000);
      expect(candidate.capabilities.maxOutputTokens).toBeGreaterThanOrEqual(65536);
    }
  });

  it("verifies authoritative price snapshot numbers are positive and traceable", () => {
    for (const candidate of PILOT_CANDIDATE_SPECS) {
      expect(candidate.pricing.inputCostPer1mUsd).toBeGreaterThan(0);
      expect(candidate.pricing.outputCostPer1mUsd).toBeGreaterThan(0);
      expect(candidate.pricing.cachedInputCostPer1mUsd).toBeGreaterThan(0);
      expect(candidate.pricing.costBasisSource).toBe("https://ai.google.dev/gemini-api/docs/pricing");
      expect(candidate.pricing.costBasisVersion).toBe("2026-09-01");
      expect(candidate.pricing.effectiveFrom).toBe("2026-09-01T00:00:00.000Z");
    }
  });
});

describe("AIORCH-ECO — Pilot Gold Benchmark Datasets (Dev, Val, Holdout)", () => {
  const EXPECTED_PILOT_ROUTING_KEYS = [
    "reinforcement.generate:ahorro:generator",
    "question_bank.generate:standard:generator",
    "monthly_planning.analyze_document:ahorro:generator",
  ];

  it("verifies Dev Suite has 3 cases matching the 3 pilot keys", () => {
    expect(PILOT_DEV_SUITE.suiteId).toBe("pilot-dev-suite");
    expect(PILOT_DEV_SUITE.cases).toHaveLength(3);

    const devKeys = PILOT_DEV_SUITE.cases.map((c) => c.routingDecisionKey);
    expect(devKeys).toEqual(EXPECTED_PILOT_ROUTING_KEYS);

    for (const c of PILOT_DEV_SUITE.cases) {
      expect(c.inputFixture.prompt.length).toBeGreaterThan(10);
      expect(c.deterministicAssertions.length).toBeGreaterThanOrEqual(4);
      expect(c.requiredCapabilities).toContain("textGeneration");
      expect(c.requiredCapabilities).toContain("structuredOutput");
    }
  });

  it("verifies Val Suite has 3 cases matching the 3 pilot keys and non-identical to Dev", () => {
    expect(PILOT_VAL_SUITE.suiteId).toBe("pilot-val-suite");
    expect(PILOT_VAL_SUITE.cases).toHaveLength(3);

    const valKeys = PILOT_VAL_SUITE.cases.map((c) => c.routingDecisionKey);
    expect(valKeys).toEqual(EXPECTED_PILOT_ROUTING_KEYS);

    for (let i = 0; i < 3; i++) {
      const devCase = PILOT_DEV_SUITE.cases[i];
      const valCase = PILOT_VAL_SUITE.cases[i];

      expect(devCase.caseId).not.toBe(valCase.caseId);
      expect(devCase.inputFixture.prompt).not.toBe(valCase.inputFixture.prompt);

      const devHash = createBenchmarkCanonicalHash(devCase.inputFixture);
      const valHash = createBenchmarkCanonicalHash(valCase.inputFixture);
      expect(devHash).not.toBe(valHash);
    }
  });

  it("verifies Hidden Holdout Manifest has 3 distinct cases matching the 3 pilot keys", () => {
    const manifest = buildHiddenHoldoutManifest();
    expect(manifest.suiteId).toBe("pilot-hidden-holdout-suite");
    expect(manifest.cases).toHaveLength(3);
    expect(manifest.suiteHash).toBeDefined();

    const holdoutKeys = manifest.cases.map((c) => c.routingDecisionKey);
    expect(holdoutKeys).toEqual(EXPECTED_PILOT_ROUTING_KEYS);

    for (let i = 0; i < 3; i++) {
      const devCase = PILOT_DEV_SUITE.cases[i];
      const valCase = PILOT_VAL_SUITE.cases[i];
      const holdoutCase = manifest.cases[i];

      expect(holdoutCase.caseId).not.toBe(devCase.caseId);
      expect(holdoutCase.caseId).not.toBe(valCase.caseId);

      const devHash = createBenchmarkCanonicalHash(devCase.inputFixture);
      const valHash = createBenchmarkCanonicalHash(valCase.inputFixture);

      expect(holdoutCase.fixtureHash).not.toBe(devHash);
      expect(holdoutCase.fixtureHash).not.toBe(valHash);
      expect(holdoutCase.goldCaseContractHash).toBeDefined();
      expect(holdoutCase.goldCaseContractHashVersion).toBe(1);
    }
  });

  it("verifies Hidden Holdout Manifest contains zero prompt secrets", () => {
    const manifest = buildHiddenHoldoutManifest();
    expect(manifest.suiteId).toBe("pilot-hidden-holdout-suite");
    expect(manifest.cases).toHaveLength(3);

    const manifestString = JSON.stringify(manifest);
    expect(manifestString).not.toContain("prompt");
    expect(manifestString).not.toContain("systemInstruction");
    expect(manifestString).not.toContain("inputFixture");

    const fileManifestString = JSON.stringify(hiddenManifestJson);
    expect(fileManifestString).not.toContain("prompt");
    expect(fileManifestString).not.toContain("systemInstruction");
    expect(fileManifestString).not.toContain("inputFixture");
  });
});

describe("AIORCH-ECO — Deterministic Evaluation on Pilot Cases", () => {
  it("evaluates reinforcement case assertions against valid output", () => {
    const devCase = PILOT_DEV_SUITE.cases[0];
    const validJsonOutput = JSON.stringify({
      exercises: [
        {
          question: "¿Cuál de las siguientes fracciones es equivalente a 1/2?",
          options: ["2/4", "1/3", "3/5", "2/3"],
          correct_index: 0,
          explanation: "Multiplicando numerador y denominador por 2 obtenemos 2/4.",
        },
        {
          question: "¿Cuál de las siguientes fracciones es equivalente a 2/3?",
          options: ["4/6", "1/3", "3/5", "2/4"],
          correct_index: 0,
          explanation: "Multiplicando numerador y denominador por 2 obtenemos 4/6.",
        },
        {
          question: "¿Cuál de las siguientes fracciones es equivalente a 3/4?",
          options: ["6/8", "1/2", "2/3", "3/5"],
          correct_index: 0,
          explanation: "Multiplicando numerador y denominador por 2 obtenemos 6/8.",
        },
      ],
    });

    const results = devCase.deterministicAssertions.map((a) =>
      evaluateDeterministicAssertion(a, validJsonOutput)
    );
    expect(results).toHaveLength(5);
    expect(results.every((r) => r.passed)).toBe(true);
    expect(results.every((r) => !r.isHardGate || r.passed)).toBe(true);
  });

  it("fails hard gate when forbidden markers or invalid json is returned", () => {
    const devCase = PILOT_DEV_SUITE.cases[0];
    const invalidFencedOutput = "```json\n" + JSON.stringify({ exercises: [] }) + "\n```";

    const results = devCase.deterministicAssertions.map((a) =>
      evaluateDeterministicAssertion(a, invalidFencedOutput)
    );
    expect(results.every((r) => !r.isHardGate || r.passed)).toBe(false);
  });
});

describe("AIORCH-ECO — Pilot Benchmark Policy Contracts", () => {
  it("contains explicit, bounded numeric constants for the pilot run", () => {
    expect(PILOT_BENCHMARK_POLICY.policyVersion).toBe(2);
    expect(PILOT_BENCHMARK_POLICY.datasetSplits.developmentRatio).toBe(0.34);
    expect(PILOT_BENCHMARK_POLICY.datasetSplits.validationRatio).toBe(0.33);
    expect(PILOT_BENCHMARK_POLICY.datasetSplits.hiddenHoldoutRatio).toBe(0.33);
    expect(PILOT_BENCHMARK_POLICY.maxCostPerRunUsd).toBe(0.50);
    expect(PILOT_BENCHMARK_POLICY.maxTokensPerRun).toBe(200000);
    expect(PILOT_BENCHMARK_POLICY.minSampleSizePerRoutingKey).toBe(3);

    // Ensure all 3 pilot keys use ABSOLUTE_ONLY (no pairwise required)
    expect(PILOT_BENCHMARK_POLICY.comparisonModes["reinforcement.generate:ahorro:generator"]).toBe("ABSOLUTE_ONLY");
    expect(PILOT_BENCHMARK_POLICY.comparisonModes["question_bank.generate:standard:generator"]).toBe("ABSOLUTE_ONLY");
    expect(PILOT_BENCHMARK_POLICY.comparisonModes["monthly_planning.analyze_document:ahorro:generator"]).toBe("ABSOLUTE_ONLY");

    const policyHash = createBenchmarkCanonicalHash(PILOT_BENCHMARK_POLICY);
    expect(policyHash).toBeDefined();
    expect(policyHash.length).toBe(64);
  });
});

describe("AIORCH-ECO — Gold Case Contract Hashing vs Input Payload Hashing", () => {
  const sampleCase = {
    caseId: "dev-reinforcement-fractions-01",
    caseVersion: 1,
    routingDecisionKey: "reinforcement.generate:ahorro:generator",
    difficulty: "STANDARD",
    taxonomyTag: "math-fractions-equivalent",
    inputFixture: {
      prompt: "Genera una guía de matemáticas.",
      systemInstruction: "Eres un asistente pedagógico.",
    },
    deterministicAssertions: [
      { assertionId: "a1", category: "VALID_JSON", isHardGate: true },
    ],
    requiredCapabilities: ["textGeneration", "structuredOutput"],
    privacyClassification: "SYNTHETIC_PEDAGOGICAL_DATA",
  };

  it("proves same complete Gold contract produces same contract hash", () => {
    const hash1 = createGoldCaseContractHash(sampleCase, "dev");
    const hash2 = createGoldCaseContractHash(sampleCase, "dev");
    expect(hash1).toBe(hash2);
    expect(GOLD_CASE_CONTRACT_HASH_VERSION).toBe(1);
  });

  it("proves property ordering changes in case object produce same canonical contract hash", () => {
    const reorderedCase = {
      privacyClassification: "SYNTHETIC_PEDAGOGICAL_DATA",
      taxonomyTag: "math-fractions-equivalent",
      caseVersion: 1,
      requiredCapabilities: ["textGeneration", "structuredOutput"],
      caseId: "dev-reinforcement-fractions-01",
      routingDecisionKey: "reinforcement.generate:ahorro:generator",
      deterministicAssertions: [
        { isHardGate: true, category: "VALID_JSON", assertionId: "a1" },
      ],
      inputFixture: {
        systemInstruction: "Eres un asistente pedagógico.",
        prompt: "Genera una guía de matemáticas.",
      },
      difficulty: "STANDARD",
    };

    const hash1 = createGoldCaseContractHash(sampleCase, "dev");
    const hash2 = createGoldCaseContractHash(reorderedCase, "dev");
    expect(hash1).toBe(hash2);
  });

  it("proves prompt/input change produces different contract hash AND different payload hash", () => {
    const modifiedInputCase = {
      ...sampleCase,
      inputFixture: {
        prompt: "Genera una guía de matemáticas modificada.",
        systemInstruction: "Eres un asistente pedagógico.",
      },
    };

    const payloadHash1 = createBenchmarkCanonicalHash(sampleCase.inputFixture);
    const payloadHash2 = createBenchmarkCanonicalHash(modifiedInputCase.inputFixture);
    expect(payloadHash1).not.toBe(payloadHash2);

    const contractHash1 = createGoldCaseContractHash(sampleCase, "dev");
    const contractHash2 = createGoldCaseContractHash(modifiedInputCase, "dev");
    expect(contractHash1).not.toBe(contractHash2);
  });

  it("proves assertion change produces different contract hash while payload hash remains UNCHANGED", () => {
    const modifiedAssertionsCase = {
      ...sampleCase,
      deterministicAssertions: [
        { assertionId: "a1", category: "VALID_JSON", isHardGate: true },
        { assertionId: "a2", category: "REQUIRED_FIELDS", isHardGate: true, requiredFields: ["exercises"] },
      ],
    };

    const payloadHash1 = createBenchmarkCanonicalHash(sampleCase.inputFixture);
    const payloadHash2 = createBenchmarkCanonicalHash(modifiedAssertionsCase.inputFixture);
    // Input payload hash is identical
    expect(payloadHash1).toBe(payloadHash2);

    // But Gold Case Contract Hash differs!
    const contractHash1 = createGoldCaseContractHash(sampleCase, "dev");
    const contractHash2 = createGoldCaseContractHash(modifiedAssertionsCase, "dev");
    expect(contractHash1).not.toBe(contractHash2);
  });

  it("proves privacy classification change produces different contract hash", () => {
    const caseWithOldPrivacy = {
      ...sampleCase,
      privacyClassification: "PUBLIC_EDUCATIONAL_CONTENT",
    };
    const contractHash1 = createGoldCaseContractHash(sampleCase, "dev");
    const contractHash2 = createGoldCaseContractHash(caseWithOldPrivacy, "dev");
    expect(contractHash1).not.toBe(contractHash2);
  });

  it("proves required capability change produces different contract hash", () => {
    const modifiedCapCase = {
      ...sampleCase,
      requiredCapabilities: ["textGeneration", "structuredOutput", "multimodal"],
    };
    const contractHash1 = createGoldCaseContractHash(sampleCase, "dev");
    const contractHash2 = createGoldCaseContractHash(modifiedCapCase, "dev");
    expect(contractHash1).not.toBe(contractHash2);
  });

  it("proves routing key change produces different contract hash", () => {
    const modifiedKeyCase = {
      ...sampleCase,
      routingDecisionKey: "question_bank.generate:standard:generator",
    };
    const contractHash1 = createGoldCaseContractHash(sampleCase, "dev");
    const contractHash2 = createGoldCaseContractHash(modifiedKeyCase, "dev");
    expect(contractHash1).not.toBe(contractHash2);
  });

  it("proves dataset split change produces different contract hash", () => {
    const contractHashDev = createGoldCaseContractHash(sampleCase, "dev");
    const contractHashVal = createGoldCaseContractHash(sampleCase, "val");
    expect(contractHashDev).not.toBe(contractHashVal);
  });

  it("proves human-only metadata (reviewer notes, decision, boundedEvidenceClaim) has NO effect on contract hash", () => {
    const caseWithExtraMetadata = {
      ...sampleCase,
      reviewerNotes: "These notes were added by reviewer Jorge on 2026-09-06",
      humanDecision: "APPROVED",
      validationTimestamp: "2026-09-06T12:00:00Z",
      boundedEvidenceClaim: "Development-set structural benchmark evidence.",
    };
    const contractHash1 = createGoldCaseContractHash(sampleCase, "dev");
    const contractHash2 = createGoldCaseContractHash(caseWithExtraMetadata, "dev");
    expect(contractHash1).toBe(contractHash2);
  });

  it("verifies retired holdout hashes differ from newly rotated holdout hashes", () => {
    const RETIRED_HOLDOUT_PAYLOAD_HASHES = [
      // V1/V2 retired
      "f51d49131632ffa9e4c4a86c30bac90d1f59c3be19b8c5fd0999da89f2e532f0",
      "c3225c6feba84dc00a3c08a84303393e64a5609a301973635cf1940d5f4b9e03",
      "8b844a1541ba4ef4c88003418f8e5c652ecb6c15affdbf7cd0d5337cda8df2e8",
      // V3 retired
      "73a62e1b6d7df40ca96db5a0a090dc8f45b7f1876bf2756da94bbdeb0b16b185",
      "bf5c1329c3d2cd6a8dbe64711cde0e80bef32b776206914feea3a7f3d56a4fe8",
      "5b016152c08fcfffa014a4214dd4105383f19929c331c0cf6c339f4f4c4bdcfb",
    ];
    const RETIRED_HOLDOUT_CONTRACT_HASHES = [
      // V1/V2 retired
      "c9a1991c4303c3f5952e41c3a1cdd8b663a7cef9ba305b8931b9f744e5feb2e7",
      "f2891328419995ea8d6ec27c7ce2713b1e6e64fa3237a44e7bf0214f39a2ccf3",
      "58feb4b5230f108ccb7f04a6f7d1d6252b92eb5dd898219932a66bd096443a8e",
      // V3 retired
      "96990294b87237f42db91d520a5bbe9d8754f455bbe55157d1d1c37b283f5e82",
      "7352cc3fe327ec7f84862fd4f5c61f76805655c3fe5858fbeecb884ecc9cfb17",
      "09296f14074fc228680626c235a9d00d73c69be5b33b19ef7e0c19340e22eed3",
    ];

    const manifest = buildHiddenHoldoutManifest();
    expect(manifest.cases).toHaveLength(3);

    for (let i = 0; i < 3; i++) {
      const activeCase = manifest.cases[i];
      expect(activeCase.caseVersion).toBe(2);
      expect(RETIRED_HOLDOUT_PAYLOAD_HASHES).not.toContain(activeCase.fixtureHash);
      expect(RETIRED_HOLDOUT_CONTRACT_HASHES).not.toContain(activeCase.goldCaseContractHash);
    }
  });
});
