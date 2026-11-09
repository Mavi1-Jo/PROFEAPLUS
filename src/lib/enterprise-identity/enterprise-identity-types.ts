/**
 * PROFE A+ — Enterprise Identity & SSO Types
 * Per Prompt Maestro v18 §199
 * REUSE_MAP #20 (Priority: FUTURE_READY)
 *
 * Defines the type contracts for institutional Single Sign-On (SSO) and Directory Federation:
 * - Identity Provider (IdP) configurations (Google Workspace, Microsoft Entra ID, SAML 2.0, OIDC)
 * - SAML 2.0 metadata & X.509 certificate specifications
 * - OpenID Connect discovery and token exchange contracts
 * - SCIM v2.0 user provisioning & deprovisioning lifecycle
 * - Directory claim mapping to Profe A+ institutional roles
 * - Domain verification and school-wide forced SSO policies
 *
 * Sources:
 *   §199: Enterprise Identity & Federation specifications
 *   SRC20.DATA.DETAIL: Multi-tenant boundary enforcement & credential segregation
 *
 * Frozen Architecture Reference: A00V15R1
 */

// ─────────────────────────────────────────────────────────────
// Identity Provider (IdP) Federation
// ─────────────────────────────────────────────────────────────

/**
 * Protocol family supported for enterprise identity federation.
 */
export type IdentityProtocol = 'SAML_2_0' | 'OIDC' | 'GOOGLE_WORKSPACE' | 'AZURE_ENTRA_ID';

/**
 * Maturity and connection status of an IdP link.
 */
export type IdPConnectionStatus = 'INACTIVE' | 'TESTING' | 'ACTIVE' | 'DEGRADED';

/**
 * SAML 2.0 identity provider configuration.
 */
export interface Saml2Configuration {
  readonly idp_entity_id: string;
  readonly single_sign_on_url: string;
  readonly single_logout_url?: string;
  readonly x509_signing_certificate: string;
  readonly signature_algorithm: 'RSA_SHA256' | 'RSA_SHA512';
  readonly name_id_format: 'EMAIL' | 'PERSISTENT' | 'TRANSIENT';
  readonly authn_requests_signed: boolean;
}

/**
 * OpenID Connect (OIDC) identity provider configuration.
 */
export interface OidcConfiguration {
  readonly issuer_url: string;
  readonly client_id: string;
  readonly client_secret_reference: string; // Vault/secret manager key reference, never raw secret
  readonly authorization_endpoint: string;
  readonly token_endpoint: string;
  readonly userinfo_endpoint?: string;
  readonly jwks_uri: string;
  readonly scopes: readonly string[]; // e.g. ["openid", "profile", "email"]
}

/**
 * Root institutional Identity Provider profile bound to a tenant.
 */
export interface InstitutionalIdPConfig {
  readonly idp_id: string;
  readonly tenant_id: string;
  readonly display_name: string;
  readonly protocol: IdentityProtocol;
  readonly verified_domains: readonly string[]; // e.g. ["colegiosanignacio.cl"]
  readonly enforce_sso_for_domains: boolean; // If true, password login is disabled for these domains
  readonly saml_config?: Saml2Configuration;
  readonly oidc_config?: OidcConfiguration;
  readonly status: IdPConnectionStatus;
  readonly created_at: string;
  readonly updated_at: string;
}

// ─────────────────────────────────────────────────────────────
// Claim & Role Mapping
// ─────────────────────────────────────────────────────────────

/**
 * Mapping rule from external IdP token claims to Profe A+ roles.
 */
export interface ClaimRoleMappingRule {
  readonly rule_id: string;
  readonly idp_id: string;
  readonly claim_key: string;       // e.g. "groups", "department", "roles"
  readonly claim_value_pattern: string; // Match regex or literal string
  readonly assigned_profea_role: 'TEACHER' | 'ADMIN' | 'COORDINATOR' | 'STUDENT';
  readonly default_role_if_unmatched?: 'TEACHER';
}

// ─────────────────────────────────────────────────────────────
// SCIM v2.0 Provisioning (System for Cross-domain Identity)
// ─────────────────────────────────────────────────────────────

/**
 * SCIM v2.0 endpoint configuration for automatic user provisioning.
 */
export interface ScimServerConfig {
  readonly tenant_id: string;
  readonly scim_endpoint_url: string;
  readonly scim_bearer_token_hash: string;
  readonly auto_deprovision_on_delete: boolean;
  readonly default_teacher_license_type: 'PROFEA_PLUS_SEAT';
  readonly created_at: string;
}

/**
 * SCIM sync audit event record.
 */
export interface ScimAuditEvent {
  readonly event_id: string;
  readonly tenant_id: string;
  readonly action: 'CREATE_USER' | 'UPDATE_USER' | 'DEACTIVATE_USER' | 'DELETE_USER';
  readonly target_user_email: string;
  readonly external_id: string;
  readonly success: boolean;
  readonly error_message?: string;
  readonly timestamp: string;
}
