/**
 * PROFE A+ — Communication Hub Governance Types
 * Per Prompt Maestro v18 §185–187
 * REUSE_MAP #6 (Priority: P1)
 *
 * Defines the type contracts for the Communication Hub module:
 * - Channel types and routing
 * - Message governance (consent, quiet hours, frequency caps)
 * - Delivery lifecycle and traceability
 * - Family/course communication segmentation
 * - Communication templates and acknowledgements
 *
 * Sources:
 *   SRC01.CO.03: WhatsApp, email, app channels
 *   SRC01.CO.04: Templates listos y personalizables
 *   SRC01.CX.04: Platform, email, WhatsApp, mobile, channel, reach, participation
 *   SRC04.ACT.02: Guided config: WhatsApp institutional, school rules, message approval
 *   SRC04.GR.08: Delivery traceability
 *   SRC06.C05:   Family/course Hub: WhatsApp, email, in-app, situation templates, traceability, acknowledgements
 *   SRC15.RISK.PRIVACY: Consent, traceability, minors PII, wrong family comm
 *   SRC15.RISK.INTEGRATION: WhatsApp/email/LMS changing APIs, failure points
 *   SRC17.BUILDER.OUTPUTS: Outputs: WhatsApp, email, classroom/aula, report, alert
 *
 * Existing DB schema (REUSE):
 *   - public.messages table (migration 20260307000006)
 *   - messages_links (migration 20260501220000)
 *   - Server Action: src/app/actions/messages.ts
 *
 * Frozen Architecture Reference: A00V15R1
 */

// ─────────────────────────────────────────────────────────────
// Channel Types (§185)
// ─────────────────────────────────────────────────────────────

/**
 * Available communication channels.
 * Each channel has distinct capabilities and governance requirements.
 */
export type CommunicationChannel =
  | 'IN_APP'         // Platform notifications — lowest governance
  | 'EMAIL'          // Email — requires verified address
  | 'WHATSAPP'       // WhatsApp — requires institutional config + consent
  | 'PUSH'           // Mobile push — requires opt-in
  | 'CLASSROOM'      // Google Classroom integration
  | 'LMS'            // External LMS channel
  ;

/**
 * Channel capability flags.
 * Not all channels support all features.
 */
export interface ChannelCapabilities {
  readonly channel: CommunicationChannel;
  /** Whether channel supports rich content (HTML, markdown, attachments) */
  readonly supports_rich_content: boolean;
  /** Whether channel supports read receipts / delivery confirmation */
  readonly supports_acknowledgement: boolean;
  /** Whether channel supports secure link embedding */
  readonly supports_secure_links: boolean;
  /** Whether channel supports scheduled delivery */
  readonly supports_scheduled_delivery: boolean;
  /** Whether channel requires explicit recipient consent */
  readonly requires_consent: boolean;
  /** Whether channel requires institutional configuration before use */
  readonly requires_institutional_config: boolean;
  /** Maximum message length in characters (0 = unlimited) */
  readonly max_message_length: number;
  /** Whether this channel has external side effects (leaves platform boundary) */
  readonly external_side_effect: boolean;
}

/**
 * Default channel capabilities.
 * Used as reference; actual capabilities may vary by institutional config.
 */
export const CHANNEL_CAPABILITIES: Record<CommunicationChannel, ChannelCapabilities> = {
  IN_APP: {
    channel: 'IN_APP',
    supports_rich_content: true,
    supports_acknowledgement: true,
    supports_secure_links: true,
    supports_scheduled_delivery: true,
    requires_consent: false,
    requires_institutional_config: false,
    max_message_length: 0,
    external_side_effect: false,
  },
  EMAIL: {
    channel: 'EMAIL',
    supports_rich_content: true,
    supports_acknowledgement: false,
    supports_secure_links: true,
    supports_scheduled_delivery: true,
    requires_consent: true,
    requires_institutional_config: false,
    max_message_length: 0,
    external_side_effect: true,
  },
  WHATSAPP: {
    channel: 'WHATSAPP',
    supports_rich_content: false,
    supports_acknowledgement: true,
    supports_secure_links: true,
    supports_scheduled_delivery: false,
    requires_consent: true,
    requires_institutional_config: true,
    max_message_length: 4096,
    external_side_effect: true,
  },
  PUSH: {
    channel: 'PUSH',
    supports_rich_content: false,
    supports_acknowledgement: false,
    supports_secure_links: false,
    supports_scheduled_delivery: true,
    requires_consent: true,
    requires_institutional_config: false,
    max_message_length: 200,
    external_side_effect: true,
  },
  CLASSROOM: {
    channel: 'CLASSROOM',
    supports_rich_content: true,
    supports_acknowledgement: false,
    supports_secure_links: true,
    supports_scheduled_delivery: true,
    requires_consent: false,
    requires_institutional_config: true,
    max_message_length: 0,
    external_side_effect: true,
  },
  LMS: {
    channel: 'LMS',
    supports_rich_content: true,
    supports_acknowledgement: false,
    supports_secure_links: true,
    supports_scheduled_delivery: true,
    requires_consent: false,
    requires_institutional_config: true,
    max_message_length: 0,
    external_side_effect: true,
  },
};

// ─────────────────────────────────────────────────────────────
// Message Governance (§186)
// ─────────────────────────────────────────────────────────────

/**
 * Quiet hours configuration per institution.
 * Messages outside these windows are queued, not discarded.
 */
export interface QuietHoursPolicy {
  /** Whether quiet hours are enabled */
  readonly enabled: boolean;
  /** Start of quiet period (24h format, e.g., "22:00") */
  readonly quiet_start: string;
  /** End of quiet period (24h format, e.g., "07:00") */
  readonly quiet_end: string;
  /** Timezone for quiet hours (IANA, e.g., "America/Santiago") */
  readonly timezone: string;
  /** Days of week when quiet hours apply (0=Sunday, 6=Saturday) */
  readonly applicable_days: number[];
  /** Behavior when a message hits quiet hours */
  readonly on_quiet: 'QUEUE_UNTIL_OPEN' | 'DISCARD_WITH_WARNING';
}

/**
 * Frequency cap configuration.
 * Prevents notification fatigue per recipient.
 */
export interface FrequencyCapPolicy {
  /** Whether frequency caps are enabled */
  readonly enabled: boolean;
  /** Maximum messages per recipient per time window */
  readonly max_per_window: number;
  /** Time window in hours */
  readonly window_hours: number;
  /** Per-channel caps override global cap */
  readonly channel_overrides?: Partial<Record<CommunicationChannel, {
    readonly max_per_window: number;
    readonly window_hours: number;
  }>>;
  /** Behavior when cap is exceeded */
  readonly on_cap_exceeded: 'QUEUE_AND_WARN' | 'DISCARD_WITH_WARNING' | 'BLOCK_AND_NOTIFY_SENDER';
}

/**
 * Consent status for a recipient on a specific channel.
 * SRC15.RISK.PRIVACY: consent requirement for student/family data.
 */
export type ConsentStatus =
  | 'GRANTED'          // Explicit consent on file
  | 'NOT_REQUESTED'    // No consent request sent yet
  | 'PENDING'          // Consent requested, awaiting response
  | 'DENIED'           // Recipient denied consent
  | 'REVOKED'          // Previously granted, now revoked
  | 'NOT_REQUIRED'     // Channel doesn't require consent (e.g., IN_APP)
  ;

/**
 * Consent record for a specific recipient-channel pair.
 */
export interface ConsentRecord {
  readonly recipient_id: string;
  readonly channel: CommunicationChannel;
  readonly status: ConsentStatus;
  readonly granted_at?: string;
  readonly revoked_at?: string;
  readonly requested_at?: string;
  readonly consent_scope: ConsentScope;
}

/**
 * Scope of consent granted.
 * Determines what types of messages can be sent.
 */
export type ConsentScope =
  | 'ALL_COMMUNICATIONS'       // Full consent for any message
  | 'ACADEMIC_ONLY'           // Only academic-related (grades, homework, progress)
  | 'URGENT_ONLY'             // Only urgent / emergency communications
  | 'INSTITUTIONAL_ONLY'      // Only institutional announcements
  ;

/**
 * Combined governance policy for an institution's communication hub.
 */
export interface CommunicationGovernancePolicy {
  readonly tenant_id: string;
  readonly quiet_hours: QuietHoursPolicy;
  readonly frequency_caps: FrequencyCapPolicy;
  /** Channels enabled for this institution */
  readonly enabled_channels: CommunicationChannel[];
  /** Whether all family communications require teacher approval */
  readonly family_requires_approval: boolean;
  /** Whether all institutional communications require admin approval */
  readonly institutional_requires_approval: boolean;
  /** Default consent scope when consent is granted without explicit scope */
  readonly default_consent_scope: ConsentScope;
  /** Whether to log all communication attempts (including blocked) for audit */
  readonly audit_all_attempts: boolean;
  /** Maximum recipients per single message dispatch */
  readonly max_recipients_per_dispatch: number;
}

// ─────────────────────────────────────────────────────────────
// Delivery Lifecycle (§187)
// ─────────────────────────────────────────────────────────────

/**
 * Message delivery lifecycle states.
 * Provides full traceability from draft to acknowledgement.
 * SRC04.GR.08: Delivery traceability
 */
export type DeliveryStatus =
  | 'DRAFT'                    // Created but not yet approved/sent
  | 'PENDING_APPROVAL'         // Awaiting teacher/admin approval
  | 'APPROVED'                 // Approved, ready to send
  | 'QUEUED'                   // In send queue (may be waiting for quiet hours)
  | 'SENDING'                  // Currently being dispatched
  | 'DELIVERED'                // Confirmed delivered to channel
  | 'READ'                     // Recipient opened/read (where supported)
  | 'ACKNOWLEDGED'             // Recipient explicitly acknowledged (where supported)
  | 'FAILED_TEMPORARY'         // Temporary failure, will retry
  | 'FAILED_PERMANENT'         // Permanent failure (invalid recipient, consent denied, etc.)
  | 'BLOCKED_GOVERNANCE'       // Blocked by governance policy (quiet hours, frequency cap, consent)
  | 'CANCELLED'                // Cancelled before delivery
  | 'EXPIRED'                  // Queued message expired before delivery
  ;

/**
 * Reason a message was blocked by governance.
 */
export type GovernanceBlockReason =
  | 'QUIET_HOURS_ACTIVE'
  | 'FREQUENCY_CAP_EXCEEDED'
  | 'CONSENT_NOT_GRANTED'
  | 'CONSENT_REVOKED'
  | 'CHANNEL_NOT_ENABLED'
  | 'CHANNEL_NOT_CONFIGURED'
  | 'RECIPIENT_UNREACHABLE'
  | 'APPROVAL_REQUIRED'
  | 'MAX_RECIPIENTS_EXCEEDED'
  ;

/**
 * Delivery attempt record for audit trail.
 */
export interface DeliveryAttempt {
  readonly attempt_id: string;
  readonly message_id: string;
  readonly channel: CommunicationChannel;
  readonly recipient_id: string;
  readonly status: DeliveryStatus;
  readonly attempted_at: string;
  readonly completed_at?: string;
  readonly failure_reason?: string;
  readonly governance_block?: GovernanceBlockReason;
  readonly retry_count: number;
  readonly external_reference_id?: string;
}

/**
 * Complete delivery record with traceability.
 */
export interface DeliveryRecord {
  readonly delivery_id: string;
  readonly message_id: string;
  readonly channel: CommunicationChannel;
  readonly recipient_id: string;
  readonly recipient_type: RecipientType;
  readonly current_status: DeliveryStatus;
  readonly attempts: DeliveryAttempt[];
  readonly created_at: string;
  readonly updated_at: string;
  /** Whether the recipient acknowledged the message (where supported) */
  readonly acknowledged_at?: string;
}

// ─────────────────────────────────────────────────────────────
// Communication Segmentation & Recipients
// ─────────────────────────────────────────────────────────────

/**
 * Recipient types for communication segmentation.
 * SRC06.C05: Family/course Hub
 */
export type RecipientType =
  | 'STUDENT'          // Individual student
  | 'GUARDIAN'         // Student's guardian/family
  | 'COURSE'           // All members of a course
  | 'TEACHER'          // Another teacher
  | 'UTP'              // Unidad Técnico Pedagógica
  | 'LEADERSHIP'       // School leadership
  | 'CUSTOM_GROUP'     // Custom-defined group
  ;

/**
 * Communication audience segment.
 */
export interface CommunicationSegment {
  readonly segment_id: string;
  readonly name: string;
  readonly recipient_type: RecipientType;
  /** Specific IDs (student_ids, course_ids, etc.) */
  readonly target_ids: string[];
  /** Filter criteria (e.g., "low_performance", "absent_3_days") */
  readonly filter_criteria?: Record<string, unknown>;
  /** Resolved recipient count (computed at send time) */
  readonly resolved_count?: number;
}

// ─────────────────────────────────────────────────────────────
// Communication Templates
// ─────────────────────────────────────────────────────────────

/**
 * Template categories for pre-built communication templates.
 * SRC01.CO.04: Templates listos y personalizables
 */
export type CommunicationTemplateCategory =
  | 'ACADEMIC'          // Grades, homework, progress reports
  | 'BEHAVIORAL'        // Conduct, attendance, disciplinary
  | 'INSTITUTIONAL'     // Announcements, events, meetings
  | 'EMERGENCY'         // Urgent / emergency notifications
  | 'WELLBEING'         // Wellbeing, referrals (privacy-sensitive)
  | 'CELEBRATION'       // Positive reinforcement, achievements
  | 'LOGISTICS'         // Schedule, supplies, logistics
  ;

/**
 * Communication template definition.
 * Templates are reusable, personalizable message structures.
 */
export interface CommunicationTemplate {
  readonly template_id: string;
  readonly template_version: string;
  readonly name: string;
  readonly description: string;
  readonly category: CommunicationTemplateCategory;
  /** Supported channels for this template */
  readonly supported_channels: CommunicationChannel[];
  /** Allowed recipient types */
  readonly allowed_recipients: RecipientType[];
  /** Template body with placeholders (e.g., {{student_name}}, {{course_name}}) */
  readonly body_template: string;
  /** Available placeholders and their data sources */
  readonly placeholders: CommunicationPlaceholder[];
  /** Minimum approval policy for this template */
  readonly approval_policy: 'AUTO_ALLOWED' | 'POLICY_OPTIONAL' | 'ALWAYS_HUMAN_APPROVAL';
  /** Whether this template was validated institutionally */
  readonly institutionally_validated: boolean;
  /** SRC01.CX.03.INST: "Validado institucionalmente" only with evidence */
  readonly validation_evidence?: string;
  /** Whether AI can be used to personalize this template */
  readonly ai_personalization_allowed: boolean;
  /** Tags for searchability */
  readonly tags: string[];
  readonly created_at: string;
  readonly updated_at: string;
}

/**
 * Placeholder definition for communication templates.
 */
export interface CommunicationPlaceholder {
  readonly key: string;           // e.g., "student_name"
  readonly label: string;         // e.g., "Nombre del estudiante"
  readonly data_source: string;   // e.g., "students.first_name"
  readonly required: boolean;
  readonly default_value?: string;
  /** Whether this placeholder contains PII and should be handled with care */
  readonly is_pii: boolean;
}

// ─────────────────────────────────────────────────────────────
// Hub Message (composite type)
// ─────────────────────────────────────────────────────────────

/**
 * Communication Hub message — the main entity linking all types together.
 * Extends the existing DB `messages` table conceptually.
 */
export interface HubMessage {
  readonly message_id: string;
  readonly tenant_id: string;
  readonly sender_id: string;
  /** Source that originated this message */
  readonly source_type: 'MANUAL' | 'FLOW_AUTOMATION' | 'ALERT' | 'TASK';
  /** Flow execution ID if triggered by automation */
  readonly source_flow_execution_id?: string;
  /** Alert ID if triggered by alert */
  readonly source_alert_id?: string;
  /** Teacher task ID if triggered by task */
  readonly source_teacher_task_id?: string;
  /** Template used (if any) */
  readonly template_id?: string;
  /** Communication category */
  readonly category: CommunicationTemplateCategory;
  /** Target segments */
  readonly segments: CommunicationSegment[];
  /** Channels to use for delivery */
  readonly channels: CommunicationChannel[];
  /** Message content (final, after template resolution and AI personalization) */
  readonly content: string;
  /** Subject line (for email) */
  readonly subject?: string;
  /** Secure link (if attached) */
  readonly secure_link_id?: string;
  /** Draft status (aligns with existing DB constraint) */
  readonly draft_status: 'draft' | 'edited' | 'approved' | 'copied' | 'discarded';
  /** Delivery records per recipient-channel pair */
  readonly deliveries: DeliveryRecord[];
  /** Governance evaluation result */
  readonly governance_evaluation?: GovernanceEvaluation;
  /** Scheduled send time (null = send immediately) */
  readonly scheduled_at?: string;
  readonly created_at: string;
  readonly updated_at: string;
}

/**
 * Result of evaluating governance policies against a message.
 */
export interface GovernanceEvaluation {
  readonly evaluated_at: string;
  readonly policy_version: string;
  /** Whether the message passed all governance checks */
  readonly passed: boolean;
  /** Specific blocks (if any) */
  readonly blocks: GovernanceBlockDetail[];
  /** Warnings that don't block but should be shown to sender */
  readonly warnings: string[];
}

/**
 * Detail of a specific governance block.
 */
export interface GovernanceBlockDetail {
  readonly reason: GovernanceBlockReason;
  readonly channel: CommunicationChannel;
  readonly recipient_id?: string;
  readonly detail: string;
  /** Suggested resolution (e.g., "Wait until 07:00", "Request consent first") */
  readonly suggested_resolution: string;
}

// ─────────────────────────────────────────────────────────────
// Acknowledgement & Traceability
// ─────────────────────────────────────────────────────────────

/**
 * Acknowledgement record for messages that support it.
 * SRC06.C05: traceability, acknowledgements
 */
export interface AcknowledgementRecord {
  readonly acknowledgement_id: string;
  readonly message_id: string;
  readonly recipient_id: string;
  readonly channel: CommunicationChannel;
  readonly acknowledged_at: string;
  /** Whether this was an explicit acknowledgement vs read receipt */
  readonly acknowledgement_type: 'EXPLICIT' | 'READ_RECEIPT';
}

/**
 * Communication audit entry for full traceability.
 * Every communication action is logged.
 */
export interface CommunicationAuditEntry {
  readonly audit_id: string;
  readonly message_id: string;
  readonly action: CommunicationAuditAction;
  readonly actor_id: string;
  readonly actor_role: string;
  readonly timestamp: string;
  readonly detail: string;
  /** Governance context at time of action */
  readonly governance_snapshot?: GovernanceEvaluation;
}

/**
 * Actions that generate audit entries.
 */
export type CommunicationAuditAction =
  | 'CREATED'
  | 'EDITED'
  | 'SUBMITTED_FOR_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'SENT'
  | 'DELIVERY_CONFIRMED'
  | 'DELIVERY_FAILED'
  | 'ACKNOWLEDGED'
  | 'CANCELLED'
  | 'GOVERNANCE_BLOCKED'
  | 'CONSENT_REQUESTED'
  | 'CONSENT_GRANTED'
  | 'CONSENT_DENIED'
  | 'CONSENT_REVOKED'
  ;

// ─────────────────────────────────────────────────────────────
// Communication Hub Configuration
// ─────────────────────────────────────────────────────────────

/**
 * Per-institution Communication Hub configuration.
 * SRC04.ACT.02: Guided config for WhatsApp, school rules, etc.
 */
export interface CommunicationHubConfig {
  readonly tenant_id: string;
  readonly governance: CommunicationGovernancePolicy;
  /** WhatsApp Business configuration (if enabled) */
  readonly whatsapp_config?: WhatsAppConfig;
  /** Email provider configuration */
  readonly email_config?: EmailConfig;
  /** Google Classroom integration config */
  readonly classroom_config?: ClassroomConfig;
  /** Default templates available to all teachers */
  readonly default_templates: string[];
  /** Escalation rules per §RF14 */
  readonly escalation_rules: EscalationRule[];
  readonly created_at: string;
  readonly updated_at: string;
}

/**
 * WhatsApp Business configuration.
 * Requires institutional setup per SRC04.ACT.02.
 */
export interface WhatsAppConfig {
  readonly enabled: boolean;
  /** Whether config is verified and ready for use */
  readonly verified: boolean;
  /** WhatsApp Business API provider */
  readonly provider: 'META_CLOUD' | 'TWILIO' | 'OTHER';
  /** Template-only mode (required by WhatsApp Business API) */
  readonly template_only: boolean;
  /** Maximum messages per day (provider limit) */
  readonly daily_limit: number;
}

/**
 * Email provider configuration.
 */
export interface EmailConfig {
  readonly enabled: boolean;
  /** Sender domain verified */
  readonly domain_verified: boolean;
  /** Reply-to address */
  readonly reply_to: string;
  /** Custom sender name */
  readonly sender_name: string;
}

/**
 * Google Classroom integration configuration.
 */
export interface ClassroomConfig {
  readonly enabled: boolean;
  /** OAuth connection established */
  readonly connected: boolean;
  /** Classroom IDs mapped to platform course IDs */
  readonly course_mappings: Record<string, string>;
}

/**
 * Escalation rule for institutional communication.
 * RF14: Escalamiento institucional
 */
export interface EscalationRule {
  readonly rule_id: string;
  readonly name: string;
  /** Condition that triggers escalation */
  readonly trigger_condition: string;
  /** Role to escalate to */
  readonly escalate_to: RecipientType;
  /** Specific user IDs (optional, for named escalation targets) */
  readonly escalate_to_ids?: string[];
  /** Time window before auto-escalation (in hours, 0 = immediate) */
  readonly auto_escalate_after_hours: number;
  /** Whether to include original message context */
  readonly include_context: boolean;
  readonly enabled: boolean;
}
