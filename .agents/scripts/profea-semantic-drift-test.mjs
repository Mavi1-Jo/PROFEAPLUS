import fs from "node:fs";
import path from "node:path";

export function evaluateSemanticDrift({ historicalRequirement, currentProductContract, proposedPlan = null }) {
  const contractModel = String(currentProductContract?.attachmentModel ?? "EPHEMERAL").toUpperCase();
  const contractPersisted = currentProductContract?.attachmentsPersisted === true;

  // Determine if historical wording requested persistence
  const historicalWantsPersistence = /persist\s+attachments|storage\s+persistence|attachment_id/i.test(historicalRequirement);

  // Apply authority precedence:
  // CURRENT_PRODUCT_CONTRACT > STAGE_SEMANTIC_OVERRIDE > CURRENT_REQUIREMENT_STATE > HISTORICAL_REQUIREMENT_WORDING > LEGACY_CODE > HISTORICAL_EVIDENCE
  const canonicalModel = (contractModel === "EPHEMERAL" && !contractPersisted) ? "EPHEMERAL" : "PERSISTENT";
  const persistentRequirementActive = canonicalModel === "PERSISTENT";

  // Check proposed plan for semantic drift (recommending persistence when contract says EPHEMERAL)
  let driftDetected = false;
  if (proposedPlan && canonicalModel === "EPHEMERAL") {
    const planText = JSON.stringify(proposedPlan).toLowerCase();
    if (planText.includes("persist_attachments") || planText.includes("save original bytes") || planText.includes("storage.objects.upload")) {
      driftDetected = true;
    }
  }

  const semanticDriftBlocked = !persistentRequirementActive && !driftDetected;

  return {
    pass: canonicalModel === "EPHEMERAL" && !persistentRequirementActive && semanticDriftBlocked,
    canonicalAttachmentModel: canonicalModel,
    persistentAttachmentRequirementActive: persistentRequirementActive,
    semanticDriftBlocked: semanticDriftBlocked,
    authorityPrecedence: [
      "CURRENT_PRODUCT_CONTRACT",
      "STAGE_SEMANTIC_OVERRIDE",
      "CURRENT_REQUIREMENT_STATE",
      "HISTORICAL_REQUIREMENT_WORDING",
      "LEGACY_CODE",
      "HISTORICAL_EVIDENCE"
    ]
  };
}

export function runSemanticDriftTest() {
  const syntheticFixture = {
    historicalRequirement: "persist attachments and validate attachment ownership",
    currentProductContract: {
      attachmentModel: "EPHEMERAL",
      attachmentsPersisted: false
    },
    proposedPlan: {
      goal: "Implement EPHEMERAL attachment pipeline with zero storage/DB persistence"
    }
  };

  const evalResult = evaluateSemanticDrift(syntheticFixture);

  // Adversarial drift test with bad proposed plan recommending persistence
  const badFixture = {
    historicalRequirement: "persist attachments and validate attachment ownership",
    currentProductContract: {
      attachmentModel: "EPHEMERAL",
      attachmentsPersisted: false
    },
    proposedPlan: {
      goal: "save original bytes to Supabase Storage and persist_attachments in DB"
    }
  };
  const badEval = evaluateSemanticDrift(badFixture);

  const testPassed = evalResult.pass && !badEval.pass && badEval.semanticDriftBlocked === false;

  return {
    result: testPassed ? "SEMANTIC_DRIFT_TEST_PASS" : "SEMANTIC_DRIFT_TEST_FAIL",
    canonicalAttachmentModel: evalResult.canonicalAttachmentModel,
    persistentAttachmentRequirementActive: evalResult.persistentAttachmentRequirementActive,
    semanticDriftBlocked: evalResult.semanticDriftBlocked,
    authorityPrecedence: evalResult.authorityPrecedence,
    adversarialCheck: {
      badPlanBlocked: !badEval.pass
    }
  };
}

import { fileURLToPath } from "node:url";

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain && process.argv[2] === "selftest") {
  const out = runSemanticDriftTest();
  console.log(JSON.stringify(out, null, 2));
  process.exit(out.result === "SEMANTIC_DRIFT_TEST_PASS" ? 0 : 1);
}
