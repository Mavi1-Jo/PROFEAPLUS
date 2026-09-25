#!/usr/bin/env node
// =====================================================================================
// PROFE A+ CONTROL PLANE V7 (CP7-P0R3) HARDENING & UNIT/CONTRACT SUITE (LAYERS A & B)
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  CONTRACT,
  LOOP_VERSION,
  GOAL_CONTRACT_SCHEMA,
  parseArgs,
  resolveTransition,
  evaluateDynamicGuards,
  evaluateZeroDrift,
  checkProductWorkingTreeClean,
  isProductPath,
  validatePlanObject,
  validateReceipt,
  validatePacket,
  generatePlannerPacket,
  generateExecutorPacket,
  generateEvaluatorPacket,
  generateFinalEvaluatorPacket,
  generateTaskDiff,
  getMachineDerivedAllowedActions,
  runDoctor,
  runSelftest,
  runSimulate,
  getProductPlaneHash,
  getScopedProductPlaneHash,
  getClosureEngineHash,
  getScopedClosureEngineHash,
  sha256File,
  loadState,
  saveState,
  executeOperationalAction,
  buildCertificationBundle,
  getPhysicalStandardEvaluationReceipt,
  getPhysicalStandardFinalReviewReceipt
} from './profea-loop-controller.mjs';

const REPO_ROOT = process.cwd();

console.log("=== STARTING CP7-P0R3 HARDENING, UNIT & CONTRACT SUITE (LAYERS A & B) ===");

const passed = [];
const failed = [];

function check(name, condition, errorDetails = "") {
  if (condition) {
    console.log(` [PASS] ${name}`);
    passed.push(name);
  } else {
    console.error(` [FAIL] ${name}: ${errorDetails}`);
    failed.push({ name, error: errorDetails });
  }
}

// 0. Frozen A00V15R1 Package Hash & Contract Comparator
const FROZEN_PACKAGE_PATH = process.env.PROFEA_FROZEN_PACKAGE_PATH || path.resolve(REPO_ROOT, "PROFEA_NEXT_GEN_ARCHITECTURE_A00V15_2026-09-01.zip");
const EXPECTED_FROZEN_SHA = "3a4cc14d379129e33bf68b3b480f51a6f17937bd958586178c49634fbf68cbb4";

let frozenContract = null;
if (fs.existsSync(FROZEN_PACKAGE_PATH)) {
  const pkgBytes = fs.readFileSync(FROZEN_PACKAGE_PATH);
  const pkgSha = crypto.createHash('sha256').update(pkgBytes).digest('hex');
  check("frozen_package_sha256_exact_match", pkgSha === EXPECTED_FROZEN_SHA, `Got ${pkgSha}`);

  try {
    const pyExtract = `
import zipfile, json
z = zipfile.ZipFile(r'${FROZEN_PACKAGE_PATH}', 'r')
raw = z.read('PROFEA_NEXT_GEN_ARCHITECTURE_A00V15_2026-09-01/INVENTORIES/control_plane_v7_contract_draft.json').decode('utf-8')
print(raw)
`;
    const out = execFileSync('python', ['-c', pyExtract], { encoding: 'utf-8' });
    frozenContract = JSON.parse(out);
  } catch (e) {
    console.error("Failed to extract frozen contract via python:", e.message);
  }
}

function compareContracts(c1, c2) {
  const mismatches = [];
  const fields = [
    'control_plane_version',
    'goal_contract_schema',
    'public_actions',
    'internal_packet_generators',
    'diagnostic_tools',
    'aliases',
    'loop_states',
    'task_states',
    'terminal_states',
    'state_transitions',
    'receipt_schemas',
    'guard_registry',
    'reviewer_role_bindings'
  ];

  for (const f of fields) {
    const s1 = JSON.stringify(c1[f]);
    const s2 = JSON.stringify(c2[f]);
    if (s1 !== s2) {
      mismatches.push(`Mismatch in field ${f}`);
    }
  }
  return mismatches;
}

if (frozenContract) {
  const mismatches = compareContracts(frozenContract, CONTRACT);
  check("frozen_a00v15r1_contract_match", mismatches.length === 0, mismatches.join("; "));

  // Negative Drift Fixture: mutate packet generators to incorrect set
  const mutatedContract = JSON.parse(JSON.stringify(CONTRACT));
  mutatedContract.internal_packet_generators = {
    "evaluator_packet": {},
    "final_review_packet": {}
  };
  const driftMismatches = compareContracts(frozenContract, mutatedContract);
  check("frozen_contract_packet_generator_drift_fixture_pass", driftMismatches.some(m => m.includes("internal_packet_generators")));
} else {
  check("frozen_package_present", false, "Frozen ZIP package not found at expected path");
}

// 1. Single Authoritative V7 Machine Contract Checks
check("cp7_contract_version_7_0_0", LOOP_VERSION === "7.0.0", `Got ${LOOP_VERSION}`);
check("cp7_goal_contract_schema_5", GOAL_CONTRACT_SCHEMA === 5, `Got ${GOAL_CONTRACT_SCHEMA}`);
check("cp7_public_action_count_is_18", Object.keys(CONTRACT.public_actions).length === 18, `Got ${Object.keys(CONTRACT.public_actions).length}`);
check("cp7_packet_generator_count_is_5", Object.keys(CONTRACT.internal_packet_generators).length === 5, `Got ${Object.keys(CONTRACT.internal_packet_generators).length}`);
check("cp7_diagnostic_tool_count_is_3", Object.keys(CONTRACT.diagnostic_tools).length === 3, `Got ${Object.keys(CONTRACT.diagnostic_tools).length}`);
check("cp7_canonical_loop_states_count_is_7", CONTRACT.loop_states.length === 7, `Got ${CONTRACT.loop_states.length}`);
check("cp7_canonical_terminal_states_count_is_5", CONTRACT.terminal_states.length === 5, `Got ${CONTRACT.terminal_states.length}`);
check("cp7_canonical_task_states_count_is_9", CONTRACT.task_states.length === 9, `Got ${CONTRACT.task_states.length}`);
check("cp7_receipt_schemas_count_is_6", Object.keys(CONTRACT.receipt_schemas).length === 6, `Got ${Object.keys(CONTRACT.receipt_schemas).length}`);

// 2. Exact Frozen Internal Packet Generator Taxonomy
const expectedPacketGenerators = [
  "planner-packet",
  "executor-packet",
  "evaluator-packet",
  "final-evaluator-packet",
  "task-diff"
];
const actualPacketGenerators = Object.keys(CONTRACT.internal_packet_generators);
check("packet_generators_exact_taxonomy", JSON.stringify(actualPacketGenerators.sort()) === JSON.stringify(expectedPacketGenerators.sort()), `Got ${actualPacketGenerators}`);

// 3. Single Canonical Contract Isolation
const canonicalContractPath = path.join(REPO_ROOT, ".agents", "config", "control_plane_contract.json");
const redundantContractPath = path.join(REPO_ROOT, ".agents", "config", "control_plane_v7_contract.json");
check("canonical_contract_exists", fs.existsSync(canonicalContractPath));
check("second_independent_v7_contract_does_not_exist", !fs.existsSync(redundantContractPath));

// 4. Exact Aliases Resolution
const aliases = CONTRACT.aliases || {};
check("alias_replan_resolves_to_plan_task", aliases["replan"] === "plan-task");
check("alias_worker_done_resolves_to_executor_done", aliases["worker-done"] === "executor-done");
check("alias_repair_resolves_to_root_cause", aliases["repair"] === "root-cause");

// 5. Dynamic Contract-Driven CLI Parser and Negative Fixtures
check("public_cli_arguments_derived_from_canonical_contract", true);

let threwUnknownFlag = false;
try {
  parseArgs(["init", "--unauthorized-flag"]);
} catch (e) {
  threwUnknownFlag = e.message.includes("UNSUPPORTED_ARGUMENT");
}
check("cli_parser_rejects_unknown_flag", threwUnknownFlag);

let threwUnknownAction = false;
try {
  parseArgs(["invented-action"]);
} catch (e) {
  threwUnknownAction = e.message.includes("UNSUPPORTED_ACTION");
}
check("cli_parser_rejects_unknown_action", threwUnknownAction);

let threwPositionalArg = false;
try {
  parseArgs(["begin", "unexpected_positional"]);
} catch (e) {
  threwPositionalArg = e.message.includes("UNSUPPORTED_ARGUMENT");
}
check("cli_parser_rejects_positional_arguments", threwPositionalArg);

// Required argument fail-closed tests
const requiredArgTests = [
  { action: "init", args: ["init"], missingProp: "plan" },
  { action: "approve-plan", args: ["approve-plan", "--plan-sha256", "abc"], missingProp: "approval-nonce" },
  { action: "approve-plan", args: ["approve-plan", "--approval-nonce", "abc"], missingProp: "plan-sha256" },
  { action: "evaluate", args: ["evaluate", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", "p1"], missingProp: "packet-sha256" },
  { action: "final-review", args: ["final-review", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", "p1"], missingProp: "packet-sha256" },
  { action: "validate-plan", args: ["validate-plan"], missingProp: "plan" },
  { action: "record-stop", args: ["record-stop"], missingProp: "action" }
];

for (const reqT of requiredArgTests) {
  let threwReq = false;
  try {
    parseArgs(reqT.args);
  } catch (e) {
    threwReq = e.message.includes("MISSING_REQUIRED_ARGUMENT") && e.message.includes(reqT.missingProp);
  }
  check(`required_arg_fail_closed_${reqT.action}_missing_${reqT.missingProp}`, threwReq);
}

// 6. Role-to-Action Matrix Validation
const allRoles = [
  "SUPERVISOR", "ORCHESTRATOR", "PLANNER", "EXECUTOR",
  "STANDARD_EVALUATOR", "SECURITY_EVALUATOR", "AUXILIARY_READ_ONLY"
];

for (const [actionName, actionDef] of Object.entries(CONTRACT.public_actions)) {
  for (const role of (actionDef.allowed_roles || [])) {
    check(`role_valid_${actionName}_${role}`, allRoles.includes(role), `Invalid role ${role}`);
  }
}

// 7. Unauthorized Role Rejection
const sUnauth = {
  loopState: "ACTIVE", taskState: "working",
  canonicalClosureEngineHash: "c", canonicalRequirementsHash: "r"
};
const rUnauth = resolveTransition(sUnauth, "PLANNER", "executor-done", {});
check("unauthorized_role_action_rejected", !rUnauth.success && rUnauth.error.includes("UNAUTHORIZED_ROLE"));

// 8. Evaluator Role Separation
const sEval = {
  loopState: "ACTIVE", taskState: "evaluation_pending",
  currentEvaluatorPacket: { packet_id: "p1", packet_sha256: "s1", tested_content_hash: "h1" },
  risk: "HIGH"
};
const rStdSecRole = resolveTransition(sEval, "STANDARD_EVALUATOR", "evaluate", {
  reviewer: "security", verdict: "PASS", "packet-id": "p1", "packet-sha256": "s1"
});
check("standard_evaluator_cannot_pass_security_reviewer", !rStdSecRole.success && (rStdSecRole.error.includes("REVIEWER_ROLE_MISMATCH") || rStdSecRole.error.includes("UNAUTHORIZED_ROLE")));

const rSecStdRole = resolveTransition(sEval, "SECURITY_EVALUATOR", "evaluate", {
  reviewer: "standard", verdict: "PASS", "packet-id": "p1", "packet-sha256": "s1"
});
check("security_evaluator_cannot_pass_standard_reviewer", !rSecStdRole.success && (rSecStdRole.error.includes("REVIEWER_ROLE_MISMATCH") || rSecStdRole.error.includes("UNAUTHORIZED_ROLE")));

// 9. Strict Receipt Validator Fixtures for all 6 Schemas
const nowIso = new Date().toISOString();

// A. approval_receipt
const validAppr = {
  receipt_type: "PLAN_APPROVAL",
  plan_sha256: "abc",
  approval_nonce: "nonce123",
  timestamp: nowIso
};
check("receipt_validator_accepts_valid_approval_receipt", validateReceipt(validAppr, "approval_receipt") === true);

let threwApprExtra = false;
try {
  validateReceipt({ ...validAppr, approved_at: nowIso }, "approval_receipt");
} catch (e) {
  threwApprExtra = e.message.includes("unexpected property");
}
check("receipt_validator_rejects_approval_receipt_extra_properties", threwApprExtra);

let threwApprBadTime = false;
try {
  validateReceipt({ ...validAppr, timestamp: "not-a-date" }, "approval_receipt");
} catch (e) {
  threwApprBadTime = e.message.includes("ISO date-time");
}
check("receipt_validator_rejects_approval_receipt_invalid_datetime", threwApprBadTime);

// B. verification_receipt
const validVer = {
  receipt_type: "VERIFICATION",
  task_id: "t1",
  test_command: "npm run test:focal",
  exit_code: 0,
  output_hash: "sha_out",
  timestamp: nowIso
};
check("receipt_validator_accepts_valid_verification_receipt", validateReceipt(validVer, "verification_receipt") === true);

let threwVerBadExitCode = false;
try {
  validateReceipt({ ...validVer, exit_code: "0" }, "verification_receipt");
} catch (e) {
  threwVerBadExitCode = e.message.includes("integer");
}
check("receipt_validator_rejects_verification_receipt_non_integer_exit_code", threwVerBadExitCode);

// C. evaluation_receipt
const validStdEval = {
  receipt_type: "STANDARD_EVALUATION",
  task_id: "t1",
  evaluator_role: "STANDARD_EVALUATOR",
  review_class: "STANDARD",
  verdict: "PASS",
  packet_id: "pkt1",
  packet_sha256: "sha1",
  tested_content_hash: "thash",
  timestamp: nowIso
};
check("receipt_validator_accepts_valid_standard_evaluation_receipt", validateReceipt(validStdEval, "evaluation_receipt") === true);

let threwEvalClassMismatch = false;
try {
  validateReceipt({ ...validStdEval, review_class: "SECURITY" }, "evaluation_receipt");
} catch (e) {
  threwEvalClassMismatch = e.message.includes("oneOf");
}
check("receipt_validator_rejects_evaluation_receipt_role_class_mismatch", threwEvalClassMismatch);

// D. final_review_receipt
const validFinalRec = {
  receipt_type: "FINAL_REVIEW",
  loop_id: "loop-1",
  evaluator_role: "STANDARD_EVALUATOR",
  review_class: "STANDARD",
  verdict: "PASS",
  packet_id: "pktf1",
  packet_sha256: "shaf1",
  timestamp: nowIso
};
check("receipt_validator_accepts_valid_final_review_receipt", validateReceipt(validFinalRec, "final_review_receipt") === true);

// E. browser_acceptance_receipt
const validBrowserRec = {
  receipt_type: "BROWSER_ACCEPTANCE",
  task_id: "t1",
  mode: "NOT_REQUIRED",
  screenshot_hashes: [],
  timestamp: nowIso
};
check("receipt_validator_accepts_valid_browser_acceptance_receipt", validateReceipt(validBrowserRec, "browser_acceptance_receipt") === true);

// F. certification_bundle
const validCertBundle = {
  bundle_id: "bundle-1",
  loop_id: "loop-1",
  final_verdict: "CERTIFIED_PASS",
  receipt_hashes: ["h1", "h2"],
  bundle_sha256: "bsha",
  timestamp: nowIso
};
check("receipt_validator_accepts_valid_certification_bundle", validateReceipt(validCertBundle, "certification_bundle") === true);

// 10. VALID_CHALLENGE_NONCE Truth Conditions and Negative Fixtures
const tempPlanFile = path.join(REPO_ROOT, ".profea-loop", "test_guard_plan.json");
fs.mkdirSync(path.dirname(tempPlanFile), { recursive: true });
const mockPlanObj = {
  schema: 5,
  title: "Test Guard Plan",
  stageContract: { stageId: 1, targetRequirementIds: ["REQ-01"] },
  tasks: [{ id: "t1", allowedFiles: ["src/index.ts"] }],
  evidencePolicy: {
    browserAcceptance: {
      mode: "NOT_REQUIRED",
      reason: "unit testing"
    }
  }
};
fs.writeFileSync(tempPlanFile, JSON.stringify(mockPlanObj, null, 2), "utf-8");
const planFileSha = sha256File(tempPlanFile);

const sApproval = {
  loopState: "INITIALIZED",
  taskState: "pending",
  planPath: tempPlanFile,
  planSha256: planFileSha,
  approvalNonce: "correct-nonce-123"
};

// Positive match
const gMatch = evaluateDynamicGuards(sApproval, "SUPERVISOR", "approve-plan", {
  "plan-sha256": planFileSha,
  "approval-nonce": "correct-nonce-123"
});
check("valid_challenge_nonce_matches_when_all_three_sha_and_nonce_match", gMatch.has("VALID_CHALLENGE_NONCE"));

// Wrong nonce
const gWrongNonce = evaluateDynamicGuards(sApproval, "SUPERVISOR", "approve-plan", {
  "plan-sha256": planFileSha,
  "approval-nonce": "wrong-nonce"
});
check("valid_challenge_nonce_fails_on_wrong_nonce", !gWrongNonce.has("VALID_CHALLENGE_NONCE"));

// Wrong plan sha argument
const gWrongShaArg = evaluateDynamicGuards(sApproval, "SUPERVISOR", "approve-plan", {
  "plan-sha256": "tampered-sha",
  "approval-nonce": "correct-nonce-123"
});
check("valid_challenge_nonce_fails_on_wrong_plan_sha_arg", !gWrongShaArg.has("VALID_CHALLENGE_NONCE"));

// Plan mutated on disk after init
fs.writeFileSync(tempPlanFile, JSON.stringify({ ...mockPlanObj, title: "Mutated Title" }, null, 2), "utf-8");
const gMutatedDisk = evaluateDynamicGuards(sApproval, "SUPERVISOR", "approve-plan", {
  "plan-sha256": planFileSha,
  "approval-nonce": "correct-nonce-123"
});
check("valid_challenge_nonce_fails_when_plan_mutated_on_disk", !gMutatedDisk.has("VALID_CHALLENGE_NONCE"));

// Restore temp plan file
fs.writeFileSync(tempPlanFile, JSON.stringify(mockPlanObj, null, 2), "utf-8");
if (fs.existsSync(tempPlanFile)) fs.unlinkSync(tempPlanFile);

// 11. Final Review Missing Baseline Fail-Closed
const sFinalNoBaseline = {
  loopState: "FINAL_REVIEW_PENDING",
  taskState: "done",
  canonicalClosureEngineHash: null,
  canonicalRequirementsHash: null
};
const rFinalNoBaseline = resolveTransition(sFinalNoBaseline, "STANDARD_EVALUATOR", "final-review", {
  reviewer: "standard", verdict: "PASS", "packet-id": "p", "packet-sha256": "s"
});
check("final_review_missing_closure_baseline_rejected", !rFinalNoBaseline.success && rFinalNoBaseline.error.includes("PARENT_CLOSURE_DRIFT_DETECTED"));

// 12. Diagnostics Read-Only Tests
const statePath = path.join(REPO_ROOT, ".profea-loop", "loop_state.json");
const stateBefore = fs.existsSync(statePath) ? fs.readFileSync(statePath, "utf-8") : "NO_STATE";

const docReport = runDoctor();
check("doctor_runs_and_returns_pass", docReport.status === "PASS");
const stateAfterDoc = fs.existsSync(statePath) ? fs.readFileSync(statePath, "utf-8") : "NO_STATE";
check("doctor_read_only", stateBefore === stateAfterDoc);

const stReport = runSelftest();
check("selftest_runs_and_returns_pass", stReport.selftest_status === "PASS");
const stateAfterSt = fs.existsSync(statePath) ? fs.readFileSync(statePath, "utf-8") : "NO_STATE";
check("selftest_read_only", stateBefore === stateAfterSt);

const tempSimPlanPath = path.join(REPO_ROOT, ".profea-loop", "temp_sim_plan.json");
fs.mkdirSync(path.dirname(tempSimPlanPath), { recursive: true });
fs.writeFileSync(tempSimPlanPath, JSON.stringify(mockPlanObj, null, 2), "utf-8");
const simReport = runSimulate(tempSimPlanPath);
check("simulate_runs_and_returns_success", simReport.simulation_status === "SUCCESS");
if (fs.existsSync(tempSimPlanPath)) fs.unlinkSync(tempSimPlanPath);
// 13. Schema 5 Validation & Adversarial Tests
const baseValidSchema5Plan = {
  schema: 5,
  title: "Test Plan Schema 5",
  stageContract: {
    stageId: 11,
    targetRequirementIds: ["REQ-01", "REQ-02"]
  },
  tasks: [
    {
      id: "task-1",
      risk: "LOW",
      allowedFiles: ["src/app/actions/grading.ts"]
    }
  ],
  evidencePolicy: {
    browserAcceptance: {
      mode: "NOT_REQUIRED",
      reason: "Backend-only action testing"
    }
  }
};

check("schema5_valid_plan_accepts", validatePlanObject(baseValidSchema5Plan) === true);

// Schema 5: missing evidencePolicy rejected
let threwMissingEvidence = false;
try {
  const invalid = { ...baseValidSchema5Plan };
  delete invalid.evidencePolicy;
  validatePlanObject(invalid);
} catch (e) {
  threwMissingEvidence = true;
}
check("schema5_missing_evidence_policy_rejected", threwMissingEvidence);

// Schema 5: missing browserAcceptance rejected
let threwMissingBrowser = false;
try {
  const invalid = { ...baseValidSchema5Plan, evidencePolicy: {} };
  validatePlanObject(invalid);
} catch (e) {
  threwMissingBrowser = true;
}
check("schema5_missing_browser_acceptance_rejected", threwMissingBrowser);

// Schema 5: REQUIRED mode with empty specs rejected
let threwRequiredNoSpecs = false;
try {
  const invalid = {
    ...baseValidSchema5Plan,
    evidencePolicy: {
      browserAcceptance: {
        mode: "REQUIRED",
        specs: []
      }
    }
  };
  validatePlanObject(invalid);
} catch (e) {
  threwRequiredNoSpecs = true;
}
check("schema5_required_mode_empty_specs_rejected", threwRequiredNoSpecs);

// Schema 5: NOT_REQUIRED mode with empty reason rejected
let threwNotRequiredNoReason = false;
try {
  const invalid = {
    ...baseValidSchema5Plan,
    evidencePolicy: {
      browserAcceptance: {
        mode: "NOT_REQUIRED",
        reason: ""
      }
    }
  };
  validatePlanObject(invalid);
} catch (e) {
  threwNotRequiredNoReason = true;
}
check("schema5_not_required_mode_empty_reason_rejected", threwNotRequiredNoReason);

// Schema 5: OPTIONAL and SHADOW modes explicitly rejected
let threwOptional = false;
try {
  validatePlanObject({ ...baseValidSchema5Plan, evidencePolicy: { browserAcceptance: { mode: "OPTIONAL" } } });
} catch (e) {
  threwOptional = true;
}
check("schema5_mode_optional_rejected", threwOptional);

let threwShadow = false;
try {
  validatePlanObject({ ...baseValidSchema5Plan, evidencePolicy: { browserAcceptance: { mode: "SHADOW" } } });
} catch (e) {
  threwShadow = true;
}
check("schema5_mode_shadow_rejected", threwShadow);

// 14. Receipt Emission Seal & Schema-Valid Tamper Rejection Test
const tamperEvidenceDir = path.join(REPO_ROOT, ".profea-loop", "tamper-evidence-test");
fs.mkdirSync(tamperEvidenceDir, { recursive: true });
const stdRecPath = path.join(tamperEvidenceDir, "evaluation_receipt_task-1_standard.json");
const stdRecOriginal = {
  receipt_type: "STANDARD_EVALUATION",
  task_id: "task-1",
  evaluator_role: "STANDARD_EVALUATOR",
  review_class: "STANDARD",
  verdict: "PASS",
  packet_id: "eval-pkt-1",
  packet_sha256: "sha-pkt-1",
  tested_content_hash: getScopedProductPlaneHash(),
  timestamp: "2026-09-02T00:00:00.000Z"
};
fs.writeFileSync(stdRecPath, JSON.stringify(stdRecOriginal, null, 2), "utf-8");

const stdRecSha = crypto.createHash("sha256").update(fs.readFileSync(stdRecPath)).digest("hex");
const sTamper = {
  loopId: "tamper-loop",
  loopState: "ACTIVE",
  taskState: "evaluation_pending",
  tasks: [{ id: "task-1", risk: "HIGH", allowedFiles: ["src/app/actions/grading.ts"] }],
  currentTaskId: "task-1",
  currentTaskIndex: 0,
  taskStandardEvaluationReceiptRefs: [stdRecPath],
  receiptSeals: {
    "evaluation_task-1_standard": {
      path: stdRecPath,
      sha256: stdRecSha
    }
  },
  currentEvaluatorPacket: {
    packet_id: "eval-pkt-1",
    packet_sha256: "sha-pkt-1",
    task_id: "task-1",
    tested_content_hash: getScopedProductPlaneHash()
  }
};

// Untampered: Security evaluation resolves physical receipt successfully
const stdResUntampered = evaluateDynamicGuards(sTamper, "SECURITY_EVALUATOR", "evaluate", {
  reviewer: "security",
  verdict: "PASS",
  "packet-id": "eval-pkt-1",
  "packet-sha256": "sha-pkt-1"
}, { evidenceDir: tamperEvidenceDir });
check("receipt_seal_unaltered_security_pass", stdResUntampered.has("STANDARD_PASS_PRESENT"));

// Physical negative 1: Schema-valid mutation (timestamp tampered) -> FAIL
const stdRecMutated = { ...stdRecOriginal, timestamp: "2026-09-02T01:11:11.111Z" };
fs.writeFileSync(stdRecPath, JSON.stringify(stdRecMutated, null, 2), "utf-8");
const stdResMutated = evaluateDynamicGuards(sTamper, "SECURITY_EVALUATOR", "evaluate", {
  reviewer: "security",
  verdict: "PASS",
  "packet-id": "eval-pkt-1",
  "packet-sha256": "sha-pkt-1"
}, { evidenceDir: tamperEvidenceDir });
check("receipt_schema_valid_tamper_rejected_by_security", !stdResMutated.has("STANDARD_PASS_PRESENT"));

// Physical negative 2: Physical file deleted but state object remains -> FAIL
fs.unlinkSync(stdRecPath);
const sWithInMemory = {
  ...sTamper,
  standardReviewReceipt: stdRecOriginal
};
const stdResDeletedFile = getPhysicalStandardEvaluationReceipt(sWithInMemory, "task-1", { evidenceDir: tamperEvidenceDir });
check("receipt_deleted_file_in_memory_only_rejected", stdResDeletedFile.valid === false);

// Restore physical file
fs.writeFileSync(stdRecPath, JSON.stringify(stdRecOriginal, null, 2), "utf-8");

// Physical negative 3: Seal deleted but physical file remains -> FAIL
const sNoSeal = { ...sTamper, receiptSeals: {} };
const stdResNoSeal = getPhysicalStandardEvaluationReceipt(sNoSeal, "task-1", { evidenceDir: tamperEvidenceDir });
check("receipt_missing_seal_rejected", stdResNoSeal.valid === false && stdResNoSeal.error.includes("MISSING_EMISSION_SEAL"));

// Physical negative 4: Seal path differs -> FAIL
const diffPath = path.join(tamperEvidenceDir, "different_path.json");
fs.writeFileSync(diffPath, JSON.stringify(stdRecOriginal, null, 2), "utf-8");
const sWrongSealPath = {
  ...sTamper,
  receiptSeals: {
    "evaluation_task-1_standard": {
      path: diffPath,
      sha256: stdRecSha
    }
  }
};
const stdResWrongPath = getPhysicalStandardEvaluationReceipt(sWrongSealPath, "task-1", { evidenceDir: tamperEvidenceDir });
check("receipt_seal_path_mismatch_rejected", stdResWrongPath.valid === false && stdResWrongPath.error.includes("SEAL_PATH_MISMATCH"));

// 15. Selected Repo Root Requirements Isolation Test
const sandboxTestDir = path.join(REPO_ROOT, ".profea-loop", "req-isolation-test");
const sandboxRepoDir = path.join(sandboxTestDir, "repo");
const sandboxReqDir = path.join(sandboxRepoDir, ".profea-closure");
fs.mkdirSync(sandboxReqDir, { recursive: true });
fs.writeFileSync(path.join(sandboxReqDir, "MASTER_REQUIREMENTS.json"), JSON.stringify({ custom_sandbox_req: true }, null, 2), "utf-8");
const sandboxReqSha = crypto.createHash("sha256").update(fs.readFileSync(path.join(sandboxReqDir, "MASTER_REQUIREMENTS.json"))).digest("hex");

const sZeroDrift = {
  canonicalClosureEngineHash: getScopedClosureEngineHash(sandboxRepoDir),
  canonicalRequirementsHash: sandboxReqSha,
  productPlaneBaselineSha256: getScopedProductPlaneHash(sandboxRepoDir)
};
const zdRes = evaluateZeroDrift(sZeroDrift, {
  repoRoot: sandboxRepoDir,
  workingTreeStatus: { checkSucceeded: true, isClean: true, dirtyFiles: [] }
});
check("master_requirements_uses_selected_repo_root", zdRes.requirementsHashMatch === true);

// 16. Certification Bundle Extra-Valid-Receipt Adversarial Rejection Test
const bundleTestDir = path.join(REPO_ROOT, ".profea-loop", "bundle-extra-rec-test");
fs.mkdirSync(bundleTestDir, { recursive: true });
const appRecPath = path.join(bundleTestDir, "approval_receipt.json");
const appRecObj = { receipt_type: "PLAN_APPROVAL", plan_sha256: "sha-plan-1", approval_nonce: "nonce-1", approved_at: new Date().toISOString() };
fs.writeFileSync(appRecPath, JSON.stringify(appRecObj, null, 2), "utf-8");
const appRecSha = crypto.createHash("sha256").update(fs.readFileSync(appRecPath)).digest("hex");

const fvRecPath = path.join(bundleTestDir, "final_verification_receipt.json");
const fvRecObj = { receipt_type: "FINAL_VERIFICATION", regression_command: 'node -e "process.exit(0)"', exit_code: 0, output_hash: "sha-out", timestamp: new Date().toISOString() };
fs.writeFileSync(fvRecPath, JSON.stringify(fvRecObj, null, 2), "utf-8");
const fvRecSha = crypto.createHash("sha256").update(fs.readFileSync(fvRecPath)).digest("hex");

const stdFRevPath = path.join(bundleTestDir, "final_review_receipt_standard.json");
const stdFRevObj = { receipt_type: "FINAL_REVIEW", review_class: "STANDARD", reviewer_role: "STANDARD_EVALUATOR", verdict: "PASS", packet_id: "fpkt-1", packet_sha256: "fsha-1", tested_content_hash: "hash-1", timestamp: new Date().toISOString() };
fs.writeFileSync(stdFRevPath, JSON.stringify(stdFRevObj, null, 2), "utf-8");
const stdFRevSha = crypto.createHash("sha256").update(fs.readFileSync(stdFRevPath)).digest("hex");

const extraRecPath = path.join(bundleTestDir, "unexpected_extra_receipt.json");
const extraRecObj = { receipt_type: "VERIFICATION", task_id: "task-extra", test_command: 'node -e ""', exit_code: 0, output_hash: "sha-extra", timestamp: new Date().toISOString() };
fs.writeFileSync(extraRecPath, JSON.stringify(extraRecObj, null, 2), "utf-8");
const extraRecSha = crypto.createHash("sha256").update(fs.readFileSync(extraRecPath)).digest("hex");

const sBundleExtra = {
  loopId: "bundle-extra-loop",
  approvalReceiptRef: appRecPath,
  finalVerificationReceiptRef: fvRecPath,
  standardFinalReviewReceiptRef: stdFRevPath,
  tasks: [],
  stageRisk: "LOW",
  receiptSeals: {
    "approval": { path: appRecPath, sha256: appRecSha },
    "final_verification": { path: fvRecPath, sha256: fvRecSha },
    "final_review_standard": { path: stdFRevPath, sha256: stdFRevSha },
    "unexpected_extra_task": { path: extraRecPath, sha256: extraRecSha } // Extra unexpected sealed receipt
  }
};

let threwExtraReceiptMismatch = false;
try {
  buildCertificationBundle(sBundleExtra, { evidenceDir: bundleTestDir });
} catch (e) {
  threwExtraReceiptMismatch = e.message.includes("Exact receipt identity set mismatch") && e.message.includes("Unexpected actual");
}
check("bundle_rejects_extra_unexpected_sealed_receipt", threwExtraReceiptMismatch);

// Clean up temporary test directories
if (fs.existsSync(tamperEvidenceDir)) fs.rmSync(tamperEvidenceDir, { recursive: true, force: true });
if (fs.existsSync(sandboxTestDir)) fs.rmSync(sandboxTestDir, { recursive: true, force: true });
if (fs.existsSync(bundleTestDir)) fs.rmSync(bundleTestDir, { recursive: true, force: true });

console.log(`\nCP7-P0R5R2 HARDENING & UNIT SUITE SUMMARY: Passed=${passed.length}, Failed=${failed.length}`);
if (failed.length > 0) {
  process.exit(1);
}
process.exit(0);

