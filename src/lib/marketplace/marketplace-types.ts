/**
 * PROFE A+ — Marketplace Types
 * Per Prompt Maestro v18 §196
 * REUSE_MAP #18 (Priority: FUTURE_READY)
 *
 * Defines the type contracts for the Educational Resource Marketplace & Community Hub:
 * - Resource catalog items (evaluations, rubrics, monthly plans, flow templates)
 * - Publishing tiers: Community free, Institutional internal, Curated official
 * - Quality moderation, anti-plagiarism and pedagogical review workflow
 * - Copyright & licensing models (Creative Commons, Profe A+ Educational)
 * - Ratings, peer teacher reviews, and classroom adoption metrics
 * - Curricular taxonomy alignment (OA, country, subject, level)
 *
 * Sources:
 *   §196: Marketplace architecture and community knowledge exchange
 *   SRC06.C04: Curriculum-aligned teaching materials
 *   SRC01.CX.03.INST: "Validado institucionalmente" evidence constraints
 *
 * Frozen Architecture Reference: A00V15R1
 */

import type { CurriculumCountryCode, EducationLevel } from '../curriculum/curriculum-engine-types';

// ─────────────────────────────────────────────────────────────
// Marketplace Item Taxonomy & Types
// ─────────────────────────────────────────────────────────────

/**
 * Category of resource available in the marketplace.
 */
export type MarketplaceResourceType =
  | 'EVALUATION_INSTRUMENT'   // Pruebas, exámenes, pautas
  | 'RUBRIC'                  // Rúbricas analíticas/holísticas
  | 'MONTHLY_PLAN'            // Planificaciones mensuales completas
  | 'CLASS_ACTIVITY'          // Guías de trabajo, fichas didácticas
  | 'AUTOMATION_FLOW'         // Flujos automatizados comunitarios
  | 'REINFORCEMENT_PACK'      // Paquetes de reforzamiento por OA
  ;

/**
 * Distribution and access tier.
 */
export type MarketplaceTier =
  | 'COMMUNITY_OPEN'          // Free open educational resource (OER)
  | 'INSTITUTION_INTERNAL'    // Private to multi-campus school network
  | 'CURATED_OFFICIAL'        // Profe A+ verified and certified
  ;

/**
 * Intellectual property license.
 */
export type ContentLicense =
  | 'CC_BY_4_0'               // Creative Commons Attribution
  | 'CC_BY_NC_4_0'            // Creative Commons Attribution-NonCommercial
  | 'CC_BY_NC_SA_4_0'         // Attribution-NonCommercial-ShareAlike
  | 'PROFEA_EDUCATIONAL_FREE' // Profe A+ standard internal educational use
  | 'PROPRIETARY_INSTITUTION' // Reserved to licensed school
  ;

// ─────────────────────────────────────────────────────────────
// Marketplace Item Listing
// ─────────────────────────────────────────────────────────────

/**
 * A published resource entry in the marketplace.
 */
export interface MarketplaceListing {
  readonly listing_id: string;
  readonly author_id: string;
  readonly author_display_name: string;
  readonly author_institution_name?: string;
  readonly title: string;
  readonly description: string;
  readonly resource_type: MarketplaceResourceType;
  readonly tier: MarketplaceTier;
  readonly license: ContentLicense;
  readonly country: CurriculumCountryCode;
  readonly level: EducationLevel;
  readonly subject: string;
  /** References to aligned learning objectives (OAs) */
  readonly aligned_oa_codes: readonly string[];
  /** File or payload reference */
  readonly package_manifest_url: string;
  readonly estimated_duration_minutes?: number;
  readonly moderation_status: ModerationStatus;
  readonly metrics: ListingMetrics;
  readonly published_at: string;
  readonly updated_at: string;
}

// ─────────────────────────────────────────────────────────────
// Moderation & Quality Assurance
// ─────────────────────────────────────────────────────────────

/**
 * Moderation state of a submitted resource.
 */
export type ModerationStatus =
  | 'DRAFT'
  | 'SUBMITTED_FOR_REVIEW'
  | 'IN_MODERATION'
  | 'APPROVED'
  | 'CHANGES_REQUESTED'
  | 'REJECTED'
  ;

/**
 * Formal pedagogical quality review record.
 */
export interface PedagogicalReview {
  readonly review_id: string;
  readonly listing_id: string;
  readonly reviewer_id: string;
  readonly curricular_alignment_score: 1 | 2 | 3 | 4 | 5;
  readonly pedagogical_clarity_score: 1 | 2 | 3 | 4 | 5;
  readonly pii_clean_verified: boolean; // Must have 0 personal data of real students
  readonly copyright_infringement_check: 'PASSED' | 'FLAGGED';
  readonly feedback_notes: string;
  readonly outcome: 'APPROVED' | 'REQUIRES_REVISION' | 'REJECTED';
  readonly reviewed_at: string;
}

// ─────────────────────────────────────────────────────────────
// Metrics, Reviews & Ratings
// ─────────────────────────────────────────────────────────────

/**
 * Engagement and adoption metrics for a listing.
 */
export interface ListingMetrics {
  readonly view_count: number;
  readonly download_count: number;
  readonly clone_or_fork_count: number;
  readonly active_classroom_uses: number;
  readonly average_rating: number; // 0.0 to 5.0
  readonly total_reviews: number;
}

/**
 * Peer teacher rating and review.
 */
export interface TeacherReview {
  readonly review_id: string;
  readonly listing_id: string;
  readonly teacher_id: string;
  readonly teacher_display_name: string;
  readonly rating: 1 | 2 | 3 | 4 | 5;
  readonly review_text: string;
  readonly used_in_classroom: boolean;
  readonly created_at: string;
}
