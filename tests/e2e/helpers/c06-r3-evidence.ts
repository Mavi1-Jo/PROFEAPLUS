import fs from "fs";
import path from "path";

const TEMP_DIR = process.env.TEMP || "C:\\Users\\Jorge\\AppData\\Local\\Temp";

export interface ActionTemplateEntry {
  operation: string;
  actionSha256: string;
  actionIdHeader: string;
  requestBodySha256: string;
  requestBodyLength: number;
  contentType: string;
  bodyBuffer: Buffer;
  parsedArguments: Record<string, string>;
  sequence: number;
  timestamp: string;
}

export interface ArgumentAliasEntry {
  operation: string;
  parameter_name: string;
  parameter_type: string;
  structural_path: string;
  present: boolean;
  occurrence_count: number;
  byte_start: number;
  byte_end: number;
  value_length: number;
  value_hash: string;
}

export interface RequestStructureResultEntry {
  scenario_id: string;
  action_sha256: string;
  request_body_sha256: string;
  request_structure_valid: boolean;
  final_expected_value_match: boolean;
  unchanged_path_value_mismatch_count: number;
  unexpected_changed_paths: string[];
  missing_expected_changed_paths: string[];
  actual_replacement_count: number;
  expected_replacement_count: number;
  reparse_success: boolean;
  pre_structural_map_hash: string;
  post_structural_map_hash: string;
  expected_final_values_hash: string;
  actual_final_values_hash: string;
  run_id: string;
  timestamp: string;
}

export interface ServerDomainEventEntry {
  timestamp: string;
  process_class: string;
  source: string;
  scenario_id: string | null;
  action_sha256: string | null;
  window_opened_at: string | null;
  event_timestamp: string;
  nonce_sha256: string | null;
  error_name: string;
  safe_message_sha256: string;
  digest_sha256: string | null;
}

export interface OwnerControlResultEntry {
  operation: string;
  context: string;
  action_sha256: string;
  http_status: number;
  success: boolean;
  db_mutation_verified: boolean;
  storage_mutation_verified: boolean;
  functional_transition_verified: boolean;
  run_id: string;
  timestamp: string;
}

export interface NegativeResultEntry {
  scenario_id: string;
  scenario_description?: string;
  action_name?: string;
  operation?: string;
  action_sha256: string;
  request_structure_valid: boolean;
  http_status: number;
  observed_public_outcome_class?: string;
  observed_outcome_class?: string;
  expected_outcome_class: string;
  outcome_class_match: boolean;
  authorization_enforcement_mode_observed: string;
  authorization_enforcement_mode_expected: string;
  authorization_enforcement_pass: boolean;
  attachment_state_oracle_passed?: boolean;
  storage_state_oracle_passed?: boolean;
  target_state_oracle_pass?: boolean;
  side_effects_oracle_passed?: boolean;
  all_side_effect_oracles_pass?: boolean;
  authorization_enforcement_pass_class?: boolean;
  public_response_safe?: boolean;
  scenario_pass?: boolean;
  correlated_event_count?: number;
  exact_correlated_event_found?: boolean;
  user_identity_hash?: string;
  course_scope_hash?: string;
  student_scope_hash?: string;
  evaluation_scope_hash?: string;
  course_id_alias?: string;
  student_id_alias?: string;
  evaluation_id_alias?: string;
  attachment_id_alias?: string;
  transport_error?: boolean;
  response_body_length?: number;
  response_body_sha256?: string;
  rejected_by_server?: boolean;

  run_id: string;
  timestamp: string;
}

export interface CaseOracleEntry {
  scenario_id: string;
  case_type?: string;
  operation?: string;
  relationship_query_hash?: string;
  expected_relationship_result?: string;
  observed_relationship_result?: string;
  relationship_pass?: boolean;
  relationship_applicable?: boolean;
  observed_before?: unknown;
  observed_after?: unknown;
  mutation_delta?: number;
  state_transition_pass?: boolean;
  target_id?: string;
  observed_status?: string;
  expected_status?: string;
  oracle_passed: boolean;
}




export interface SideEffectDiscoveryEntry {
  table_name: string;
  status: "ACTIVE" | "NOT_APPLICABLE";
  scope_columns: string[];
  query_error: boolean;
}

export interface SideEffectOracleEntry {
  scenario_id: string;
  table_name: string;
  query_scope?: string;
  pre_count: number;
  post_count: number;
  count_delta: number;
  pre_checksum?: string;
  post_checksum?: string;
  pre_row_ids_hash?: string;
  post_row_ids_hash?: string;
  pre_row_content_hash?: string;
  post_row_content_hash?: string;
  content_unmodified?: boolean;
  checksum_match?: boolean;
  oracle_passed: boolean;
}





export interface AttachmentOracleEntry {
  scenario_id: string;
  attachment_id?: string;
  attachment_id_hash?: string;

  pre_user_id_hash?: string | null;
  post_user_id_hash?: string | null;
  pre_course_id_hash?: string | null;
  post_course_id_hash?: string | null;
  pre_student_id_hash?: string | null;
  post_student_id_hash?: string | null;
  pre_evaluation_id_hash?: string | null;
  post_evaluation_id_hash?: string | null;
  pre_storage_bucket?: string | null;
  post_storage_bucket?: string | null;
  pre_storage_path_hash?: string | null;
  post_storage_path_hash?: string | null;
  pre_declared_mime_type?: string | null;
  post_declared_mime_type?: string | null;
  pre_size_bytes?: number | null;
  post_size_bytes?: number | null;
  pre_sha256?: string | null;
  post_sha256?: string | null;
  pre_status?: string | null;
  post_status?: string | null;
  pre_expires_at_classification?: string;
  post_expires_at_classification?: string;
  pre_processed_at_classification?: string;
  post_processed_at_classification?: string;
  pre_updated_at?: string | null;
  post_updated_at?: string | null;
  status_unmodified?: boolean;
  snapshot_match?: boolean;
  oracle_passed: boolean;
}

export interface StorageOracleEntry {
  scenario_id: string;
  storage_path?: string | null;
  storage_path_hash?: string | null;
  storage_bucket: string;
  pre_object_exists: boolean;
  post_object_exists: boolean;
  pre_size?: number | null;
  post_size?: number | null;
  pre_metadata_canonical?: string | null;
  post_metadata_canonical?: string | null;
  pre_updated_at?: string | null;
  post_updated_at?: string | null;
  pre_content_sha256?: string | null;
  post_content_sha256?: string | null;
  content_unmodified?: boolean;
  object_unmodified?: boolean;
  oracle_passed: boolean;
}

export interface RelationshipOracleEntry {
  scenario_id: string;
  relationship_type: string;
  pre_count: number;
  post_count: number;
  count_delta: number;
  content_unmodified: boolean;
  oracle_passed: boolean;
}

export interface IPCWindowEntry {
  scenario_id: string;
  action_sha256: string;
  nonce: string;
  nonce_sha256: string;
  window_opened_at: string;
  window_closed_at: string | null;
  status: "OPEN" | "CLOSED";
  correlated_events: number;
}

export class EvidenceCollector220 {
  private evidenceDir: string;

  constructor(customDir?: string) {
    const default220Dir = path.join(TEMP_DIR, "profea-c06-r3-220-final");
    this.evidenceDir = customDir || process.env.C06_R3_EVIDENCE_DIR || default220Dir;
    if (!fs.existsSync(this.evidenceDir)) {
      fs.mkdirSync(this.evidenceDir, { recursive: true });
    }
  }

  getDir(): string {
    return this.evidenceDir;
  }

  saveActionTemplates(templates: ActionTemplateEntry[]) {
    const sanitized = templates.map((t) => ({
      operation: t.operation,
      action_sha256: t.actionSha256,
      request_body_sha256: t.requestBodySha256,
      request_body_length: t.requestBodyLength,
      content_type: t.contentType,
      sequence: t.sequence,
      timestamp: t.timestamp,
    }));
    fs.writeFileSync(
      path.join(this.evidenceDir, "action-template-map-220.json"),
      JSON.stringify(sanitized, null, 2),
      "utf8"
    );
  }

  saveArgumentAliasMap(aliases: ArgumentAliasEntry[]) {
    fs.writeFileSync(
      path.join(this.evidenceDir, "argument-alias-map-220.json"),
      JSON.stringify(aliases, null, 2),
      "utf8"
    );
  }

  logRequestStructureResult(res: RequestStructureResultEntry) {
    const line = JSON.stringify(res) + "\n";
    fs.appendFileSync(path.join(this.evidenceDir, "request-structure-results-220.jsonl"), line, "utf8");
  }

  logOwnerControlResult(res: OwnerControlResultEntry) {
    const line = JSON.stringify(res) + "\n";
    fs.appendFileSync(path.join(this.evidenceDir, "owner-control-results-220.jsonl"), line, "utf8");
  }

  savePositiveFlowResults(obj: Record<string, unknown>) {
    fs.writeFileSync(
      path.join(this.evidenceDir, "positive-flow-results-220.json"),
      JSON.stringify(obj, null, 2),
      "utf8"
    );
  }

  logNegativeResult(res: NegativeResultEntry) {
    const line = JSON.stringify(res) + "\n";
    fs.appendFileSync(path.join(this.evidenceDir, "negative-authorization-results-220.jsonl"), line, "utf8");
  }

  saveCaseOracle(res: CaseOracleEntry) {
    const line = JSON.stringify(res) + "\n";
    fs.appendFileSync(path.join(this.evidenceDir, "case-oracles-220.jsonl"), line, "utf8");
    fs.appendFileSync(path.join(this.evidenceDir, "relationship-oracles-220.jsonl"), line, "utf8");
  }

  logCommandResult(cmd: Record<string, unknown>) {
    const line = JSON.stringify(cmd) + "\n";
    fs.appendFileSync(path.join(this.evidenceDir, "command-results-220.jsonl"), line, "utf8");
  }

  saveCertificationEvaluation(obj: Record<string, unknown>) {
    fs.writeFileSync(
      path.join(this.evidenceDir, "certification-evaluation-220.json"),
      JSON.stringify(obj, null, 2),
      "utf8"
    );
  }

  saveAttachmentOracle(res: AttachmentOracleEntry) {
    const line = JSON.stringify(res) + "\n";
    fs.appendFileSync(path.join(this.evidenceDir, "attachment-oracles-220.jsonl"), line, "utf8");
  }

  saveStorageOracle(res: StorageOracleEntry) {
    const line = JSON.stringify(res) + "\n";
    fs.appendFileSync(path.join(this.evidenceDir, "storage-oracles-220.jsonl"), line, "utf8");
  }

  saveSideEffectDiscovery(entries: SideEffectDiscoveryEntry[]) {
    fs.writeFileSync(
      path.join(this.evidenceDir, "side-effects-discovery-220.json"),
      JSON.stringify(entries, null, 2),
      "utf8"
    );
  }

  saveSideEffectOracles(entries: SideEffectOracleEntry[]) {
    const lines = entries.map((e) => JSON.stringify(e)).join("\n") + "\n";
    fs.appendFileSync(path.join(this.evidenceDir, "side-effect-oracles-220.jsonl"), lines, "utf8");
  }

  savePublicResponseSafety(obj: Record<string, unknown>) {
    fs.writeFileSync(
      path.join(this.evidenceDir, "public-response-safety-220.json"),
      JSON.stringify(obj, null, 2),
      "utf8"
    );
  }

  savePublicResponseSafetyResults(entries: Record<string, unknown>[]) {
    const lines = entries.map((e) => JSON.stringify(e)).join("\n") + "\n";
    fs.appendFileSync(path.join(this.evidenceDir, "public-response-safety-results-220.jsonl"), lines, "utf8");
  }

  saveA5CreationSetOracle(obj: Record<string, unknown>) {
    fs.writeFileSync(
      path.join(this.evidenceDir, "a5-creation-set-oracle-220.json"),
      JSON.stringify(obj, null, 2),
      "utf8"
    );
  }

  saveCleanupResults(obj: Record<string, unknown>) {
    fs.writeFileSync(
      path.join(this.evidenceDir, "cleanup-results-220.json"),
      JSON.stringify(obj, null, 2),
      "utf8"
    );
  }

  saveIPCWindowLog(entries: IPCWindowEntry[]) {
    fs.writeFileSync(
      path.join(this.evidenceDir, "ipc-window-log-220.json"),
      JSON.stringify(entries, null, 2),
      "utf8"
    );
    const lines = entries.map((e) => JSON.stringify(e)).join("\n") + "\n";
    fs.writeFileSync(
      path.join(this.evidenceDir, "ipc-window-log-220.jsonl"),
      lines,
      "utf8"
    );
  }
}
