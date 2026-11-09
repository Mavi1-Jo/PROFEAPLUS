/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P1)
 * Server-Authoritative Candidate & Registry Version Repository
 *
 * Append-only data access for AI model candidates, capability profiles, and registry versions.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import { createBenchmarkCanonicalHash } from "../benchmark/hashing";
import type {
  AiModelCandidate,
  CreateCandidateInput,
  AiModelCapabilityProfile,
  CreateCapabilityProfileInput,
  AiModelRegistryVersion,
  CreateRegistryVersionInput,
} from "./types";

export class CandidateRepository {
  private readonly client: SupabaseClient;

  constructor(client?: SupabaseClient) {
    this.client = client ?? createServiceClient();
  }

  /**
   * Creates an immutable capability profile snapshot.
   */
  async createCapabilityProfile(
    input: CreateCapabilityProfileInput
  ): Promise<AiModelCapabilityProfile> {
    const profilePayload = {
      textGeneration: input.textGeneration ?? "SUPPORTED",
      structuredOutput: input.structuredOutput ?? "SUPPORTED",
      jsonModeNative: input.jsonModeNative ?? "SUPPORTED",
      systemInstruction: input.systemInstruction ?? "SUPPORTED",
      toolCalling: input.toolCalling ?? "UNKNOWN",
      multimodal: input.multimodal ?? "UNKNOWN",
      reasoningBudget: input.reasoningBudget ?? "UNKNOWN",
      contextWindowTokens: input.contextWindowTokens ?? null,
      maxOutputTokens: input.maxOutputTokens ?? null,
      complianceFlags: input.complianceFlags ?? {},
      dataRetentionDays: input.dataRetentionDays ?? null,
      provenanceSource: input.provenanceSource ?? "CONFIGURED",
      observedAt: input.observedAt ?? new Date().toISOString(),
    };

    const capabilityHash = createBenchmarkCanonicalHash(profilePayload);

    const { data, error } = await this.client
      .from("ai_model_capability_profiles")
      .insert({
        text_generation: profilePayload.textGeneration,
        structured_output: profilePayload.structuredOutput,
        json_mode_native: profilePayload.jsonModeNative,
        system_instruction: profilePayload.systemInstruction,
        tool_calling: profilePayload.toolCalling,
        multimodal: profilePayload.multimodal,
        reasoning_budget: profilePayload.reasoningBudget,
        context_window_tokens: profilePayload.contextWindowTokens,
        max_output_tokens: profilePayload.maxOutputTokens,
        compliance_flags: profilePayload.complianceFlags,
        data_retention_days: profilePayload.dataRetentionDays,
        provenance_source: profilePayload.provenanceSource,
        observed_at: profilePayload.observedAt,
        capability_hash: capabilityHash,
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to create capability profile: ${error?.message}`);
    }

    return Object.freeze({
      capabilityProfileId: data.capability_profile_id,
      textGeneration: data.text_generation,
      structuredOutput: data.structured_output,
      jsonModeNative: data.json_mode_native,
      systemInstruction: data.system_instruction,
      toolCalling: data.tool_calling,
      multimodal: data.multimodal,
      reasoningBudget: data.reasoning_budget,
      contextWindowTokens: data.context_window_tokens,
      maxOutputTokens: data.max_output_tokens,
      complianceFlags: Object.freeze(data.compliance_flags ?? {}),
      dataRetentionDays: data.data_retention_days,
      provenanceSource: data.provenance_source,
      observedAt: data.observed_at,
      capabilityHash: data.capability_hash,
      createdAt: data.created_at,
    });
  }

  /**
   * Retrieves a capability profile by ID.
   */
  async getCapabilityProfileById(
    capabilityProfileId: string
  ): Promise<AiModelCapabilityProfile | null> {
    const { data, error } = await this.client
      .from("ai_model_capability_profiles")
      .select()
      .eq("capability_profile_id", capabilityProfileId)
      .maybeSingle();

    if (error || !data) return null;

    return Object.freeze({
      capabilityProfileId: data.capability_profile_id,
      textGeneration: data.text_generation,
      structuredOutput: data.structured_output,
      jsonModeNative: data.json_mode_native,
      systemInstruction: data.system_instruction,
      toolCalling: data.tool_calling,
      multimodal: data.multimodal,
      reasoningBudget: data.reasoning_budget,
      contextWindowTokens: data.context_window_tokens,
      maxOutputTokens: data.max_output_tokens,
      complianceFlags: Object.freeze(data.compliance_flags ?? {}),
      dataRetentionDays: data.data_retention_days,
      provenanceSource: data.provenance_source,
      observedAt: data.observed_at,
      capabilityHash: data.capability_hash,
      createdAt: data.created_at,
    });
  }

  /**
   * Creates an immutable model candidate identity.
   */
  async createCandidate(input: CreateCandidateInput): Promise<AiModelCandidate> {
    if (!input.provider || !input.provider.trim()) {
      throw new Error("Candidate provider must be non-empty.");
    }
    if (!input.providerModelId || !input.providerModelId.trim()) {
      throw new Error("Candidate providerModelId must be non-empty.");
    }

    const revision =
      input.providerRevision && input.providerRevision.trim().length > 0
        ? input.providerRevision.trim()
        : null;

    const { data, error } = await this.client
      .from("ai_model_candidates")
      .insert({
        provider: input.provider.trim(),
        provider_model_id: input.providerModelId.trim(),
        provider_revision: revision,
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to create candidate: ${error?.message}`);
    }

    return Object.freeze({
      candidateId: data.candidate_id,
      provider: data.provider,
      providerModelId: data.provider_model_id,
      providerRevision: data.provider_revision,
      createdAt: data.created_at,
    });
  }

  /**
   * Retrieves a candidate by ID.
   */
  async getCandidateById(candidateId: string): Promise<AiModelCandidate | null> {
    const { data, error } = await this.client
      .from("ai_model_candidates")
      .select()
      .eq("candidate_id", candidateId)
      .maybeSingle();

    if (error || !data) return null;

    return Object.freeze({
      candidateId: data.candidate_id,
      provider: data.provider,
      providerModelId: data.provider_model_id,
      providerRevision: data.provider_revision,
      createdAt: data.created_at,
    });
  }

  /**
   * Finds candidate matching provider, model id, and exact revision.
   */
  async findCandidate(
    provider: string,
    providerModelId: string,
    providerRevision?: string | null
  ): Promise<AiModelCandidate | null> {
    let query = this.client
      .from("ai_model_candidates")
      .select()
      .eq("provider", provider)
      .eq("provider_model_id", providerModelId);

    if (providerRevision !== undefined && providerRevision !== null) {
      query = query.eq("provider_revision", providerRevision);
    } else {
      query = query.is("provider_revision", null);
    }

    const { data, error } = await query.maybeSingle();
    if (error || !data) return null;

    return Object.freeze({
      candidateId: data.candidate_id,
      provider: data.provider,
      providerModelId: data.provider_model_id,
      providerRevision: data.provider_revision,
      createdAt: data.created_at,
    });
  }

  /**
   * Creates an immutable universal registry version snapshot for a candidate.
   */
  async createRegistryVersion(
    input: CreateRegistryVersionInput
  ): Promise<AiModelRegistryVersion> {
    const profile = await this.getCapabilityProfileById(input.capabilityProfileId);
    if (!profile) {
      throw new Error(
        `Referenced capability profile ${input.capabilityProfileId} does not exist.`
      );
    }

    // Determine next version number
    const { data: latestVersionData } = await this.client
      .from("ai_model_registry_versions")
      .select("version_number")
      .eq("candidate_id", input.candidateId)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextVersion = (latestVersionData?.version_number ?? 0) + 1;

    const { data, error } = await this.client
      .from("ai_model_registry_versions")
      .insert({
        candidate_id: input.candidateId,
        version_number: nextVersion,
        capability_profile_id: profile.capabilityProfileId,
        capability_profile_hash: profile.capabilityHash,
        metadata_snapshot: input.metadataSnapshot ?? {},
        created_by: input.createdBy ?? null,
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to create registry version: ${error?.message}`);
    }

    return Object.freeze({
      registryVersionId: data.registry_version_id,
      candidateId: data.candidate_id,
      versionNumber: data.version_number,
      capabilityProfileId: data.capability_profile_id,
      capabilityProfileHash: data.capability_profile_hash,
      metadataSnapshot: Object.freeze(data.metadata_snapshot ?? {}),
      createdAt: data.created_at,
      createdBy: data.created_by,
    });
  }

  /**
   * Retrieves a registry version by ID.
   */
  async getRegistryVersionById(
    registryVersionId: string
  ): Promise<AiModelRegistryVersion | null> {
    const { data, error } = await this.client
      .from("ai_model_registry_versions")
      .select()
      .eq("registry_version_id", registryVersionId)
      .maybeSingle();

    if (error || !data) return null;

    return Object.freeze({
      registryVersionId: data.registry_version_id,
      candidateId: data.candidate_id,
      versionNumber: data.version_number,
      capabilityProfileId: data.capability_profile_id,
      capabilityProfileHash: data.capability_profile_hash,
      metadataSnapshot: Object.freeze(data.metadata_snapshot ?? {}),
      createdAt: data.created_at,
      createdBy: data.created_by,
    });
  }

  /**
   * Retrieves latest registry version for a candidate.
   */
  async getLatestRegistryVersion(
    candidateId: string
  ): Promise<AiModelRegistryVersion | null> {
    const { data, error } = await this.client
      .from("ai_model_registry_versions")
      .select()
      .eq("candidate_id", candidateId)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) return null;

    return Object.freeze({
      registryVersionId: data.registry_version_id,
      candidateId: data.candidate_id,
      versionNumber: data.version_number,
      capabilityProfileId: data.capability_profile_id,
      capabilityProfileHash: data.capability_profile_hash,
      metadataSnapshot: Object.freeze(data.metadata_snapshot ?? {}),
      createdAt: data.created_at,
      createdBy: data.created_by,
    });
  }
}
