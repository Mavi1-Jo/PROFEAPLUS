/**
 * PROFE A+ — Partner API & External Integration Types
 * Per Prompt Maestro v18 §197
 * REUSE_MAP #19 (Priority: FUTURE_READY)
 *
 * Defines the type contracts for external B2B partner integrations:
 * - Partner credential management (API keys, OAuth2 Client Credentials, secret rotation)
 * - School Information System (SIS) & LMS sync contracts (Google Classroom, Canvas, Webclass, Syscol)
 * - Roster & enrollment synchronization (courses, students, teachers)
 * - Bidirectional Gradebook sync contracts
 * - Secure outgoing Webhook system (HMAC SHA-256 signatures, DLQ, exponential retry)
 * - Tenant-bound API rate limiting and partner usage quotas
 * - Audit trails for third-party automated access
 *
 * Sources:
 *   §197: Partner / External API architecture
 *   SRC20.DATA.DETAIL: Multi-tenant isolation & data boundary enforcement
 *
 * Frozen Architecture Reference: A00V15R1
 */

// ─────────────────────────────────────────────────────────────
// Partner Client Credentials & Authentication
// ─────────────────────────────────────────────────────────────

/**
 * Type of partner or external integration.
 */
export type PartnerIntegrationType =
  | 'SIS'              // School Information System (e.g. Webclass, Syscol)
  | 'LMS'              // Learning Management System (e.g. Google Classroom, Canvas, Moodle)
  | 'MINISTRY_REPORT'  // Official ministerial reporting bridge
  | 'ANALYTICS_BI'     // Institutional Business Intelligence connector
  | 'CUSTOM_WEBHOOK'   // Custom webhook consumer
  ;

/**
 * Scopes for partner API access tokens.
 */
export type PartnerApiScope =
  | 'roster:read'            // Read courses, classes, rosters
  | 'roster:write'           // Update student enrollment
  | 'evaluations:read'       // Read evaluation definitions
  | 'grades:read'            // Read finalized grades
  | 'grades:write'           // Sync grades from external assessments
  | 'attendance:read'        // Read attendance records
  | 'attendance:write'       // Sync attendance from SIS
  | 'events:subscribe'       // Webhook subscriptions
  ;

/**
 * Registered partner client.
 */
export interface PartnerClient {
  readonly client_id: string;
  readonly partner_name: string;
  readonly integration_type: PartnerIntegrationType;
  readonly tenant_id: string; // Must be strictly bound to a tenant/institution
  readonly allowed_scopes: readonly PartnerApiScope[];
  readonly ip_allowlist?: readonly string[];
  readonly rate_limit_per_minute: number;
  readonly daily_quota_requests: number;
  readonly is_active: boolean;
  readonly created_at: string;
  readonly expires_at?: string;
}

// ─────────────────────────────────────────────────────────────
// Roster & SIS Synchronization Contracts
// ─────────────────────────────────────────────────────────────

/**
 * Sync direction for SIS/LMS data exchange.
 */
export type SyncDirection = 'INBOUND_TO_PROFEA' | 'OUTBOUND_FROM_PROFEA' | 'BIDIRECTIONAL';

/**
 * Standardized course/roster import item from external SIS.
 */
export interface ExternalRosterItem {
  readonly external_course_id: string;
  readonly course_name: string;
  readonly academic_year: number;
  readonly teacher_email: string;
  readonly students: ReadonlyArray<{
    readonly external_student_id: string;
    readonly first_name: string;
    readonly last_name: string;
    readonly email?: string;
    readonly national_id_masked?: string;
  }>;
}

/**
 * Synchronization batch execution summary.
 */
export interface SyncBatchResult {
  readonly batch_id: string;
  readonly client_id: string;
  readonly tenant_id: string;
  readonly entity_type: 'ROSTER' | 'GRADES' | 'ATTENDANCE';
  readonly direction: SyncDirection;
  readonly total_records_received: number;
  readonly processed_successfully: number;
  readonly errors_count: number;
  readonly errors_detail?: ReadonlyArray<{
    readonly external_id: string;
    readonly reason: string;
  }>;
  readonly completed_at: string;
}

// ─────────────────────────────────────────────────────────────
// Outgoing Webhook Event System
// ─────────────────────────────────────────────────────────────

/**
 * Webhook subscription configuration.
 */
export interface WebhookSubscription {
  readonly subscription_id: string;
  readonly tenant_id: string;
  readonly client_id: string;
  readonly target_url: string;
  readonly subscribed_events: readonly string[]; // e.g. ["grade.published", "report.approved"]
  readonly secret_key_hash: string; // HMAC signing secret hash
  readonly active: boolean;
  readonly max_retries: number;
  readonly created_at: string;
}

/**
 * Webhook delivery attempt packet.
 */
export interface WebhookDeliveryAttempt {
  readonly attempt_id: string;
  readonly subscription_id: string;
  readonly event_type: string;
  readonly event_payload: Readonly<Record<string, unknown>>;
  readonly signature_header: string; // HMAC-SHA256 signature
  readonly response_status_code?: number;
  readonly response_duration_ms?: number;
  readonly status: 'SUCCESS' | 'RETRY_SCHEDULED' | 'DEAD_LETTER';
  readonly attempt_number: number;
  readonly executed_at: string;
}
