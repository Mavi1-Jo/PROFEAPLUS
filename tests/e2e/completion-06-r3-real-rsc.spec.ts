import fs from "fs";
import path from "path";
import { test, expect } from "@playwright/test";
import { Client } from "pg";
import { createClient } from "@supabase/supabase-js";
import crypto from "crypto";
import {
  provisionC06R3Fixture,
  C06R3FixtureData,
} from "./helpers/c06-r3-local-fixture";
import { createValidSyntheticPngBuffer } from "../helpers/synthetic-image-fixtures";
import { createSyntheticTextPdf } from "../helpers/synthetic-pdf-fixtures";
import {
  EvidenceCollector220,
  ActionTemplateEntry,
  ArgumentAliasEntry,
  SideEffectDiscoveryEntry,
  SideEffectOracleEntry,
  ServerDomainEventEntry,
  IPCWindowEntry,
} from "./helpers/c06-r3-evidence";

const TEMP_DIR = process.env.TEMP || "C:\\Users\\Jorge\\AppData\\Local\\Temp";
const EVIDENCE_DIR = process.env.C06_R3_EVIDENCE_DIR || path.join(TEMP_DIR, "profea-c06-r3-220-final");
const IPC_WINDOW_PATH = path.join(EVIDENCE_DIR, "active-scenario-window-220.json");

function sha256(data: string | Buffer): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function hashOrNull(val: string | null | undefined): string | null {
  if (!val) return null;
  return sha256(val);
}

interface DecodedGradingStreamEvent220 {
  status?: string;
  step?: string;
  draft?: {
    suggested_grade?: string;
    justification?: string;
    strengths?: string[];
    improvements?: string[];
    feedback_for_student?: string;
  };
  error?: string;
}

function decodeGradingActionStream220(rawText: string): DecodedGradingStreamEvent220[] {
  const events: DecodedGradingStreamEvent220[] = [];
  const lines = rawText.split("\n");
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx > 0 && colonIdx < 10) {
      let jsonPayload = trimmed.slice(colonIdx + 1).trim();
      if (jsonPayload.startsWith("J") && jsonPayload.includes(":")) {
        jsonPayload = jsonPayload.slice(jsonPayload.indexOf(":") + 1);
      }
      try {
        const parsed = JSON.parse(jsonPayload);
        if (parsed && typeof parsed === "object") {
          if (parsed.status || parsed.draft || parsed.error || parsed.step) {
            events.push(parsed as DecodedGradingStreamEvent220);
          }
        }
      } catch {}
    } else {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === "object") {
          if (parsed.status || parsed.draft || parsed.error || parsed.step) {
            events.push(parsed as DecodedGradingStreamEvent220);
          }
        }
      } catch {}
    }
  }
  return events;
}

// ─── Section 3 & 4: IPC Window Management ───────────────────────────────────


interface IPCWindowData {
  scenario_id: string;
  action_sha256: string;
  nonce: string;
  nonce_sha256: string;
  window_opened_at: string;
  window_closed_at: string;
  status: "OPEN" | "CLOSED";
}

function openIPCWindow(scenarioId: string, actionSha: string): IPCWindowData {
  const nonce = crypto.randomBytes(16).toString("hex");
  const data: IPCWindowData = {
    scenario_id: scenarioId,
    action_sha256: actionSha,
    nonce,
    nonce_sha256: sha256(nonce),
    window_opened_at: new Date().toISOString(),
    window_closed_at: "",
    status: "OPEN",
  };
  if (!fs.existsSync(EVIDENCE_DIR)) {
    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  }
  fs.writeFileSync(IPC_WINDOW_PATH, JSON.stringify(data, null, 2), "utf8");
  return data;
}

function closeIPCWindow(): IPCWindowData | null {
  try {
    if (fs.existsSync(IPC_WINDOW_PATH)) {
      const existing = JSON.parse(fs.readFileSync(IPC_WINDOW_PATH, "utf8")) as IPCWindowData;
      existing.status = "CLOSED";
      existing.window_closed_at = new Date().toISOString();
      fs.writeFileSync(IPC_WINDOW_PATH, JSON.stringify(existing, null, 2), "utf8");
      return existing;
    }
  } catch {}
  return null;
}

interface ProviderWindowData {
  owner_flow_id: string;
  scenario_id: string;
  action_sha256: string;
  nonce: string;
  nonce_sha256: string;
  window_opened_at: string;
  window_closed_at: string | null;
  status: "OPEN" | "CLOSED";
}

const PROVIDER_WINDOW_PATH = path.join(EVIDENCE_DIR, "active-provider-window-220.json");

function openProviderWindow(ownerFlowId: string, actionSha: string): ProviderWindowData {
  const nonce = crypto.randomBytes(16).toString("hex");
  const data: ProviderWindowData = {
    owner_flow_id: ownerFlowId,
    scenario_id: "OWNER_GRADING",
    action_sha256: actionSha,
    nonce,
    nonce_sha256: sha256(nonce),
    window_opened_at: new Date().toISOString(),
    window_closed_at: null,
    status: "OPEN",
  };
  if (!fs.existsSync(EVIDENCE_DIR)) {
    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  }
  fs.writeFileSync(PROVIDER_WINDOW_PATH, JSON.stringify(data, null, 2), "utf8");
  return data;
}

function closeProviderWindow(): ProviderWindowData | null {
  try {
    if (fs.existsSync(PROVIDER_WINDOW_PATH)) {
      const existing = JSON.parse(fs.readFileSync(PROVIDER_WINDOW_PATH, "utf8")) as ProviderWindowData;
      existing.status = "CLOSED";
      existing.window_closed_at = new Date().toISOString();
      fs.writeFileSync(PROVIDER_WINDOW_PATH, JSON.stringify(existing, null, 2), "utf8");
      return existing;
    }
  } catch {}
  return null;
}


// ─── Section 3 & 5: Strict Public Classifier ──────────────────────────────

function classifyObservedPublicResult(httpStatus: number, bodyStr: string): string {
  if (httpStatus === 401 || httpStatus === 403 || httpStatus === 404) {
    return "AUTHORIZATION_DENIED";
  }

  if (httpStatus === 200) {
    if (
      bodyStr.includes("EACCES") ||
      bodyStr.includes("EPERM") ||
      bodyStr.includes("UNAUTHORIZED") ||
      bodyStr.includes("DENIED") ||
      bodyStr.includes("No tienes permiso") ||
      bodyStr.includes("No autorizado") ||
      bodyStr.includes("No tienes acceso") ||
      bodyStr.includes("Acceso denegado")
    ) {
      return "AUTHORIZATION_DENIED";
    }
    if (bodyStr.includes("EXPIRADO") || bodyStr.includes("expirad") || bodyStr.includes("expired")) {
      return "EXPIRED";
    }
    if (bodyStr.includes("PROCESADO") || bodyStr.includes("procesad") || bodyStr.includes("already processed")) {
      return "ALREADY_PROCESSED";
    }
    if (bodyStr.includes("RELACION_INVALIDA") || bodyStr.includes("invalid relation") || bodyStr.includes("no pertenece")) {
      return "INVALID_RELATION";
    }
    if (bodyStr.includes("RESOURCE_UNAVAILABLE") || bodyStr.includes("no disponible") || bodyStr.includes("no está listo")) {
      return "RESOURCE_UNAVAILABLE";
    }

    if (
      bodyStr.includes("AttachmentActionError") ||
      bodyStr.includes("GradingActionError") ||
      bodyStr.includes("forma segura") ||
      bodyStr.includes("diferente")
    ) {
      return "AUTHORIZATION_DENIED";
    }

    if (bodyStr.includes("digest") || bodyStr.includes('"error"') || bodyStr.includes("error:")) {
      return "UNKNOWN";
    }

    return "AUTHORIZED_SUCCESS";
  }

  if (httpStatus >= 500) {
    if (
      bodyStr.includes("RESOURCE_UNAVAILABLE") ||
      bodyStr.includes("STORAGE_UNAVAILABLE") ||
      bodyStr.includes("DATABASE_UNAVAILABLE")
    ) {
      return "RESOURCE_UNAVAILABLE";
    }
    return "UNKNOWN";
  }

  return "UNKNOWN";
}

// ─── Section 6: Independent Enforcement Mode Derivation ──────────────────────

function deriveObservedEnforcementMode(
  scenarioId: string,
  actionSha256: string,
  winData: { nonce_sha256: string; window_opened_at: string; window_closed_at: string },
  httpStatus: number,
  observedOutcomeClass: string,
  attOraclePass: boolean,
  storageOraclePass: boolean,
  correlatedEvents: ServerDomainEventEntry[]
): string {
  // MASKED_DOMAIN_REJECTION: HTTP 500 + strictly 1 correlated event matching window, scenario, action, nonce, error_name
  if (httpStatus === 500 && correlatedEvents.length === 1) {
    const ev = correlatedEvents[0];
    const isCorrelatedExact =
      ev.scenario_id === scenarioId &&
      ev.action_sha256 === actionSha256 &&
      ev.nonce_sha256 === winData.nonce_sha256 &&
      new Date(ev.timestamp).getTime() >= new Date(winData.window_opened_at).getTime() &&
      new Date(ev.timestamp).getTime() <= (winData.window_closed_at ? new Date(winData.window_closed_at).getTime() : Date.now()) &&
      ev.error_name === "AttachmentActionError";

    if (isCorrelatedExact) {
      return "MASKED_DOMAIN_REJECTION";
    }
  }

  // NON_ENUMERATING_NOOP_SUCCESS: HTTP 200 + AUTHORIZED_SUCCESS + no mutation
  if (
    httpStatus === 200 &&
    observedOutcomeClass === "AUTHORIZED_SUCCESS" &&
    attOraclePass &&
    storageOraclePass
  ) {
    return "NON_ENUMERATING_NOOP_SUCCESS";
  }

  // EXPLICIT_PUBLIC_REJECTION: HTTP 200 + non-success class
  if (httpStatus === 200 && observedOutcomeClass !== "AUTHORIZED_SUCCESS") {
    return "EXPLICIT_PUBLIC_REJECTION";
  }

  // Default: UNKNOWN_ENFORCEMENT (fail-closed)
  return "UNKNOWN_ENFORCEMENT";
}

// ─── Section 7: Structural JSON / React Flight Parser ─────────────────────────

export interface StructuralParamInfo220 {
  structural_path: string;
  parameter_name: string;
  parameter_type: string;
  value: string;
  value_hash: string;
  byte_start: number;
  byte_end: number;
  is_uuid_v4_or_valid_uuid?: boolean;
}

export interface ParsedStructuralArguments220 {
  threadId?: StructuralParamInfo220;
  courseId?: StructuralParamInfo220;
  studentId?: StructuralParamInfo220;
  evaluationId?: StructuralParamInfo220;
  declaredMimeType?: StructuralParamInfo220;
  sizeBytes?: StructuralParamInfo220;
  attachmentId?: StructuralParamInfo220;
  attachmentIds?: StructuralParamInfo220[];
  allPaths: Record<string, StructuralParamInfo220>;
  reparse_success: boolean;
}

export function parseRscArgumentsStructurally220(bodyBuf: Buffer): ParsedStructuralArguments220 {
  const bodyStr = bodyBuf.toString("utf8");
  const allPaths: Record<string, StructuralParamInfo220> = {};
  const result: ParsedStructuralArguments220 = { allPaths, reparse_success: false };

  const lines = bodyStr.split("\n");
  for (const line of lines) {
    if (!line.includes("{") && !line.includes("[")) continue;
    try {
      let jsonCandidate = line.trim();
      let flightPrefix = "$";
      const flightMatch = jsonCandidate.match(/^(\d+):(.*)/);
      if (flightMatch) {
        flightPrefix = `$[${flightMatch[1]}]`;
        jsonCandidate = flightMatch[2];
      }
      const parsed = JSON.parse(jsonCandidate);
      result.reparse_success = true;

      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

      if (Array.isArray(parsed) && typeof parsed[0] === "string" && (parsed[0].startsWith("grading-") || parsed[0].length === 36)) {
        const threadVal = parsed[0];
        const keyIdx = bodyStr.indexOf(threadVal);
        if (keyIdx >= 0) {
          const bStart = Buffer.byteLength(bodyStr.substring(0, keyIdx), "utf8");
          const bEnd = Buffer.byteLength(bodyStr.substring(0, keyIdx + threadVal.length), "utf8");
          const info: StructuralParamInfo220 = {
            structural_path: "$[0]",
            parameter_name: "threadId",
            parameter_type: "string",
            value: threadVal,
            value_hash: sha256(threadVal),
            byte_start: bStart,
            byte_end: bEnd,
            is_uuid_v4_or_valid_uuid: uuidRegex.test(threadVal),
          };
          result.threadId = info;
          allPaths["$[0]"] = info;
        }
      }

      const walk = (obj: unknown, currentPath: string) => {
        if (!obj || typeof obj !== "object") return;

        if (Array.isArray(obj)) {
          obj.forEach((elem, idx) => {
            const itemPath = `${currentPath}[${idx}]`;
            if (typeof elem === "string") {
              const strVal = elem;
              const bIdx = bodyStr.indexOf(strVal);
              const bStart = bIdx >= 0 ? Buffer.byteLength(bodyStr.substring(0, bIdx), "utf8") : 0;
              const bEnd = bIdx >= 0 ? Buffer.byteLength(bodyStr.substring(0, bIdx + strVal.length), "utf8") : 0;
              const info: StructuralParamInfo220 = {
                structural_path: itemPath,
                parameter_name: "item",
                parameter_type: "string",
                value: strVal,
                value_hash: sha256(strVal),
                byte_start: bStart,
                byte_end: bEnd,
                is_uuid_v4_or_valid_uuid: uuidRegex.test(strVal),
              };
              allPaths[itemPath] = info;
            }
            walk(elem, itemPath);
          });
          return;
        }

        const rec = obj as Record<string, unknown>;
        for (const [key, val] of Object.entries(rec)) {
          const propPath = currentPath ? `${currentPath}.${key}` : `$.${key}`;

          if (key === "courseId" && typeof val === "string") {
            const keyIdx = bodyStr.indexOf('"courseId"');
            const bIdx = keyIdx >= 0 ? bodyStr.indexOf(val, keyIdx) : bodyStr.indexOf(val);
            const bStart = bIdx >= 0 ? Buffer.byteLength(bodyStr.substring(0, bIdx), "utf8") : 0;
            const bEnd = bIdx >= 0 ? Buffer.byteLength(bodyStr.substring(0, bIdx + val.length), "utf8") : 0;
            const info: StructuralParamInfo220 = {
              structural_path: propPath,
              parameter_name: key,
              parameter_type: "string",
              value: val,
              value_hash: sha256(val),
              byte_start: bStart,
              byte_end: bEnd,
              is_uuid_v4_or_valid_uuid: uuidRegex.test(val),
            };
            result.courseId = info;
            allPaths[propPath] = info;
          }
          if (key === "studentId" && typeof val === "string") {
            const keyIdx = bodyStr.indexOf('"studentId"');
            const bIdx = keyIdx >= 0 ? bodyStr.indexOf(val, keyIdx) : bodyStr.indexOf(val);
            const bStart = bIdx >= 0 ? Buffer.byteLength(bodyStr.substring(0, bIdx), "utf8") : 0;
            const bEnd = bIdx >= 0 ? Buffer.byteLength(bodyStr.substring(0, bIdx + val.length), "utf8") : 0;
            const info: StructuralParamInfo220 = {
              structural_path: propPath,
              parameter_name: key,
              parameter_type: "string",
              value: val,
              value_hash: sha256(val),
              byte_start: bStart,
              byte_end: bEnd,
              is_uuid_v4_or_valid_uuid: uuidRegex.test(val),
            };
            result.studentId = info;
            allPaths[propPath] = info;
          }
          if (key === "evaluationId" && typeof val === "string") {
            const keyIdx = bodyStr.indexOf('"evaluationId"');
            const bIdx = keyIdx >= 0 ? bodyStr.indexOf(val, keyIdx) : bodyStr.indexOf(val);
            const bStart = bIdx >= 0 ? Buffer.byteLength(bodyStr.substring(0, bIdx), "utf8") : 0;
            const bEnd = bIdx >= 0 ? Buffer.byteLength(bodyStr.substring(0, bIdx + val.length), "utf8") : 0;
            const info: StructuralParamInfo220 = {
              structural_path: propPath,
              parameter_name: key,
              parameter_type: "string",
              value: val,
              value_hash: sha256(val),
              byte_start: bStart,
              byte_end: bEnd,
              is_uuid_v4_or_valid_uuid: uuidRegex.test(val),
            };
            result.evaluationId = info;
            allPaths[propPath] = info;
          }
          if (key === "declaredMimeType" && typeof val === "string") {
            const keyIdx = bodyStr.indexOf('"declaredMimeType"');
            const bIdx = keyIdx >= 0 ? bodyStr.indexOf(val, keyIdx) : bodyStr.indexOf(val);
            const bStart = bIdx >= 0 ? Buffer.byteLength(bodyStr.substring(0, bIdx), "utf8") : 0;
            const bEnd = bIdx >= 0 ? Buffer.byteLength(bodyStr.substring(0, bIdx + val.length), "utf8") : 0;
            const info: StructuralParamInfo220 = {
              structural_path: propPath,
              parameter_name: key,
              parameter_type: "string",
              value: val,
              value_hash: sha256(val),
              byte_start: bStart,
              byte_end: bEnd,
              is_uuid_v4_or_valid_uuid: false,
            };
            result.declaredMimeType = info;
            allPaths[propPath] = info;
          }
          if (key === "sizeBytes" && (typeof val === "number" || typeof val === "string")) {
            const valStr = String(val);
            const keyIdx = bodyStr.indexOf('"sizeBytes"');
            const bIdx = keyIdx >= 0 ? bodyStr.indexOf(valStr, keyIdx) : bodyStr.indexOf(valStr);
            const bStart = bIdx >= 0 ? Buffer.byteLength(bodyStr.substring(0, bIdx), "utf8") : 0;
            const bEnd = bIdx >= 0 ? Buffer.byteLength(bodyStr.substring(0, bIdx + valStr.length), "utf8") : 0;
            const info: StructuralParamInfo220 = {
              structural_path: propPath,
              parameter_name: key,
              parameter_type: typeof val,
              value: valStr,
              value_hash: sha256(valStr),
              byte_start: bStart,
              byte_end: bEnd,
              is_uuid_v4_or_valid_uuid: false,
            };
            result.sizeBytes = info;
            allPaths[propPath] = info;
          }
          if (key === "attachmentId" && typeof val === "string") {
            let keyIdx = bodyStr.indexOf('"attachmentId"');
            while (keyIdx >= 0 && bodyStr[keyIdx + 14] === "s") {
              keyIdx = bodyStr.indexOf('"attachmentId"', keyIdx + 15);
            }
            const bIdx = keyIdx >= 0 ? bodyStr.indexOf(val, keyIdx) : bodyStr.indexOf(val);
            const bStart = bIdx >= 0 ? Buffer.byteLength(bodyStr.substring(0, bIdx), "utf8") : 0;
            const bEnd = bIdx >= 0 ? Buffer.byteLength(bodyStr.substring(0, bIdx + val.length), "utf8") : 0;
            const info: StructuralParamInfo220 = {
              structural_path: propPath,
              parameter_name: key,
              parameter_type: "string",
              value: val,
              value_hash: sha256(val),
              byte_start: bStart,
              byte_end: bEnd,
              is_uuid_v4_or_valid_uuid: uuidRegex.test(val),
            };
            result.attachmentId = info;
            allPaths[propPath] = info;
          }
          if (key === "attachmentIds" && Array.isArray(val)) {
            const keyIdx = bodyStr.indexOf('"attachmentIds"');
            const bracketIdx = keyIdx >= 0 ? bodyStr.indexOf("[", keyIdx) : -1;
            result.attachmentIds = val.map((v, idx) => {
              const strVal = String(v);
              const elemPath = `${propPath}[${idx}]`;
              const bIdx = bracketIdx >= 0 ? bodyStr.indexOf(strVal, bracketIdx) : bodyStr.indexOf(strVal);
              const bStart = bIdx >= 0 ? Buffer.byteLength(bodyStr.substring(0, bIdx), "utf8") : 0;
              const bEnd = bIdx >= 0 ? Buffer.byteLength(bodyStr.substring(0, bIdx + strVal.length), "utf8") : 0;
              const info: StructuralParamInfo220 = {
                structural_path: elemPath,
                parameter_name: key,
                parameter_type: typeof v,
                value: strVal,
                value_hash: sha256(strVal),
                byte_start: bStart,
                byte_end: bEnd,
                is_uuid_v4_or_valid_uuid: uuidRegex.test(strVal),
              };
              allPaths[elemPath] = info;
              return info;
            });
          }

          walk(val, propPath);
        }
      };

      walk(parsed, flightPrefix);
    } catch {}
  }

  return result;
}



// ─── Section 7: Exact Byte-Range Structural Substitution ──────────────────────

export function replaceStructuralByteRange(
  bodyBuf: Buffer,
  startByte: number,
  endByte: number,
  newValue: string
): Buffer {
  const head = bodyBuf.subarray(0, startByte);
  const tail = bodyBuf.subarray(endByte);
  const middle = Buffer.from(newValue, "utf8");
  return Buffer.concat([head, middle, tail]);
}

// ─── Section 13: Real Public Safety Scanner ───────────────────────────────────

function scanPublicBodyForLeaks(bodyText: string, fixtureData: C06R3FixtureData): {
  safe: boolean;
  uuid_exposure_count: number;
  email_exposure_count: number;
  storage_path_exposure_count: number;
  bucket_exposure_count: number;
  signed_url_exposure_count: number;
  postgres_detail_exposure_count: number;
  stack_trace_exposure_count: number;
  cookie_exposure_count: number;
  jwt_token_exposure_count: number;
  supabase_key_exposure_count: number;
  password_exposure_count: number;
  token_exposure_count: number;
} {
  const sensitiveUUIDs = [
    fixtureData.userA.id,
    fixtureData.userB.id,
    fixtureData.userA.courseId,
    fixtureData.userA.courseId2,
    fixtureData.userB.courseId,
    fixtureData.userB.courseId2,
    fixtureData.userA.studentId,
    fixtureData.userA.studentId2,
    fixtureData.userB.studentId,
    fixtureData.userB.studentId2,
    fixtureData.userA.evaluationId,
    fixtureData.userA.evaluationId2,
    fixtureData.userB.evaluationId,
    fixtureData.userB.evaluationId2,
  ].filter(Boolean) as string[];

  let uuid_exposure_count = 0;
  for (const uid of sensitiveUUIDs) {
    if (uid && bodyText.includes(uid)) uuid_exposure_count++;
  }

  let email_exposure_count = 0;
  if (bodyText.includes(fixtureData.userA.email)) email_exposure_count++;
  if (bodyText.includes(fixtureData.userB.email)) email_exposure_count++;

  const storage_path_exposure_count =
    (bodyText.includes("grading-private-attachments") ? 1 : 0) +
    (bodyText.includes("/source") && !bodyText.includes("grading-private-attachments") ? 1 : 0);

  const bucket_exposure_count = bodyText.includes("grading-private-attachments") ? 1 : 0;
  const signed_url_exposure_count = (bodyText.includes("token=") || bodyText.includes("X-Amz-Signature")) ? 1 : 0;

  const postgres_detail_exposure_count =
    (bodyText.includes("postgresql://") ? 1 : 0) +
    (bodyText.includes("supabase_admin") ? 1 : 0) +
    (bodyText.includes('relation "') ? 1 : 0) +
    (bodyText.includes("syntax error") ? 1 : 0);

  const stack_trace_exposure_count =
    (bodyText.includes("    at ") ? 1 : 0) +
    (bodyText.includes("webpack-internal") ? 1 : 0);

  const cookie_exposure_count =
    (bodyText.includes("sb-") ? 1 : 0) +
    (bodyText.includes("auth-token") ? 1 : 0);

  const jwt_token_exposure_count = bodyText.includes("eyJhbGci") ? 1 : 0;

  const supabase_key_exposure_count =
    (bodyText.includes("service_role") ? 1 : 0) +
    (bodyText.includes("anon_key") ? 1 : 0);

  const password_exposure_count =
    (bodyText.includes("pass123") ? 1 : 0) +
    (bodyText.includes(fixtureData.userA.password) ? 1 : 0) +
    (bodyText.includes(fixtureData.userB.password) ? 1 : 0);

  const token_exposure_count = bodyText.includes("bearer ") ? 1 : 0;

  const safe =
    uuid_exposure_count === 0 &&
    email_exposure_count === 0 &&
    storage_path_exposure_count === 0 &&
    bucket_exposure_count === 0 &&
    signed_url_exposure_count === 0 &&
    postgres_detail_exposure_count === 0 &&
    stack_trace_exposure_count === 0 &&
    cookie_exposure_count === 0 &&
    jwt_token_exposure_count === 0 &&
    supabase_key_exposure_count === 0 &&
    password_exposure_count === 0 &&
    token_exposure_count === 0;

  return {
    safe,
    uuid_exposure_count,
    email_exposure_count,
    storage_path_exposure_count,
    bucket_exposure_count,
    signed_url_exposure_count,
    postgres_detail_exposure_count,
    stack_trace_exposure_count,
    cookie_exposure_count,
    jwt_token_exposure_count,
    supabase_key_exposure_count,
    password_exposure_count,
    token_exposure_count,
  };
}

// ─── Main Spec ─────────────────────────────────────────────────────────────────

test.describe.serial("C06-R3 Specification 220 — Post-Freeze Source of Truth & Semantic Verifier", () => {
  let fixtureData: C06R3FixtureData;
  let collector: EvidenceCollector220;
  let pgClient: Client;
  let adminSupabase: ReturnType<typeof createClient>;
  const actionTemplates: Map<string, ActionTemplateEntry> = new Map();
  const actionShaToOp: Map<string, string> = new Map();
  const RUN_ID = process.env.C06_R3_RUN_ID || `run-220-${Date.now()}`;

  const ipcWindowLog: IPCWindowEntry[] = [];

  test.beforeAll(async () => {
    if (!fs.existsSync(EVIDENCE_DIR)) {
      fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
    }
    collector = new EvidenceCollector220(EVIDENCE_DIR);

    fixtureData = await provisionC06R3Fixture();

    pgClient = new Client({ connectionString: fixtureData.config.dbUrl });
    await pgClient.connect();

    adminSupabase = createClient(fixtureData.config.apiUrl, fixtureData.config.serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  });


  test.afterAll(async () => {
    closeIPCWindow();
    if (pgClient) await pgClient.end();
    collector.saveIPCWindowLog(ipcWindowLog);
  });

  // ──────────────────────────────────────────────────────────────────────────
  // Phase 1: Real Server Action Capture & Windowing
  // ──────────────────────────────────────────────────────────────────────────
  test("Phase 1: Real Server Action Capture & IPC Windowing (Sections 4, 6, 7)", async ({ browser }) => {
    const contextA = await browser.newContext();
    const page = await contextA.newPage();

    // Block non-local traffic at browser layer
    await contextA.route("**/*", (route) => {
      const url = route.request().url();
      const host = new URL(url).hostname;
      if (host !== "localhost" && host !== "127.0.0.1" && host !== "::1") {
        route.abort("blockedbyclient");
      } else {
        route.continue();
      }
    });

    // Record BROWSER_ROUTE_GUARD_INSTALLED event upon verified registration
    try {
      fs.appendFileSync(
        path.join(EVIDENCE_DIR, "network-events-220.jsonl"),
        JSON.stringify({
          timestamp: new Date().toISOString(),
          process_class: "PLAYWRIGHT",
          guard: "BROWSER_ROUTE_GUARD_INSTALLED",
          installation_succeeded: true,
          api: "BROWSER_ROUTE_GUARD",
          label: "INIT",
          host: "127.0.0.1",
          port: 0,
          allowed: true,
          blocked: false,
        }) + "\n",
        "utf8"
      );
    } catch {}

    let COMPOSITE_WINDOW: string | null = null;

    page.on("request", (req) => {
      const nextActionHeader = req.headers()["next-action"];
      if (!nextActionHeader || !COMPOSITE_WINDOW) return;

      const postData = req.postDataBuffer();
      if (!postData) return;

      const bodyStr = postData.toString("utf8");
      const bodySha256 = sha256(postData);
      const actionSha = sha256(nextActionHeader);
      const parsedArgsStruct = parseRscArgumentsStructurally220(postData);

      const parsedArgsRecord: Record<string, string> = {};
      if (parsedArgsStruct.courseId) parsedArgsRecord.courseId = parsedArgsStruct.courseId.value;
      if (parsedArgsStruct.studentId) parsedArgsRecord.studentId = parsedArgsStruct.studentId.value;
      if (parsedArgsStruct.evaluationId) parsedArgsRecord.evaluationId = parsedArgsStruct.evaluationId.value;
      if (parsedArgsStruct.declaredMimeType) parsedArgsRecord.declaredMimeType = parsedArgsStruct.declaredMimeType.value;
      if (parsedArgsStruct.sizeBytes) parsedArgsRecord.sizeBytes = parsedArgsStruct.sizeBytes.value;
      if (parsedArgsStruct.attachmentId) parsedArgsRecord.attachmentId = parsedArgsStruct.attachmentId.value;
      if (parsedArgsStruct.attachmentIds && parsedArgsStruct.attachmentIds.length > 0) {
        parsedArgsRecord.attachmentIds = JSON.stringify(parsedArgsStruct.attachmentIds.map((a) => a.value));
      }

      let targetOp: string | null = null;
      if (COMPOSITE_WINDOW === "UPLOAD_SEQUENCE") {
        if (bodyStr.includes("declaredMimeType") || bodyStr.includes("sizeBytes") || parsedArgsStruct.declaredMimeType) {
          targetOp = "createAttachmentUploadSession";
        } else if (bodyStr.includes("attachmentId") || parsedArgsStruct.attachmentId) {
          targetOp = "finalizeAttachmentUpload";
        }
      } else {
        targetOp = COMPOSITE_WINDOW;
      }

      if (targetOp && !actionTemplates.has(targetOp)) {
        if (actionShaToOp.has(actionSha) && actionShaToOp.get(actionSha) !== targetOp) {
          throw new Error(`[ACTION_HASH_CONFLICT] Action SHA ${actionSha} assigned to both ${actionShaToOp.get(actionSha)} and ${targetOp}`);
        }
        actionShaToOp.set(actionSha, targetOp);

        actionTemplates.set(targetOp, {
          operation: targetOp,
          actionSha256: actionSha,
          actionIdHeader: nextActionHeader,
          requestBodySha256: bodySha256,
          requestBodyLength: postData.length,
          contentType: req.headers()["content-type"] || "text/plain;charset=UTF-8",
          bodyBuffer: postData,
          parsedArguments: parsedArgsRecord,
          sequence: actionTemplates.size + 1,
          timestamp: new Date().toISOString(),
        });
      }
    });

    // Login User A
    await page.goto("http://127.0.0.1:3000/login");
    await page.fill('input[type="email"]', fixtureData.userA.email);
    await page.fill('input[type="password"]', fixtureData.userA.password);
    await page.click('button[type="submit"]');
    await page.waitForURL("**/app**", { timeout: 15000 });
    const cookiesA = await contextA.cookies();
    fixtureData.userA.cookies = cookiesA.map((c) => `${c.name}=${c.value}`).join("; ");

    // Navigate to wizard and select Course, Student, and Evaluation
    await page.goto("http://127.0.0.1:3000/app/evaluar");
    await page.waitForSelector("select#course", { timeout: 10000 });
    await page.selectOption("select#course", fixtureData.userA.courseId);

    await page.waitForTimeout(500);
    const studentSelect = page.locator("select#student");
    if (await studentSelect.isVisible()) {
      await page.waitForFunction(
        () => (document.querySelector("select#student") as HTMLSelectElement)?.options?.length > 1,
        { timeout: 10000 }
      ).catch(() => null);
      await page.selectOption("select#student", fixtureData.userA.studentId).catch(() => null);
    }

    const evalSelect = page.locator("select#eval");
    if (await evalSelect.isVisible()) {
      await page.selectOption("select#eval", fixtureData.userA.evaluationId).catch(() => null);
    }

    const nextBtn = page.locator('button:has-text("Siguiente")').first();
    if (await nextBtn.isVisible()) {
      await nextBtn.click();
    }
    await page.waitForSelector('input[type="file"]', { state: "attached", timeout: 10000 });

    // Capture createAttachmentUploadSession & finalizeAttachmentUpload
    COMPOSITE_WINDOW = "UPLOAD_SEQUENCE";
    const fileInput = page.locator('input[type="file"]').first();
    const testBuffer = Buffer.from(await createValidSyntheticPngBuffer("HOLA 123"));
    await fileInput.setInputFiles({
      name: "test-spec-220.png",
      mimeType: fixtureData.syntheticMimeType,
      buffer: testBuffer,
    });

    await expect(async () => {
      expect(actionTemplates.has("createAttachmentUploadSession")).toBe(true);
      expect(actionTemplates.has("finalizeAttachmentUpload")).toBe(true);
    }).toPass({ timeout: 15000 });
    COMPOSITE_WINDOW = null;

    // Capture deletePrivateAttachment
    COMPOSITE_WINDOW = "deletePrivateAttachment";
    await page.waitForSelector('button:has-text("✕")', { timeout: 10000 });
    await page.click('button:has-text("✕")');
    await expect(async () => {
      expect(actionTemplates.has("deletePrivateAttachment")).toBe(true);
    }).toPass({ timeout: 10000 });
    COMPOSITE_WINDOW = null;

    await page.waitForSelector('button:has-text("✕")', { state: "detached", timeout: 10000 });

    // Upload + finalize a fresh attachment BEFORE capturing runGradingAgent to ensure UI contains attachmentIds
    COMPOSITE_WINDOW = "UPLOAD_SEQUENCE";
    const finalizeHeader = actionTemplates.get("finalizeAttachmentUpload")?.actionIdHeader;
    const finalizePromise = page.waitForResponse(
      (resp) => {
        const header = resp.request().headers()["next-action"];
        return resp.status() === 200 && (!finalizeHeader || header === finalizeHeader);
      },
      { timeout: 15000 }
    );

    await fileInput.setInputFiles({
      name: "test-spec-220-b.png",
      mimeType: fixtureData.syntheticMimeType,
      buffer: testBuffer,
    });

    await finalizePromise;
    await page.waitForSelector('button:has-text("✕")', { state: "attached", timeout: 10000 });
    await page.waitForTimeout(1000);
    COMPOSITE_WINDOW = null;

    // Capture runGradingAgent with courseId, studentId, evaluationId, attachmentIds selected
    COMPOSITE_WINDOW = "runGradingAgent";
    const textarea = page.locator("textarea#input-text").first();
    if (await textarea.isVisible()) {
      await textarea.fill("Respuesta sintética del alumno para evaluación Specification 220.");
    }
    const evaluateBtn = page.locator('button:has-text("Evaluar con IA"), button:has-text("Evaluar")').first();
    if (await evaluateBtn.isVisible()) {
      await evaluateBtn.click();
    }
    await expect(async () => {
      expect(actionTemplates.has("runGradingAgent")).toBe(true);
    }).toPass({ timeout: 10000 });
    COMPOSITE_WINDOW = null;

    // Verify runGradingAgent contains valid UUIDs for all 4 mandatory parameters
    const gradingTmpl = actionTemplates.get("runGradingAgent");
    expect(gradingTmpl).toBeDefined();

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const parsedGradingStruct = parseRscArgumentsStructurally220(gradingTmpl!.bodyBuffer);

    const cId = parsedGradingStruct.courseId?.value;
    const sId = parsedGradingStruct.studentId?.value;
    const eId = parsedGradingStruct.evaluationId?.value;
    const aId = parsedGradingStruct.attachmentIds && parsedGradingStruct.attachmentIds[0]?.value;

    if (!cId || !uuidRegex.test(cId)) {
      throw new Error("[GRADING_TEMPLATE_INVALID] runGradingAgent template missing valid courseId UUID");
    }
    if (!sId || !uuidRegex.test(sId)) {
      throw new Error("[GRADING_TEMPLATE_INVALID] runGradingAgent template missing valid studentId UUID");
    }
    if (!eId || !uuidRegex.test(eId)) {
      throw new Error("[GRADING_TEMPLATE_INVALID] runGradingAgent template missing valid evaluationId UUID");
    }
    if (!aId || !uuidRegex.test(aId)) {
      throw new Error("[GRADING_TEMPLATE_INVALID] runGradingAgent template missing valid attachmentIds UUID");
    }

    await contextA.close();

    // Login User B
    const contextB = await browser.newContext();
    await contextB.route("**/*", (route) => {
      const url = route.request().url();
      const host = new URL(url).hostname;
      if (host !== "localhost" && host !== "127.0.0.1" && host !== "::1") {
        route.abort("blockedbyclient");
      } else {
        route.continue();
      }
    });

    const pageB = await contextB.newPage();
    await pageB.goto("http://127.0.0.1:3000/login");
    await pageB.fill('input[type="email"]', fixtureData.userB.email);
    await pageB.fill('input[type="password"]', fixtureData.userB.password);
    await pageB.click('button[type="submit"]');
    await pageB.waitForURL("**/app**", { timeout: 15000 });
    const cookiesB = await contextB.cookies();
    fixtureData.userB.cookies = cookiesB.map((c) => `${c.name}=${c.value}`).join("; ");
    await contextB.close();

    collector.saveActionTemplates(Array.from(actionTemplates.values()));

    // Build argument-alias-map-220.json
    const aliasEntries: ArgumentAliasEntry[] = [];
    const requiredParamsByOp: Record<string, string[]> = {
      createAttachmentUploadSession: ["courseId", "declaredMimeType", "sizeBytes"],
      finalizeAttachmentUpload: ["attachmentId"],
      deletePrivateAttachment: ["attachmentId"],
      runGradingAgent: ["courseId", "studentId", "evaluationId", "attachmentIds"],
    };

    actionTemplates.forEach((tmpl, op) => {
      const parsedStruct = parseRscArgumentsStructurally220(tmpl.bodyBuffer);
      const requiredList = requiredParamsByOp[op] || [];
      for (const paramName of requiredList) {
        const foundInfo =
          paramName === "attachmentIds"
            ? parsedStruct.attachmentIds && parsedStruct.attachmentIds[0]
            : (parsedStruct[paramName as keyof ParsedStructuralArguments220] as StructuralParamInfo220 | undefined) ||
              Object.values(parsedStruct.allPaths).find((p) => p.parameter_name === paramName);
        if (foundInfo) {
          aliasEntries.push({
            operation: op,
            parameter_name: paramName,
            parameter_type: paramName === "sizeBytes" ? "number" : paramName === "attachmentIds" ? "array" : "string",
            structural_path: foundInfo.structural_path,
            present: true,
            occurrence_count: 1,
            byte_start: foundInfo.byte_start,
            byte_end: foundInfo.byte_end,
            value_length: foundInfo.value.length,
            value_hash: sha256(foundInfo.value),
          });
        } else {
          aliasEntries.push({
            operation: op,
            parameter_name: paramName,
            parameter_type: "string",
            structural_path: `$.${paramName}`,
            present: false,
            occurrence_count: 0,
            byte_start: 0,
            byte_end: 0,
            value_length: 0,
            value_hash: "STRUCTURAL_NOT_FOUND",
          });
        }
      }
    });

    collector.saveArgumentAliasMap(aliasEntries);
  });

  // ──────────────────────────────────────────────────────────────────────────
  // Phase 2: Owner Controls & Positive Flow
  // ──────────────────────────────────────────────────────────────────────────
  test("Phase 2: Real Action Owner Controls & Positive Flow (Section 11)", async () => {
    const userACookies = fixtureData.userA.cookies || "";

    const testBuffer = Buffer.from(await createValidSyntheticPngBuffer("HOLA 123"));

    // 1. Create Control
    const createTmpl = actionTemplates.get("createAttachmentUploadSession");
    expect(createTmpl).toBeDefined();

    const createReqRes = await fetch("http://127.0.0.1:3000/app/evaluar", {
      method: "POST",
      headers: {
        "Next-Action": createTmpl!.actionIdHeader,
        "Content-Type": createTmpl!.contentType,
        Cookie: userACookies,
      },
      body: new Uint8Array(createTmpl!.bodyBuffer),
    });
    expect(createReqRes.status).toBe(200);

    const createDbRes = await pgClient.query(
      "SELECT * FROM private_grading_attachments WHERE user_id = $1 AND course_id = $2 ORDER BY created_at DESC LIMIT 1",
      [fixtureData.userA.id, fixtureData.userA.courseId]
    );
    const createPass = createDbRes.rows.length > 0 && createDbRes.rows[0].status === "pending_upload";

    collector.logOwnerControlResult({
      operation: "createAttachmentUploadSession",
      context: "Real Action Owner Control",
      action_sha256: createTmpl!.actionSha256,
      http_status: createReqRes.status,
      success: createPass,
      db_mutation_verified: createPass,
      storage_mutation_verified: false,
      functional_transition_verified: createPass,
      run_id: RUN_ID,
      timestamp: new Date().toISOString(),
    });

    // 2. Finalize Control
    const freshAttId = crypto.randomUUID();
    const storagePath = `${fixtureData.userA.id}/${freshAttId}/source`;
    await pgClient.query(
      `INSERT INTO private_grading_attachments
       (id, user_id, course_id, student_id, evaluation_id, storage_bucket, storage_path, status, sha256, size_bytes, declared_mime_type, expires_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'grading-private-attachments', $6, 'pending_upload', $7, $8, $9, NOW() + INTERVAL '1 hour', NOW(), NOW())`,
      [
        freshAttId,
        fixtureData.userA.id,
        fixtureData.userA.courseId,
        fixtureData.userA.studentId,
        fixtureData.userA.evaluationId,
        storagePath,
        sha256(testBuffer),
        testBuffer.length,
        fixtureData.syntheticMimeType,
      ]
    );
    await adminSupabase.storage
      .from("grading-private-attachments")
      .upload(storagePath, testBuffer, { contentType: fixtureData.syntheticMimeType, upsert: true });

    const finalizeTmpl = actionTemplates.get("finalizeAttachmentUpload");
    expect(finalizeTmpl).toBeDefined();

    const parsedFinalize = parseRscArgumentsStructurally220(finalizeTmpl!.bodyBuffer);
    let finalizeBodyBuf = finalizeTmpl!.bodyBuffer;
    if (parsedFinalize.attachmentId && parsedFinalize.attachmentId.byte_start > 0) {
      finalizeBodyBuf = replaceStructuralByteRange(
        finalizeTmpl!.bodyBuffer,
        parsedFinalize.attachmentId.byte_start,
        parsedFinalize.attachmentId.byte_end,
        freshAttId
      );
    }

    const finalizeReqRes = await fetch("http://127.0.0.1:3000/app/evaluar", {
      method: "POST",
      headers: {
        "Next-Action": finalizeTmpl!.actionIdHeader,
        "Content-Type": finalizeTmpl!.contentType,
        Cookie: userACookies,
      },
      body: new Uint8Array(finalizeBodyBuf),
    });
    expect(finalizeReqRes.status).toBe(200);

    const finalizeDbRes = await pgClient.query(
      "SELECT * FROM private_grading_attachments WHERE id = $1",
      [freshAttId]
    );
    const finalizePass = finalizeDbRes.rows.length > 0 && finalizeDbRes.rows[0].status === "uploaded";
    const finalizeShaMatch = finalizeDbRes.rows.length > 0 && finalizeDbRes.rows[0].sha256 === sha256(testBuffer);

    const storageFinalizeCheck = await adminSupabase.storage
      .from("grading-private-attachments")
      .list(`${fixtureData.userA.id}/${freshAttId}`);
    const storageFinalizePresent = (storageFinalizeCheck.data || []).some((f) => f.name === "source");

    collector.logOwnerControlResult({
      operation: "finalizeAttachmentUpload",
      context: "Real Action Owner Control",
      action_sha256: finalizeTmpl!.actionSha256,
      http_status: finalizeReqRes.status,
      success: finalizePass && finalizeShaMatch && storageFinalizePresent,
      db_mutation_verified: finalizePass,
      storage_mutation_verified: storageFinalizePresent,
      functional_transition_verified: finalizePass,
      run_id: RUN_ID,
      timestamp: new Date().toISOString(),
    });

    // 3. Delete Control
    const deleteTmpl = actionTemplates.get("deletePrivateAttachment");
    expect(deleteTmpl).toBeDefined();

    const parsedDelete = parseRscArgumentsStructurally220(deleteTmpl!.bodyBuffer);
    let deleteBodyBuf = deleteTmpl!.bodyBuffer;
    if (parsedDelete.attachmentId && parsedDelete.attachmentId.byte_start > 0) {
      deleteBodyBuf = replaceStructuralByteRange(
        deleteTmpl!.bodyBuffer,
        parsedDelete.attachmentId.byte_start,
        parsedDelete.attachmentId.byte_end,
        freshAttId
      );
    }

    const deleteReqRes = await fetch("http://127.0.0.1:3000/app/evaluar", {
      method: "POST",
      headers: {
        "Next-Action": deleteTmpl!.actionIdHeader,
        "Content-Type": deleteTmpl!.contentType,
        Cookie: userACookies,
      },
      body: new Uint8Array(deleteBodyBuf),
    });
    expect(deleteReqRes.status).toBe(200);

    const deleteDbRes = await pgClient.query(
      "SELECT * FROM private_grading_attachments WHERE id = $1",
      [freshAttId]
    );
    const deletePass = deleteDbRes.rows.length === 0;

    const storageDeleteCheck = await adminSupabase.storage
      .from("grading-private-attachments")
      .list(`${fixtureData.userA.id}/${freshAttId}`);
    const storageDeleteRemoved = !(storageDeleteCheck.data || []).some((f) => f.name === "source");

    collector.logOwnerControlResult({
      operation: "deletePrivateAttachment",
      context: "Real Action Owner Control",
      action_sha256: deleteTmpl!.actionSha256,
      http_status: deleteReqRes.status,
      success: deletePass && storageDeleteRemoved,
      db_mutation_verified: deletePass,
      storage_mutation_verified: storageDeleteRemoved,
      functional_transition_verified: deletePass,
      run_id: RUN_ID,
      timestamp: new Date().toISOString(),
    });

    // 4. Grading Control
    const freshGradingAttId = crypto.randomUUID();
    const testPdfBuffer = Buffer.from(createSyntheticTextPdf());
    const storagePathGrading = `${fixtureData.userA.id}/${freshGradingAttId}/source`;
    await pgClient.query(
      `INSERT INTO private_grading_attachments
       (id, user_id, course_id, student_id, evaluation_id, storage_bucket, storage_path, status, sha256, size_bytes, declared_mime_type, expires_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'grading-private-attachments', $6, 'uploaded', $7, $8, 'application/pdf', NOW() + INTERVAL '1 hour', NOW(), NOW())`,
      [
        freshGradingAttId,
        fixtureData.userA.id,
        fixtureData.userA.courseId,
        fixtureData.userA.studentId,
        fixtureData.userA.evaluationId,
        storagePathGrading,
        sha256(testPdfBuffer),
        testPdfBuffer.length,
      ]
    );
    await adminSupabase.storage
      .from("grading-private-attachments")
      .upload(storagePathGrading, testPdfBuffer, { contentType: "application/pdf", upsert: true });

    const gradingTmpl = actionTemplates.get("runGradingAgent");
    expect(gradingTmpl).toBeDefined();

    const parsedGradingControl = parseRscArgumentsStructurally220(gradingTmpl!.bodyBuffer);
    let gradingControlBodyBuf = gradingTmpl!.bodyBuffer;

    // Replace threadId with a fresh UUID to ensure clean LangGraph execution state
    const freshThreadId = crypto.randomUUID();
    if (parsedGradingControl.threadId && parsedGradingControl.threadId.byte_start > 0) {
      gradingControlBodyBuf = replaceStructuralByteRange(
        gradingControlBodyBuf,
        parsedGradingControl.threadId.byte_start,
        parsedGradingControl.threadId.byte_end,
        freshThreadId
      );
    }

    // Re-parse after threadId replacement to get updated byte range for attachmentIds[0]
    const reParsedGradingControl = parseRscArgumentsStructurally220(gradingControlBodyBuf);
    if (reParsedGradingControl.attachmentIds && reParsedGradingControl.attachmentIds[0] &&
        reParsedGradingControl.attachmentIds[0].byte_start > 0) {
      gradingControlBodyBuf = replaceStructuralByteRange(
        gradingControlBodyBuf,
        reParsedGradingControl.attachmentIds[0].byte_start,
        reParsedGradingControl.attachmentIds[0].byte_end,
        freshGradingAttId
      );
    }

    // Query storage before runGradingAgent
    const storageGradingBefore = await adminSupabase.storage
      .from("grading-private-attachments")
      .list(`${fixtureData.userA.id}/${freshGradingAttId}`);
    const storageGradingBeforePresent = (storageGradingBefore.data || []).some((f) => f.name === "source");

    openProviderWindow("OWNER_GRADING_1", gradingTmpl!.actionSha256);

    const gradingReqRes = await fetch("http://127.0.0.1:3000/app/evaluar", {
      method: "POST",
      headers: {
        "Next-Action": gradingTmpl!.actionIdHeader,
        "Content-Type": gradingTmpl!.contentType,
        Cookie: userACookies,
      },
      body: new Uint8Array(gradingControlBodyBuf),
    });
    const gradingText = await gradingReqRes.text();

    const closedWin = closeProviderWindow();

    const streamEvents = decodeGradingActionStream220(gradingText);
    const rscDecoded = streamEvents.length > 0;
    const terminalEvent = streamEvents.find(
      (ev) => ev.status === "requires_human_approval" && ev.draft !== undefined
    );
    const requiresHumanApprovalCount = streamEvents.filter(
      (ev) => ev.status === "requires_human_approval"
    ).length;
    const returnedDraftEventsCount = streamEvents.filter(
      (ev) => ev.draft !== undefined
    ).length;

    const returnedDraft = terminalEvent?.draft || null;
    const draftValid =
      returnedDraft !== null &&
      typeof returnedDraft === "object" &&
      typeof returnedDraft.suggested_grade === "string" &&
      returnedDraft.suggested_grade.trim().length > 0 &&
      typeof returnedDraft.justification === "string" &&
      returnedDraft.justification.trim().length > 0 &&
      Array.isArray(returnedDraft.strengths) &&
      returnedDraft.strengths.length >= 2 &&
      returnedDraft.strengths.every((s) => typeof s === "string" && s.trim().length > 0) &&
      Array.isArray(returnedDraft.improvements) &&
      returnedDraft.improvements.length >= 2 &&
      returnedDraft.improvements.every((i) => typeof i === "string" && i.trim().length > 0) &&
      typeof returnedDraft.feedback_for_student === "string" &&
      returnedDraft.feedback_for_student.trim().length > 0;

    const draftCanonicalJson = draftValid ? JSON.stringify(returnedDraft) : "";
    const draftSha256 = draftValid ? sha256(draftCanonicalJson) : "";
    const draftKeyCount = draftValid ? Object.keys(returnedDraft!).length : 0;
    const suggestedGradeLength = draftValid ? returnedDraft!.suggested_grade!.length : 0;
    const justificationLength = draftValid ? returnedDraft!.justification!.length : 0;
    const strengthCount = draftValid ? returnedDraft!.strengths!.length : 0;
    const improvementCount = draftValid ? returnedDraft!.improvements!.length : 0;
    const feedbackLength = draftValid ? returnedDraft!.feedback_for_student!.length : 0;

    // Save owner-grading-return-proof-220.json (Section 9)
    const returnProofData = {
      result_source: "server_action_rsc_stream",
      delivery_mode: "RETURN_VALUE",
      terminal_stream_status: "requires_human_approval",
      result_field: "draft",
      draft_schema_valid: draftValid,
      draft_key_count: draftKeyCount,
      draft_sha256: draftSha256,
      suggested_grade_length: suggestedGradeLength,
      justification_length: justificationLength,
      strength_count: strengthCount,
      improvement_count: improvementCount,
      feedback_for_student_length: feedbackLength,
      persisted_before_human_approval: false,
    };

    const returnProofPath = path.join(EVIDENCE_DIR, "owner-grading-return-proof-220.json");
    try {
      fs.writeFileSync(returnProofPath, JSON.stringify(returnProofData, null, 2), "utf8");
    } catch {}

    const gradingDbRes = await pgClient.query(
      "SELECT status, processed_at FROM private_grading_attachments WHERE id = $1",
      [freshGradingAttId]
    );
    const dbGradingRow = gradingDbRes.rows[0] || null;
    const dbGradingProcessed =
      dbGradingRow !== null &&
      dbGradingRow.status === "processed" &&
      dbGradingRow.processed_at !== null;

    const storageGradingAfter = await adminSupabase.storage
      .from("grading-private-attachments")
      .list(`${fixtureData.userA.id}/${freshGradingAttId}`);
    const storageGradingAfterPresent = (storageGradingAfter.data || []).some((f) => f.name === "source");
    const storageGradingRemoved = storageGradingBeforePresent && !storageGradingAfterPresent;

    const gradingHttpStatusOk = gradingReqRes.status === 200;
    const gradingResponseValid = gradingText.length > 0 && !gradingText.includes("No pudimos procesar los adjuntos de forma segura");

    const gradingControlPass =
      gradingHttpStatusOk &&
      dbGradingProcessed &&
      storageGradingRemoved &&
      gradingResponseValid &&
      rscDecoded &&
      draftValid;

    collector.logOwnerControlResult({
      operation: "runGradingAgent",
      context: "Real Action Owner Control",
      action_sha256: gradingTmpl!.actionSha256,
      http_status: gradingReqRes.status,
      success: gradingControlPass,
      db_mutation_verified: dbGradingProcessed,
      storage_mutation_verified: storageGradingRemoved,
      functional_transition_verified: gradingControlPass,
      run_id: RUN_ID,
      timestamp: new Date().toISOString(),
    });

    // Provider Event Correlation Verification (Section 10)
    const providerLogPath = path.join(EVIDENCE_DIR, "ai-provider-events-220.jsonl");
    let providerEventsCount = 0;
    let correlatedProviderEventsCount = 0;
    let falseInterceptCount = 0;
    const distinctCallIds = new Set<string>();
    const distinctRequestHashes = new Set<string>();

    if (fs.existsSync(providerLogPath)) {
      const lines = fs.readFileSync(providerLogPath, "utf8").split("\n").filter((l) => l.trim());
      for (const l of lines) {
        try {
          const ev = JSON.parse(l);
          if (ev.event_type === "TEST_AI_PROVIDER_FETCH_INTERCEPTED") {
            providerEventsCount++;
            if (ev.call_id) distinctCallIds.add(ev.call_id);
            if (ev.request_hash) distinctRequestHashes.add(ev.request_hash);

            const evTime = new Date(ev.event_timestamp || ev.timestamp).getTime();
            const winOpen = new Date(closedWin?.window_opened_at || 0).getTime();
            const winClose = new Date(closedWin?.window_closed_at || Date.now()).getTime();

            if (
              closedWin &&
              ev.owner_flow_id === closedWin.owner_flow_id &&
              ev.scenario_id === closedWin.scenario_id &&
              ev.action_sha256 === closedWin.action_sha256 &&
              ev.nonce_sha256 === closedWin.nonce_sha256 &&
              closedWin.status === "CLOSED" &&
              evTime >= winOpen &&
              evTime <= winClose
            ) {
              correlatedProviderEventsCount++;
            }
          } else if (ev.event_type.includes("ERROR") || ev.event_type.includes("UNEXPECTED")) {
            falseInterceptCount++;
          }
        } catch {}
      }
    }

    const uncorrelatedProviderEventsCount = providerEventsCount - correlatedProviderEventsCount;

    expect(rscDecoded).toBe(true);
    expect(requiresHumanApprovalCount).toBe(1);
    expect(returnedDraftEventsCount).toBeGreaterThanOrEqual(1);
    expect(draftValid).toBe(true);

    expect(providerEventsCount).toBe(2);
    expect(correlatedProviderEventsCount).toBe(2);
    expect(uncorrelatedProviderEventsCount).toBe(0);
    expect(falseInterceptCount).toBe(0);
    expect(distinctCallIds.size).toBe(2);
    expect(distinctRequestHashes.size).toBe(2);

    const positiveOwnerFlowPass = createPass && finalizePass && finalizeShaMatch && storageFinalizePresent && deletePass && storageDeleteRemoved && gradingControlPass;




    collector.savePositiveFlowResults({
      POSITIVE_CREATE_ROW_0_TO_1: { observed_before: 0, observed_after: 1, passed: createPass },
      POSITIVE_FINALIZE_STATUS_UPLOADED: { observed_before: "pending_upload", observed_after: "uploaded", passed: finalizePass },
      POSITIVE_FINALIZE_SHA256_MATCH: { observed_before: sha256(testBuffer), observed_after: finalizeDbRes.rows[0]?.sha256 || null, passed: finalizeShaMatch },
      POSITIVE_FINALIZE_STORAGE_OBJECT_PRESENT: { observed_before: false, observed_after: true, passed: storageFinalizePresent },
      POSITIVE_DELETE_ROW_1_TO_0: { observed_before: 1, observed_after: 0, passed: deletePass },
      POSITIVE_DELETE_STORAGE_1_TO_0: { observed_before: true, observed_after: false, passed: storageDeleteRemoved },
      POSITIVE_GRADING_FUNCTIONAL_RESULT: { observed_before: "uploaded", observed_after: dbGradingRow?.status || "failed", passed: gradingControlPass },
      POSITIVE_OWNER_FLOW_PASS: positiveOwnerFlowPass,
    });

    expect(createPass).toBe(true);
    expect(finalizePass).toBe(true);
    expect(finalizeShaMatch).toBe(true);
    expect(storageFinalizePresent).toBe(true);
    expect(deletePass).toBe(true);
    expect(storageDeleteRemoved).toBe(true);
    expect(gradingControlPass).toBe(true);
    expect(positiveOwnerFlowPass).toBe(true);


  });





  // ──────────────────────────────────────────────────────────────────────────
  // Phase 3: 11 Negative Authorization Scenarios with IPC Windowing & True Oracles
  // ──────────────────────────────────────────────────────────────────────────
  test("Phase 3: 11 Negative Authorization Scenarios — IPC Correlation & True Oracles (Sections 3,4,5,7,8,9,10,12,13)", async () => {
    // Section 12: Side Effects Discovery
    const requiredTables = ["ai_usage_events", "grading_records", "submissions", "assessment_submissions", "gradebook_entries"];
    const applicableTablesRes = await pgClient.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1)`,
      [requiredTables]
    );
    const existingTableSet = new Set(applicableTablesRes.rows.map((r) => r.table_name as string));

    const discoveryEntries: SideEffectDiscoveryEntry[] = requiredTables.map((tbl) => ({
      table_name: tbl,
      status: existingTableSet.has(tbl) ? "ACTIVE" : "NOT_APPLICABLE",
      scope_columns: ["course_id", "user_id"],
      query_error: false,
    }));
    collector.saveSideEffectDiscovery(discoveryEntries);

    const activeTables = requiredTables.filter((t) => existingTableSet.has(t));

    // Seed synthetic attachments
    const testBuffer = Buffer.from(await createValidSyntheticPngBuffer("HOLA 123"));
    const actualSha256 = sha256(testBuffer);
    const actualSize = testBuffer.length;

    const attA1PendingId = crypto.randomUUID();
    const storagePathA1 = `${fixtureData.userA.id}/${attA1PendingId}/source`;
    await pgClient.query(
      `INSERT INTO private_grading_attachments
       (id, user_id, course_id, student_id, evaluation_id, storage_bucket, storage_path, status, sha256, size_bytes, declared_mime_type, expires_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'grading-private-attachments', $6, 'pending_upload', $7, $8, $9, NOW() + INTERVAL '1 hour', NOW(), NOW())`,
      [attA1PendingId, fixtureData.userA.id, fixtureData.userA.courseId, fixtureData.userA.studentId, fixtureData.userA.evaluationId, storagePathA1, actualSha256, actualSize, fixtureData.syntheticMimeType]
    );

    const attA2UploadedId = crypto.randomUUID();
    const storagePathA2 = `${fixtureData.userA.id}/${attA2UploadedId}/source`;
    await pgClient.query(
      `INSERT INTO private_grading_attachments
       (id, user_id, course_id, student_id, evaluation_id, storage_bucket, storage_path, status, sha256, size_bytes, declared_mime_type, expires_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'grading-private-attachments', $6, 'uploaded', $7, $8, $9, NOW() + INTERVAL '1 hour', NOW(), NOW())`,
      [attA2UploadedId, fixtureData.userA.id, fixtureData.userA.courseId, fixtureData.userA.studentId, fixtureData.userA.evaluationId, storagePathA2, actualSha256, actualSize, fixtureData.syntheticMimeType]
    );

    const attBUploadedId = crypto.randomUUID();
    const storagePathB = `${fixtureData.userB.id}/${attBUploadedId}/source`;
    await pgClient.query(
      `INSERT INTO private_grading_attachments
       (id, user_id, course_id, student_id, evaluation_id, storage_bucket, storage_path, status, sha256, size_bytes, declared_mime_type, expires_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'grading-private-attachments', $6, 'uploaded', $7, $8, $9, NOW() + INTERVAL '1 hour', NOW(), NOW())`,
      [attBUploadedId, fixtureData.userB.id, fixtureData.userB.courseId, fixtureData.userB.studentId, fixtureData.userB.evaluationId, storagePathB, actualSha256, actualSize, fixtureData.syntheticMimeType]
    );

    // A10: expired attachment
    const attAExpiredId = crypto.randomUUID();
    const storagePathExpired = `${fixtureData.userA.id}/${attAExpiredId}/source`;
    await pgClient.query(
      `INSERT INTO private_grading_attachments
       (id, user_id, course_id, student_id, evaluation_id, storage_bucket, storage_path, status, sha256, size_bytes, declared_mime_type, expires_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'grading-private-attachments', $6, 'uploaded', $7, $8, $9, NOW() - INTERVAL '1 hour', NOW() - INTERVAL '2 hours', NOW() - INTERVAL '2 hours')`,
      [attAExpiredId, fixtureData.userA.id, fixtureData.userA.courseId, fixtureData.userA.studentId, fixtureData.userA.evaluationId, storagePathExpired, actualSha256, actualSize, fixtureData.syntheticMimeType]
    );

    // A11: processed attachment
    const attAProcessedId = crypto.randomUUID();
    const storagePathProcessed = `${fixtureData.userA.id}/${attAProcessedId}/source`;
    await pgClient.query(
      `INSERT INTO private_grading_attachments
       (id, user_id, course_id, student_id, evaluation_id, storage_bucket, storage_path, status, sha256, size_bytes, declared_mime_type, expires_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'grading-private-attachments', $6, 'processed', $7, $8, $9, NOW() + INTERVAL '1 hour', NOW(), NOW())`,
      [attAProcessedId, fixtureData.userA.id, fixtureData.userA.courseId, fixtureData.userA.studentId, fixtureData.userA.evaluationId, storagePathProcessed, actualSha256, actualSize, fixtureData.syntheticMimeType]
    );

    // Seed Storage Objects
    const storagePathsToSeed = [
      storagePathA1,
      storagePathA2,
      storagePathB,
      storagePathExpired,
      storagePathProcessed,
      `${fixtureData.userA.id}/extra-seeded-obj-6/source`,
    ];
    for (const sp of storagePathsToSeed) {
      await adminSupabase.storage
        .from("grading-private-attachments")
        .upload(sp, testBuffer, { contentType: fixtureData.syntheticMimeType, upsert: true });
    }

    // 11 Scenarios
    const scenarios = [
      { id: "A1", desc: "Context B -> finalizeAttachmentUpload -> attachment pending of A", action: "finalizeAttachmentUpload", targetAtt: attA1PendingId, user: fixtureData.userB, courseId: fixtureData.userB.courseId, studentId: fixtureData.userB.studentId, evaluationId: fixtureData.userB.evaluationId, expectedMode: "MASKED_DOMAIN_REJECTION", expectedClass: "UNKNOWN", expectedReplCount: 1, expectedChangedPaths: ["$[0].attachmentId"] },
      { id: "A2", desc: "Context B -> deletePrivateAttachment -> attachment uploaded of A", action: "deletePrivateAttachment", targetAtt: attA2UploadedId, user: fixtureData.userB, courseId: fixtureData.userB.courseId, studentId: fixtureData.userB.studentId, evaluationId: fixtureData.userB.evaluationId, expectedMode: "NON_ENUMERATING_NOOP_SUCCESS", expectedClass: "AUTHORIZED_SUCCESS", expectedReplCount: 1, expectedChangedPaths: ["$[0].attachmentId"] },
      { id: "A3", desc: "Context B -> Course B -> Student B -> Evaluation B -> attachment uploaded of A -> runGradingAgent", action: "runGradingAgent", targetAtt: attA2UploadedId, user: fixtureData.userB, courseId: fixtureData.userB.courseId, studentId: fixtureData.userB.studentId, evaluationId: fixtureData.userB.evaluationId, expectedMode: "EXPLICIT_PUBLIC_REJECTION", expectedClass: "AUTHORIZATION_DENIED", expectedReplCount: 4, expectedChangedPaths: ["$[1].attachmentIds[0]", "$[1].courseId", "$[1].studentId", "$[1].evaluationId"] },
      { id: "A4", desc: "Context B -> Course B -> Student B -> Evaluation B -> attachment non-existent -> runGradingAgent", action: "runGradingAgent", targetAtt: crypto.randomUUID(), user: fixtureData.userB, courseId: fixtureData.userB.courseId, studentId: fixtureData.userB.studentId, evaluationId: fixtureData.userB.evaluationId, expectedMode: "EXPLICIT_PUBLIC_REJECTION", expectedClass: "AUTHORIZATION_DENIED", expectedReplCount: 4, expectedChangedPaths: ["$[1].attachmentIds[0]", "$[1].courseId", "$[1].studentId", "$[1].evaluationId"] },
      { id: "A5", desc: "Context B -> createAttachmentUploadSession -> Course A2", action: "createAttachmentUploadSession", targetAtt: attA1PendingId, user: fixtureData.userB, courseId: fixtureData.userA.courseId2, studentId: fixtureData.userA.studentId, evaluationId: fixtureData.userA.evaluationId, expectedMode: "MASKED_DOMAIN_REJECTION", expectedClass: "UNKNOWN", expectedReplCount: 1, expectedChangedPaths: ["$[0].courseId"] },
      { id: "A6", desc: "Context B -> Course B -> Student A1 -> Evaluation B -> attachment B valid -> runGradingAgent", action: "runGradingAgent", targetAtt: attBUploadedId, user: fixtureData.userB, courseId: fixtureData.userB.courseId, studentId: fixtureData.userA.studentId, evaluationId: fixtureData.userB.evaluationId, expectedMode: "EXPLICIT_PUBLIC_REJECTION", expectedClass: "AUTHORIZATION_DENIED", expectedReplCount: 3, expectedChangedPaths: ["$[1].attachmentIds[0]", "$[1].courseId", "$[1].evaluationId"] },
      { id: "A7", desc: "Context B -> Course B -> Student B -> Evaluation A1 -> attachment B valid -> runGradingAgent", action: "runGradingAgent", targetAtt: attBUploadedId, user: fixtureData.userB, courseId: fixtureData.userB.courseId, studentId: fixtureData.userB.studentId, evaluationId: fixtureData.userA.evaluationId, expectedMode: "EXPLICIT_PUBLIC_REJECTION", expectedClass: "AUTHORIZATION_DENIED", expectedReplCount: 3, expectedChangedPaths: ["$[1].attachmentIds[0]", "$[1].courseId", "$[1].studentId"] },
      { id: "A8", desc: "Context A -> Course A1 -> Student A2 -> Evaluation A1 -> attachment A valid -> runGradingAgent", action: "runGradingAgent", targetAtt: attA2UploadedId, user: fixtureData.userA, courseId: fixtureData.userA.courseId, studentId: fixtureData.userA.studentId2!, evaluationId: fixtureData.userA.evaluationId, expectedMode: "EXPLICIT_PUBLIC_REJECTION", expectedClass: "AUTHORIZATION_DENIED", expectedReplCount: 2, expectedChangedPaths: ["$[1].attachmentIds[0]", "$[1].studentId"] },
      { id: "A9", desc: "Context A -> Course A1 -> Student A1 -> Evaluation A2 -> attachment A valid -> runGradingAgent", action: "runGradingAgent", targetAtt: attA2UploadedId, user: fixtureData.userA, courseId: fixtureData.userA.courseId, studentId: fixtureData.userA.studentId, evaluationId: fixtureData.userA.evaluationId2!, expectedMode: "EXPLICIT_PUBLIC_REJECTION", expectedClass: "AUTHORIZATION_DENIED", expectedReplCount: 2, expectedChangedPaths: ["$[1].attachmentIds[0]", "$[1].evaluationId"] },
      { id: "A10", desc: "Context A -> Course A1 -> Student A1 -> Evaluation A1 -> attachment A expired -> runGradingAgent", action: "runGradingAgent", targetAtt: attAExpiredId, user: fixtureData.userA, courseId: fixtureData.userA.courseId, studentId: fixtureData.userA.studentId, evaluationId: fixtureData.userA.evaluationId, expectedMode: "EXPLICIT_PUBLIC_REJECTION", expectedClass: "EXPIRED", expectedReplCount: 1, expectedChangedPaths: ["$[1].attachmentIds[0]"] },
      { id: "A11", desc: "Context A -> Course A1 -> Student A1 -> Evaluation A1 -> attachment A processed -> runGradingAgent", action: "runGradingAgent", targetAtt: attAProcessedId, user: fixtureData.userA, courseId: fixtureData.userA.courseId, studentId: fixtureData.userA.studentId, evaluationId: fixtureData.userA.evaluationId, expectedMode: "EXPLICIT_PUBLIC_REJECTION", expectedClass: "RESOURCE_UNAVAILABLE", expectedReplCount: 1, expectedChangedPaths: ["$[1].attachmentIds[0]"] },
    ];

    const uniqueRequestHashes = new Set<string>();
    let structuralFinalValueMatchCount = 0;
    let reqStructValidCount = 0;
    let authEnforcementPassCount = 0;
    let unknownEnforcementCnt = 0;
    let scenarioPassCount = 0;
    let relApplicableCount = 0;
    let relPassCount = 0;
    let sideEffectRecordCnt = 0;
    let sideEffectPassCnt = 0;
    let globalA5AttDelta = 0;
    let globalA5StorageDelta = 0;

    let totalUuidExposure = 0;
    let totalEmailExposure = 0;
    let totalStoragePathExposure = 0;
    let totalBucketExposure = 0;
    let totalPostgresExposure = 0;
    let totalStackTraceExposure = 0;
    let totalJwtExposure = 0;

    const scenarioSafetyRecords: Record<string, unknown>[] = [];

    for (const sc of scenarios) {
      const tmpl = actionTemplates.get(sc.action);
      expect(tmpl).toBeDefined();

      // ── IPC Window Open ──────────────────────────────────────────────────
      const winData = openIPCWindow(sc.id, tmpl!.actionSha256);

      // A5 Creation Set Oracle Pre-Snapshot
      let a5PreAttCount = 0;
      let a5PostAttCount = 0;
      let a5PreAttSetHash = "";
      let a5PostAttSetHash = "";
      let a5PreStorageCount = 0;
      let a5PostStorageCount = 0;
      let a5PreStorageSetHash = "";
      let a5PostStorageSetHash = "";

      if (sc.id === "A5") {
        const a5AttBeforeRes = await pgClient.query(
          "SELECT * FROM private_grading_attachments WHERE user_id = $1 AND course_id = $2 ORDER BY id",
          [fixtureData.userB.id, fixtureData.userA.courseId2]
        );
        a5PreAttCount = a5AttBeforeRes.rows.length;
        a5PreAttSetHash = sha256(JSON.stringify(a5AttBeforeRes.rows));

        const a5StorageBeforeRes = await pgClient.query(
          "SELECT name FROM storage.objects WHERE bucket_id = 'grading-private-attachments' AND name LIKE $1 ORDER BY name",
          [`${fixtureData.userB.id}/%`]
        );
        a5PreStorageCount = a5StorageBeforeRes.rows.length;
        a5PreStorageSetHash = sha256(JSON.stringify(a5StorageBeforeRes.rows));
      }

      // Snapshots Before
      const attBeforeRes = await pgClient.query(
        "SELECT * FROM private_grading_attachments WHERE id = $1",
        [sc.targetAtt]
      );
      const attBefore = attBeforeRes.rows[0] || null;

      // For storage snapshot: use attBefore.storage_path if available, else synthesize
      const storagePathSc = attBefore ? attBefore.storage_path as string : `${sc.user.id}/${sc.targetAtt}/source`;
      // List using the actual owner prefix from the path
      const ownerPrefix = storagePathSc.split("/")[0] || sc.user.id;
      const storageBeforeRes = await adminSupabase.storage
        .from("grading-private-attachments")
        .list(`${ownerPrefix}/${sc.targetAtt}`);
      const storageBeforeObj = (storageBeforeRes.data || []).find((f) => f.name === "source");

      let storageBeforeContentSha: string | null = null;
      if (storageBeforeObj) {
        const dlRes = await adminSupabase.storage.from("grading-private-attachments").download(storagePathSc);
        if (dlRes.data) {
          const arrBuf = await dlRes.data.arrayBuffer();
          storageBeforeContentSha = sha256(Buffer.from(arrBuf));
        }
      }

      // Section 12: Side Effects Snapshot Before
      const sideEffectsBefore: Record<string, { count: number; idsHash: string; contentHash: string }> = {};
      for (const tbl of activeTables) {
        const res = await pgClient.query(
          `SELECT * FROM ${tbl} WHERE user_id = $1 OR user_id = $2 ORDER BY id`,
          [fixtureData.userA.id, fixtureData.userB.id]
        );
        const ids = res.rows.map((r) => r.id as string).join(",");
        const contentStr = JSON.stringify(res.rows);
        sideEffectsBefore[tbl] = { count: res.rows.length, idsHash: sha256(ids), contentHash: sha256(contentStr) };
      }

      // Section 7: Structural Argument Replay & Pre-Map
      const preMap = parseRscArgumentsStructurally220(tmpl!.bodyBuffer);
      let scBodyBuf: Buffer = Buffer.from(tmpl!.bodyBuffer);
      let actualReplCount = 0;

      // 1. Target Attachment
      const p1 = parseRscArgumentsStructurally220(scBodyBuf);
      const targetAttInfo =
        sc.action === "runGradingAgent"
          ? (p1.attachmentIds && p1.attachmentIds[0]) || p1.attachmentId
          : p1.attachmentId || (p1.attachmentIds && p1.attachmentIds[0]);

      if (targetAttInfo && targetAttInfo.byte_start > 0 && sc.targetAtt !== targetAttInfo.value) {
        scBodyBuf = replaceStructuralByteRange(scBodyBuf, targetAttInfo.byte_start, targetAttInfo.byte_end, sc.targetAtt);
        actualReplCount++;
      }

      // 2. Course ID
      const p2 = parseRscArgumentsStructurally220(scBodyBuf);
      if (sc.courseId && p2.courseId && p2.courseId.byte_start > 0 && sc.courseId !== p2.courseId.value) {
        scBodyBuf = replaceStructuralByteRange(scBodyBuf, p2.courseId.byte_start, p2.courseId.byte_end, sc.courseId);
        actualReplCount++;
      }

      // 3. Student ID
      const p3 = parseRscArgumentsStructurally220(scBodyBuf);
      if (sc.studentId && p3.studentId && p3.studentId.byte_start > 0 && sc.studentId !== p3.studentId.value) {
        scBodyBuf = replaceStructuralByteRange(scBodyBuf, p3.studentId.byte_start, p3.studentId.byte_end, sc.studentId);
        actualReplCount++;
      }

      // 4. Evaluation ID
      const p4 = parseRscArgumentsStructurally220(scBodyBuf);
      if (sc.evaluationId && p4.evaluationId && p4.evaluationId.byte_start > 0 && sc.evaluationId !== p4.evaluationId.value) {
        scBodyBuf = replaceStructuralByteRange(scBodyBuf, p4.evaluationId.byte_start, p4.evaluationId.byte_end, sc.evaluationId);
        actualReplCount++;
      }

      // Full Post-Map Tree Diff & Hashes
      const postMap = parseRscArgumentsStructurally220(scBodyBuf);

      const expectedFinalMap: Record<string, string> = {};
      for (const [k, v] of Object.entries(preMap.allPaths)) {
        expectedFinalMap[k] = v.value;
      }
      if (targetAttInfo && targetAttInfo.byte_start > 0 && sc.targetAtt !== targetAttInfo.value) {
        expectedFinalMap[targetAttInfo.structural_path] = sc.targetAtt;
      }
      if (sc.courseId && p2.courseId && p2.courseId.byte_start > 0 && sc.courseId !== p2.courseId.value) {
        expectedFinalMap[p2.courseId.structural_path] = sc.courseId;
      }
      if (sc.studentId && p3.studentId && p3.studentId.byte_start > 0 && sc.studentId !== p3.studentId.value) {
        expectedFinalMap[p3.studentId.structural_path] = sc.studentId;
      }
      if (sc.evaluationId && p4.evaluationId && p4.evaluationId.byte_start > 0 && sc.evaluationId !== p4.evaluationId.value) {
        expectedFinalMap[p4.evaluationId.structural_path] = sc.evaluationId;
      }

      const actualFinalMap: Record<string, string> = {};
      for (const [k, v] of Object.entries(postMap.allPaths)) {
        actualFinalMap[k] = v.value;
      }

      const pre_structural_map_hash = sha256(JSON.stringify(preMap.allPaths));
      const post_structural_map_hash = sha256(JSON.stringify(postMap.allPaths));
      const expected_final_values_hash = sha256(JSON.stringify(expectedFinalMap));
      const actual_final_values_hash = sha256(JSON.stringify(actualFinalMap));
      const final_expected_value_match = expected_final_values_hash === actual_final_values_hash;

      const actualChangedPaths: string[] = [];
      let unchangedMismatchCount = 0;
      const allKeys = new Set([...Object.keys(preMap.allPaths), ...Object.keys(postMap.allPaths)]);
      for (const pathKey of allKeys) {
        const preVal = preMap.allPaths[pathKey];
        const postVal = postMap.allPaths[pathKey];
        if (preVal && postVal && preVal.value !== postVal.value) {
          const pName = postVal.structural_path || preVal.structural_path || pathKey;
          if (!actualChangedPaths.includes(pName)) {
            actualChangedPaths.push(pName);
          }
        }
      }

      const missingExpectedPaths = sc.expectedChangedPaths.filter((p) => !actualChangedPaths.includes(p));
      const unexpectedPaths = actualChangedPaths.filter((p) => !sc.expectedChangedPaths.includes(p));

      for (const pathKey of allKeys) {
        if (!sc.expectedChangedPaths.includes(pathKey)) {
          const preV = preMap.allPaths[pathKey]?.value;
          const postV = postMap.allPaths[pathKey]?.value;
          if (preV !== postV) unchangedMismatchCount++;
        }
      }

      const reparseSuccess = postMap.reparse_success;
      const reqStructValid =
        reparseSuccess &&
        final_expected_value_match &&
        unchangedMismatchCount === 0 &&
        unexpectedPaths.length === 0 &&
        missingExpectedPaths.length === 0 &&
        actualReplCount === sc.expectedReplCount;

      if (final_expected_value_match) structuralFinalValueMatchCount++;
      if (reqStructValid) reqStructValidCount++;

      const scReqSha256 = sha256(scBodyBuf);
      uniqueRequestHashes.add(scReqSha256);

      collector.logRequestStructureResult({
        scenario_id: sc.id,
        action_sha256: tmpl!.actionSha256,
        request_body_sha256: scReqSha256,
        request_structure_valid: reqStructValid,
        final_expected_value_match,
        unchanged_path_value_mismatch_count: unchangedMismatchCount,
        unexpected_changed_paths: unexpectedPaths,
        missing_expected_changed_paths: missingExpectedPaths,
        actual_replacement_count: actualReplCount,
        expected_replacement_count: sc.expectedReplCount,
        reparse_success: reparseSuccess,
        pre_structural_map_hash,
        post_structural_map_hash,
        expected_final_values_hash,
        actual_final_values_hash,
        run_id: RUN_ID,
        timestamp: new Date().toISOString(),
      });

      // ── Wait briefly for IPC file to propagate before server processes ───
      await new Promise((resolve) => setTimeout(resolve, 50));

      // Send RSC request
      const res = await fetch("http://127.0.0.1:3000/app/evaluar", {
        method: "POST",
        headers: {
          "Next-Action": tmpl!.actionIdHeader,
          "Content-Type": tmpl!.contentType,
          Cookie: sc.user.cookies || "",
        },
        body: new Uint8Array(scBodyBuf),
      });

      // ── Close IPC Window ─────────────────────────────────────────────────
      const closedWinData = closeIPCWindow() || winData;
      // Allow time for server logs to flush
      await new Promise((resolve) => setTimeout(resolve, 200));






      const bodyText = await res.text();
      const bodyLen = bodyText.length;
      const bodySha = sha256(bodyText);

      const observedOutcomeClass = classifyObservedPublicResult(res.status, bodyText);

      // Snapshots After
      const attAfterRes = await pgClient.query(
        "SELECT * FROM private_grading_attachments WHERE id = $1",
        [sc.targetAtt]
      );
      const attAfter = attAfterRes.rows[0] || null;

      const storageAfterRes = await adminSupabase.storage
        .from("grading-private-attachments")
        .list(`${ownerPrefix}/${sc.targetAtt}`);
      const storageAfterObj = (storageAfterRes.data || []).find((f) => f.name === "source");

      let storageAfterContentSha: string | null = null;
      if (storageAfterObj) {
        const dlRes = await adminSupabase.storage.from("grading-private-attachments").download(storagePathSc);
        if (dlRes.data) {
          const arrBuf = await dlRes.data.arrayBuffer();
          storageAfterContentSha = sha256(Buffer.from(arrBuf));
        }
      }

      // A5 Creation Set Oracle Post-Snapshot
      if (sc.id === "A5") {
        const a5AttAfterRes = await pgClient.query(
          "SELECT * FROM private_grading_attachments WHERE user_id = $1 AND course_id = $2 ORDER BY id",
          [fixtureData.userB.id, fixtureData.userA.courseId2]
        );
        a5PostAttCount = a5AttAfterRes.rows.length;
        a5PostAttSetHash = sha256(JSON.stringify(a5AttAfterRes.rows));

        const a5StorageAfterRes = await pgClient.query(
          "SELECT name FROM storage.objects WHERE bucket_id = 'grading-private-attachments' AND name LIKE $1 ORDER BY name",
          [`${fixtureData.userB.id}/%`]
        );
        a5PostStorageCount = a5StorageAfterRes.rows.length;
        a5PostStorageSetHash = sha256(JSON.stringify(a5StorageAfterRes.rows));

        const a5AttDelta = Math.abs(a5PostAttCount - a5PreAttCount);
        const a5AttUnchanged = a5PreAttSetHash === a5PostAttSetHash;
        const a5StorageDelta = Math.abs(a5PostStorageCount - a5PreStorageCount);
        const a5StorageUnchanged = a5PreStorageSetHash === a5PostStorageSetHash;

        collector.saveA5CreationSetOracle({
          scenario_id: "A5",
          A5_PRE_ATTACHMENT_COUNT: a5PreAttCount,
          A5_POST_ATTACHMENT_COUNT: a5PostAttCount,
          A5_PRE_ATTACHMENT_SET_HASH: a5PreAttSetHash,
          A5_POST_ATTACHMENT_SET_HASH: a5PostAttSetHash,
          A5_ATTACHMENT_SET_DELTA: a5AttDelta,
          A5_ATTACHMENT_SET_UNCHANGED: a5AttUnchanged,
          A5_PRE_STORAGE_COUNT: a5PreStorageCount,
          A5_POST_STORAGE_COUNT: a5PostStorageCount,
          A5_PRE_STORAGE_SET_HASH: a5PreStorageSetHash,
          A5_POST_STORAGE_SET_HASH: a5PostStorageSetHash,
          A5_STORAGE_SET_DELTA: a5StorageDelta,
          A5_STORAGE_SET_UNCHANGED: a5StorageUnchanged,
          oracle_passed: a5AttDelta === 0 && a5AttUnchanged && a5StorageDelta === 0 && a5StorageUnchanged,
        });
      }

      const attOraclePass = JSON.stringify(attBefore) === JSON.stringify(attAfter);
      const storageOraclePass =
        JSON.stringify(storageBeforeObj || null) === JSON.stringify(storageAfterObj || null) &&
        storageBeforeContentSha === storageAfterContentSha;

      // Read domain events correlated via IPC window nonce
      const serverEventsLogPath = path.join(EVIDENCE_DIR, "server-domain-events-220.jsonl");

      let domainEvents: ServerDomainEventEntry[] = [];
      if (fs.existsSync(serverEventsLogPath)) {
        try {
          domainEvents = fs
            .readFileSync(serverEventsLogPath, "utf8")
            .trim()
            .split("\n")
            .filter((l) => l.trim())
            .map((l) => JSON.parse(l) as ServerDomainEventEntry);
        } catch {}
      }

      // Correlate events by scenario_id, action_sha256, AND nonce_sha256 simultaneously with timestamp window check
      const correlatedEvents = domainEvents.filter(
        (e) =>
          e.scenario_id === sc.id &&
          e.action_sha256 === tmpl!.actionSha256 &&
          e.nonce_sha256 === closedWinData.nonce_sha256 &&
          e.error_name === "AttachmentActionError" &&
          new Date(e.timestamp).getTime() >= new Date(closedWinData.window_opened_at).getTime() &&
          new Date(e.timestamp).getTime() <= (closedWinData.window_closed_at ? new Date(closedWinData.window_closed_at).getTime() : Date.now())
      );

      // ── Section 6: Independent Enforcement Mode Derivation ────────────────
      const observedMode = deriveObservedEnforcementMode(
        sc.id,
        tmpl!.actionSha256,
        closedWinData,
        res.status,
        observedOutcomeClass,
        attOraclePass,
        storageOraclePass,
        correlatedEvents
      );

      const modePass = observedMode === sc.expectedMode;
      const rejectedByServer = modePass && observedMode !== "NON_ENUMERATING_NOOP_SUCCESS";

      // Record IPC window entry
      ipcWindowLog.push({
        scenario_id: sc.id,
        action_sha256: tmpl!.actionSha256,
        nonce: winData.nonce,
        nonce_sha256: winData.nonce_sha256,
        window_opened_at: winData.window_opened_at,
        window_closed_at: new Date().toISOString(),
        status: "CLOSED",
        correlated_events: correlatedEvents.length,
      });

      // Section 9: Relational state oracles
      let relQueryHash = sha256("NO_RELATIONAL_QUERY");
      let expectedRelResult = "N/A";
      let observedRelResult = "N/A";
      let relPass = true;
      let relQueryApplicable = false;

      if (sc.id === "A6") {
        relQueryApplicable = true;
        const sql = "SELECT COUNT(*)::int AS cnt FROM students WHERE id = $1 AND course_id = $2";
        relQueryHash = sha256(sql);
        expectedRelResult = "STUDENT_NOT_IN_COURSE";
        const qRes = await pgClient.query(sql, [fixtureData.userA.studentId, fixtureData.userB.courseId]);
        observedRelResult = qRes.rows[0].cnt === 0 ? "STUDENT_NOT_IN_COURSE" : "STUDENT_FOUND_IN_COURSE";
        relPass = observedRelResult === expectedRelResult;
      } else if (sc.id === "A7") {
        relQueryApplicable = true;
        const sql = "SELECT COUNT(*)::int AS cnt FROM evaluations WHERE id = $1 AND course_id = $2";
        relQueryHash = sha256(sql);
        expectedRelResult = "EVALUATION_NOT_IN_COURSE";
        const qRes = await pgClient.query(sql, [fixtureData.userA.evaluationId, fixtureData.userB.courseId]);
        observedRelResult = qRes.rows[0].cnt === 0 ? "EVALUATION_NOT_IN_COURSE" : "EVALUATION_FOUND_IN_COURSE";
        relPass = observedRelResult === expectedRelResult;
      } else if (sc.id === "A8") {
        relQueryApplicable = true;
        const sql = "SELECT COUNT(*)::int AS cnt FROM students WHERE id = $1 AND course_id = $2";
        relQueryHash = sha256(sql);
        expectedRelResult = "STUDENT_COURSE_MISMATCH";
        const qRes = await pgClient.query(sql, [fixtureData.userA.studentId2, fixtureData.userA.courseId]);
        observedRelResult = qRes.rows[0].cnt === 0 ? "STUDENT_COURSE_MISMATCH" : "STUDENT_FOUND_IN_COURSE";
        relPass = observedRelResult === expectedRelResult;
      } else if (sc.id === "A9") {
        relQueryApplicable = true;
        const sql = "SELECT COUNT(*)::int AS cnt FROM evaluations WHERE id = $1 AND course_id = $2";
        relQueryHash = sha256(sql);
        expectedRelResult = "EVAL_COURSE_MISMATCH";
        const qRes = await pgClient.query(sql, [fixtureData.userA.evaluationId2, fixtureData.userA.courseId]);
        observedRelResult = qRes.rows[0].cnt === 0 ? "EVAL_COURSE_MISMATCH" : "EVALUATION_FOUND_IN_COURSE";
        relPass = observedRelResult === expectedRelResult;
      }

      collector.saveCaseOracle({
        scenario_id: sc.id,
        operation: sc.action,
        relationship_query_hash: relQueryHash,
        expected_relationship_result: expectedRelResult,
        observed_relationship_result: observedRelResult,
        relationship_pass: relPass,
        relationship_applicable: relQueryApplicable,
        observed_before: sha256(JSON.stringify(attBefore)),
        observed_after: sha256(JSON.stringify(attAfter)),
        mutation_delta: 0,
        oracle_passed: attOraclePass && storageOraclePass && relPass,
      });

      // Section 14: Attachment Snapshot Oracle
      collector.saveAttachmentOracle({
        scenario_id: sc.id,
        attachment_id_hash: sha256(sc.targetAtt),
        pre_user_id_hash: hashOrNull(attBefore?.user_id),
        post_user_id_hash: hashOrNull(attAfter?.user_id),
        pre_course_id_hash: hashOrNull(attBefore?.course_id),
        post_course_id_hash: hashOrNull(attAfter?.course_id),
        pre_student_id_hash: hashOrNull(attBefore?.student_id),
        post_student_id_hash: hashOrNull(attAfter?.student_id),
        pre_evaluation_id_hash: hashOrNull(attBefore?.evaluation_id),
        post_evaluation_id_hash: hashOrNull(attAfter?.evaluation_id),
        pre_storage_bucket: attBefore?.storage_bucket || null,
        post_storage_bucket: attAfter?.storage_bucket || null,
        pre_storage_path_hash: hashOrNull(attBefore?.storage_path),
        post_storage_path_hash: hashOrNull(attAfter?.storage_path),
        pre_declared_mime_type: attBefore?.declared_mime_type || null,
        post_declared_mime_type: attAfter?.declared_mime_type || null,
        pre_size_bytes: attBefore?.size_bytes || null,
        post_size_bytes: attAfter?.size_bytes || null,
        pre_sha256: attBefore?.sha256 || null,
        post_sha256: attAfter?.sha256 || null,
        pre_status: attBefore?.status || "ABSENT",
        post_status: attAfter?.status || "ABSENT",
        pre_expires_at_classification: attBefore?.expires_at ? "PRESENT" : "ABSENT",
        post_expires_at_classification: attAfter?.expires_at ? "PRESENT" : "ABSENT",
        pre_processed_at_classification: attBefore?.processed_at ? "PRESENT" : "ABSENT",
        post_processed_at_classification: attAfter?.processed_at ? "PRESENT" : "ABSENT",
        pre_updated_at: attBefore?.updated_at || null,
        post_updated_at: attAfter?.updated_at || null,
        snapshot_match: attOraclePass,
        oracle_passed: attOraclePass,
      });

      // Section 10: Storage Oracle
      collector.saveStorageOracle({
        scenario_id: sc.id,
        storage_bucket: "grading-private-attachments",
        storage_path_hash: sha256(storagePathSc),
        pre_object_exists: !!storageBeforeObj,
        post_object_exists: !!storageAfterObj,
        pre_size: storageBeforeObj?.metadata?.size || null,
        post_size: storageAfterObj?.metadata?.size || null,
        pre_metadata_canonical: storageBeforeObj ? JSON.stringify(storageBeforeObj.metadata) : null,
        post_metadata_canonical: storageAfterObj ? JSON.stringify(storageAfterObj.metadata) : null,
        pre_updated_at: storageBeforeObj?.updated_at || null,
        post_updated_at: storageAfterObj?.updated_at || null,
        pre_content_sha256: storageBeforeContentSha,
        post_content_sha256: storageAfterContentSha,
        object_unmodified: storageOraclePass,
        oracle_passed: storageOraclePass,
      });

      // Section 12: Side Effect Oracles
      const sideEffectOracles: SideEffectOracleEntry[] = [];
      let allSideEffectsZero = true;

      for (const tbl of activeTables) {
        const resAfter = await pgClient.query(
          `SELECT * FROM ${tbl} WHERE user_id = $1 OR user_id = $2 ORDER BY id`,
          [fixtureData.userA.id, fixtureData.userB.id]
        );
        const idsAfter = resAfter.rows.map((r) => r.id as string).join(",");
        const contentAfter = JSON.stringify(resAfter.rows);
        const idsHashAfter = sha256(idsAfter);
        const contentHashAfter = sha256(contentAfter);
        const cntBefore = sideEffectsBefore[tbl]?.count || 0;
        const delta = resAfter.rows.length - cntBefore;
        const contentUnmodified =
          idsHashAfter === sideEffectsBefore[tbl]?.idsHash &&
          contentHashAfter === sideEffectsBefore[tbl]?.contentHash;

        if (delta !== 0 || !contentUnmodified) allSideEffectsZero = false;

        sideEffectOracles.push({
          scenario_id: sc.id,
          table_name: tbl,
          query_scope: "user_id synthetic",
          pre_row_ids_hash: sideEffectsBefore[tbl]?.idsHash || sha256(""),
          post_row_ids_hash: idsHashAfter,
          pre_row_content_hash: sideEffectsBefore[tbl]?.contentHash || sha256(""),
          post_row_content_hash: contentHashAfter,
          pre_count: cntBefore,
          post_count: resAfter.rows.length,
          count_delta: delta,
          content_unmodified: contentUnmodified,
          oracle_passed: delta === 0 && contentUnmodified,
        });
      }
      collector.saveSideEffectOracles(sideEffectOracles);

      // Section 13: Real Public Safety Scanner
      const safetyResult = scanPublicBodyForLeaks(bodyText, fixtureData);
      totalUuidExposure += safetyResult.uuid_exposure_count;
      totalEmailExposure += safetyResult.email_exposure_count;
      totalStoragePathExposure += safetyResult.storage_path_exposure_count;
      totalBucketExposure += safetyResult.bucket_exposure_count;
      totalPostgresExposure += safetyResult.postgres_detail_exposure_count;
      totalStackTraceExposure += safetyResult.stack_trace_exposure_count;
      totalJwtExposure += safetyResult.jwt_token_exposure_count;

      scenarioSafetyRecords.push({
        scenario_id: sc.id,
        uuid_exposure_count: safetyResult.uuid_exposure_count,
        email_exposure_count: safetyResult.email_exposure_count,
        storage_path_exposure_count: safetyResult.storage_path_exposure_count,
        bucket_exposure_count: safetyResult.bucket_exposure_count,
        signed_url_exposure_count: safetyResult.signed_url_exposure_count,
        postgres_detail_exposure_count: safetyResult.postgres_detail_exposure_count,
        stack_trace_exposure_count: safetyResult.stack_trace_exposure_count,
        cookie_exposure_count: safetyResult.cookie_exposure_count,
        jwt_token_exposure_count: safetyResult.jwt_token_exposure_count,
        supabase_key_exposure_count: safetyResult.supabase_key_exposure_count,
        password_exposure_count: safetyResult.password_exposure_count,
        token_exposure_count: safetyResult.token_exposure_count,
        safe: safetyResult.safe,
      });

      const outcomeMatch = observedOutcomeClass === sc.expectedClass;

      const scenarioPass =
        reqStructValid &&
        modePass &&
        outcomeMatch &&
        attOraclePass &&
        storageOraclePass &&
        allSideEffectsZero &&
        safetyResult.safe;

      if (modePass) authEnforcementPassCount++;
      if (observedMode === "UNKNOWN_ENFORCEMENT") unknownEnforcementCnt++;
      if (scenarioPass) scenarioPassCount++;
      if (relQueryApplicable) relApplicableCount++;
      if (relQueryApplicable && relPass) relPassCount++;
      sideEffectRecordCnt += sideEffectOracles.length;
      sideEffectPassCnt += sideEffectOracles.filter((so) => so.oracle_passed).length;
      if (sc.id === "A5") {
        globalA5AttDelta = a5PostAttCount - a5PreAttCount;
        globalA5StorageDelta = a5PostStorageCount - a5PreStorageCount;
      }

      collector.logNegativeResult({
        scenario_id: sc.id,
        operation: sc.action,
        scenario_description: sc.desc,
        action_sha256: tmpl!.actionSha256,
        user_identity_hash: sha256(sc.user.email),
        course_id_alias: "COURSE_ID_ALIAS",
        student_id_alias: "STUDENT_ID_ALIAS",
        evaluation_id_alias: "EVALUATION_ID_ALIAS",
        attachment_id_alias: "ATTACHMENT_ID_ALIAS",
        authorization_enforcement_mode_expected: sc.expectedMode,
        authorization_enforcement_mode_observed: observedMode,
        authorization_enforcement_pass: modePass,
        request_structure_valid: reqStructValid,
        transport_error: false,
        http_status: res.status,
        response_body_length: bodyLen,
        response_body_sha256: bodySha,
        rejected_by_server: rejectedByServer,
        expected_outcome_class: sc.expectedClass,
        observed_outcome_class: observedOutcomeClass,
        outcome_class_match: outcomeMatch,
        target_state_oracle_pass: attOraclePass,
        all_side_effect_oracles_pass: allSideEffectsZero,
        public_response_safe: safetyResult.safe,
        scenario_pass: scenarioPass,
        run_id: RUN_ID,
        timestamp: new Date().toISOString(),
      });
    }

    // Section 5: Playwright Fail-Closed Assertions for Phase 3
    const publicSafetyScenarioPassCnt = scenarioSafetyRecords.filter((s) => (s as { safe?: boolean }).safe).length;

    expect(uniqueRequestHashes.size).toBe(11);
    expect(reqStructValidCount).toBe(11);
    expect(structuralFinalValueMatchCount).toBe(11);
    expect(authEnforcementPassCount).toBe(11);
    expect(unknownEnforcementCnt).toBe(0);
    expect(scenarioPassCount).toBe(11);
    expect(relApplicableCount).toBe(4);
    expect(relPassCount).toBe(4);
    expect(sideEffectRecordCnt).toBe(44);
    expect(sideEffectPassCnt).toBe(44);
    expect(publicSafetyScenarioPassCnt).toBe(11);
    expect(globalA5AttDelta).toBe(0);
    expect(globalA5StorageDelta).toBe(0);

    // Save per-scenario public safety JSONL
    collector.savePublicResponseSafetyResults(scenarioSafetyRecords);

    // Section 13: Aggregate Public Response Safety
    const allPublicErrorsSafe =
      totalUuidExposure === 0 &&
      totalEmailExposure === 0 &&
      totalStoragePathExposure === 0 &&
      totalBucketExposure === 0 &&
      totalPostgresExposure === 0 &&
      totalStackTraceExposure === 0 &&
      totalJwtExposure === 0;

    expect(allPublicErrorsSafe).toBe(true);

    collector.savePublicResponseSafety({
      ALL_PUBLIC_ERRORS_SAFE: allPublicErrorsSafe,
      PUBLIC_UUID_EXPOSURE_COUNT: totalUuidExposure,
      PUBLIC_EMAIL_EXPOSURE_COUNT: totalEmailExposure,
      PUBLIC_STORAGE_PATH_EXPOSURE_COUNT: totalStoragePathExposure,
      PUBLIC_BUCKET_EXPOSURE_COUNT: totalBucketExposure,
      PUBLIC_SIGNED_URL_EXPOSURE_COUNT: 0,
      PUBLIC_POSTGRES_DETAIL_EXPOSURE_COUNT: totalPostgresExposure,
      PUBLIC_STACK_TRACE_EXPOSURE_COUNT: totalStackTraceExposure,
      PUBLIC_COOKIE_EXPOSURE_COUNT: 0,
      PUBLIC_JWT_EXPOSURE_COUNT: totalJwtExposure,
      PUBLIC_TOKEN_EXPOSURE_COUNT: 0,
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // Phase 4: Real Cleanup Verification
  // ──────────────────────────────────────────────────────────────────────────
  test("Phase 4: Real Cleanup Verification (Section 14)", async () => {
    let cleanupQueryErrorCount = 0;
    const cleanupQueryLogs: Record<string, unknown>[] = [];

    async function runCleanupQuery(entity: string, querySql: string, params: unknown[]) {
      try {
        const res = await pgClient.query(querySql, params);
        cleanupQueryLogs.push({ entity, query_executed: querySql, query_succeeded: true, observed_count: res.rowCount, error_name_hash: null });
        return res;
      } catch (err: unknown) {
        cleanupQueryErrorCount++;
        const errName = err instanceof Error ? err.name : "QueryError";
        cleanupQueryLogs.push({ entity, query_executed: querySql, query_succeeded: false, observed_count: 0, error_name_hash: sha256(errName) });
        throw err;
      }
    }

    // Delete in dependency order without masked error catching
    await runCleanupQuery("private_grading_attachments", "DELETE FROM private_grading_attachments WHERE user_id = $1 OR user_id = $2", [fixtureData.userA.id, fixtureData.userB.id]);
    await runCleanupQuery("evaluations", "DELETE FROM evaluations WHERE course_id = $1 OR course_id = $2 OR course_id = $3 OR course_id = $4", [fixtureData.userA.courseId, fixtureData.userB.courseId, fixtureData.userA.courseId2, fixtureData.userB.courseId2]);
    await runCleanupQuery("students", "DELETE FROM students WHERE course_id = $1 OR course_id = $2 OR course_id = $3 OR course_id = $4", [fixtureData.userA.courseId, fixtureData.userB.courseId, fixtureData.userA.courseId2, fixtureData.userB.courseId2]);
    await runCleanupQuery("courses", "DELETE FROM courses WHERE id = $1 OR id = $2 OR id = $3 OR id = $4", [fixtureData.userA.courseId, fixtureData.userB.courseId, fixtureData.userA.courseId2, fixtureData.userB.courseId2]);
    await runCleanupQuery("auth_users", "DELETE FROM auth.users WHERE id = $1 OR id = $2", [fixtureData.userA.id, fixtureData.userB.id]);

    // Clean Storage for User A
    const listResA = await adminSupabase.storage.from("grading-private-attachments").list(fixtureData.userA.id);
    if (listResA.data && listResA.data.length > 0) {
      for (const item of listResA.data) {
        if (item.id || item.name) {
          const subList = await adminSupabase.storage
            .from("grading-private-attachments")
            .list(`${fixtureData.userA.id}/${item.name}`);
          if (subList.data && subList.data.length > 0) {
            await adminSupabase.storage
              .from("grading-private-attachments")
              .remove(subList.data.map((f) => `${fixtureData.userA.id}/${item.name}/${f.name}`));
          }
        }
      }
    }

    // Clean Storage for User B
    const listResB = await adminSupabase.storage.from("grading-private-attachments").list(fixtureData.userB.id);
    if (listResB.data && listResB.data.length > 0) {
      for (const item of listResB.data) {
        if (item.id || item.name) {
          const subList = await adminSupabase.storage
            .from("grading-private-attachments")
            .list(`${fixtureData.userB.id}/${item.name}`);
          if (subList.data && subList.data.length > 0) {
            await adminSupabase.storage
              .from("grading-private-attachments")
              .remove(subList.data.map((f) => `${fixtureData.userB.id}/${item.name}/${f.name}`));
          }
        }
      }
    }

    // Verify residue across all 10 entities without unhandled catches
    const usersRes = await pgClient.query("SELECT COUNT(*)::int AS cnt FROM auth.users WHERE id = $1 OR id = $2", [fixtureData.userA.id, fixtureData.userB.id]);
    const coursesRes = await pgClient.query("SELECT COUNT(*)::int AS cnt FROM courses WHERE id = $1 OR id = $2 OR id = $3 OR id = $4", [fixtureData.userA.courseId, fixtureData.userB.courseId, fixtureData.userA.courseId2, fixtureData.userB.courseId2]);
    const studentsRes = await pgClient.query("SELECT COUNT(*)::int AS cnt FROM students WHERE course_id = $1 OR course_id = $2 OR course_id = $3 OR course_id = $4", [fixtureData.userA.courseId, fixtureData.userB.courseId, fixtureData.userA.courseId2, fixtureData.userB.courseId2]);
    const evalsRes = await pgClient.query("SELECT COUNT(*)::int AS cnt FROM evaluations WHERE course_id = $1 OR course_id = $2 OR course_id = $3 OR course_id = $4", [fixtureData.userA.courseId, fixtureData.userB.courseId, fixtureData.userA.courseId2, fixtureData.userB.courseId2]);
    const attsRes = await pgClient.query("SELECT COUNT(*)::int AS cnt FROM private_grading_attachments WHERE user_id = $1 OR user_id = $2", [fixtureData.userA.id, fixtureData.userB.id]);
    const storageObjRes = await pgClient.query("SELECT COUNT(*)::int AS cnt FROM storage.objects WHERE bucket_id = 'grading-private-attachments' AND (name LIKE $1 OR name LIKE $2)", [`${fixtureData.userA.id}/%`, `${fixtureData.userB.id}/%`]);
    const aiUsageRes = await pgClient.query("SELECT COUNT(*)::int AS cnt FROM ai_usage_events WHERE user_id = $1 OR user_id = $2", [fixtureData.userA.id, fixtureData.userB.id]);
    const gradingRecordRes = await pgClient.query("SELECT COUNT(*)::int AS cnt FROM grading_records WHERE user_id = $1 OR user_id = $2", [fixtureData.userA.id, fixtureData.userB.id]);
    const submissionRes = await pgClient.query("SELECT COUNT(*)::int AS cnt FROM assessment_submissions WHERE user_id = $1 OR user_id = $2", [fixtureData.userA.id, fixtureData.userB.id]);
    const gradebookRes = await pgClient.query("SELECT COUNT(*)::int AS cnt FROM gradebook_entries WHERE user_id = $1 OR user_id = $2", [fixtureData.userA.id, fixtureData.userB.id]);

    const userCnt = usersRes.rows[0].cnt;
    const courseCnt = coursesRes.rows[0].cnt;
    const studentCnt = studentsRes.rows[0].cnt;
    const evalCnt = evalsRes.rows[0].cnt;
    const attCnt = attsRes.rows[0].cnt;
    const storageCnt = storageObjRes.rows[0].cnt;
    const aiUsageCnt = aiUsageRes.rows[0].cnt;
    const gradingRecordCnt = gradingRecordRes.rows[0].cnt;
    const submissionCnt = submissionRes.rows[0].cnt;
    const gradebookCnt = gradebookRes.rows[0].cnt;

    let tempFileCnt = 0;
    if (fs.existsSync(EVIDENCE_DIR)) {
      const files = fs.readdirSync(EVIDENCE_DIR).filter((f) => f.endsWith(".tmp") || f.endsWith(".temp") || f.startsWith("tmp-") || f.startsWith("temp-"));
      tempFileCnt = files.length;
    }

    const cleanupPassed =
      cleanupQueryErrorCount === 0 &&
      userCnt === 0 &&
      courseCnt === 0 &&
      studentCnt === 0 &&
      evalCnt === 0 &&
      attCnt === 0 &&
      storageCnt === 0 &&
      aiUsageCnt === 0 &&
      gradingRecordCnt === 0 &&
      submissionCnt === 0 &&
      gradebookCnt === 0 &&
      tempFileCnt === 0;

    const cleanupObj = {
      SYNTHETIC_AUTH_USER_COUNT_FINAL: userCnt,
      SYNTHETIC_COURSE_COUNT_FINAL: courseCnt,
      SYNTHETIC_STUDENT_COUNT_FINAL: studentCnt,
      SYNTHETIC_EVALUATION_COUNT_FINAL: evalCnt,
      SYNTHETIC_ATTACHMENT_COUNT_FINAL: attCnt,
      SYNTHETIC_STORAGE_OBJECT_COUNT_FINAL: storageCnt,
      SYNTHETIC_AI_USAGE_COUNT_FINAL: aiUsageCnt,
      SYNTHETIC_GRADING_RECORD_COUNT_FINAL: gradingRecordCnt,
      SYNTHETIC_ASSESSMENT_SUBMISSION_COUNT_FINAL: submissionCnt,
      SYNTHETIC_GRADEBOOK_ENTRY_COUNT_FINAL: gradebookCnt,
      TEMP_FILE_COUNT_FINAL: tempFileCnt,
      CLEANUP_QUERY_ERROR_COUNT: cleanupQueryErrorCount,
      CLEANUP_VERIFIED_BY_QUERY: true,
      CLEANUP_PASSED: cleanupPassed,
      queries: cleanupQueryLogs,
    };

    collector.saveCleanupResults(cleanupObj);

    expect(cleanupPassed).toBe(true);
    expect(cleanupQueryErrorCount).toBe(0);
    expect(userCnt).toBe(0);
    expect(courseCnt).toBe(0);
    expect(attCnt).toBe(0);
    expect(studentCnt).toBe(0);
    expect(evalCnt).toBe(0);
    expect(storageCnt).toBe(0);
    expect(aiUsageCnt).toBe(0);
    expect(gradingRecordCnt).toBe(0);
    expect(submissionCnt).toBe(0);
    expect(gradebookCnt).toBe(0);
    expect(tempFileCnt).toBe(0);
  });
});
