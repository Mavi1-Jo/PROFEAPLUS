/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P2)
 * Server-Authoritative Benchmark Fixture Loader
 *
 * Provides a secure server-only boundary for loading benchmark suite fixtures
 * and private Hidden Gold Holdout fixtures.
 *
 * - Enforces path traversal protection.
 * - Enforces cryptographic fixture hash validation.
 * - Prevents raw fixture leakage to browser or console logs.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import { createBenchmarkCanonicalHash } from "./hashing";
import type { BenchmarkSuite } from "./types";

export interface LoadFixtureOptions {
  expectedSuiteHash?: string;
  allowPrivateHoldout?: boolean;
}

export interface LoadedBenchmarkSuite {
  readonly suite: BenchmarkSuite;
  readonly suiteHash: string;
  readonly isPrivateHoldout: boolean;
}

export class BenchmarkFixtureLoader {
  private readonly storageClient: SupabaseClient;

  constructor(client?: SupabaseClient) {
    this.storageClient = client ?? createServiceClient();
  }

  /**
   * Validates that a suite object conforms to benchmark schema and matches its hash.
   */
  validateSuiteIntegrity(
    suite: BenchmarkSuite,
    expectedHash?: string
  ): { valid: boolean; actualHash: string; reason?: string } {
    if (!suite || !suite.suiteId || !Array.isArray(suite.cases)) {
      return { valid: false, actualHash: "", reason: "Invalid suite structure." };
    }

    const actualHash = createBenchmarkCanonicalHash(suite);

    if (expectedHash && expectedHash !== actualHash) {
      return {
        valid: false,
        actualHash,
        reason: `Suite integrity check failed: expected hash '${expectedHash}', computed '${actualHash}'.`,
      };
    }

    return { valid: true, actualHash };
  }

  /**
   * Loads a private hidden holdout fixture from secure storage bucket.
   */
  async loadPrivateHoldoutSuite(
    fixturePath: string,
    options?: LoadFixtureOptions
  ): Promise<LoadedBenchmarkSuite> {
    // 1. Path traversal guard
    if (!fixturePath || typeof fixturePath !== "string") {
      throw new Error("Fixture path must be a non-empty string.");
    }
    if (fixturePath.includes("..") || fixturePath.startsWith("/") || fixturePath.startsWith("\\")) {
      throw new Error("Path traversal detected in fixture path.");
    }

    // 2. Download from private Supabase Storage bucket
    const { data, error } = await this.storageClient.storage
      .from("private-benchmark-fixtures")
      .download(fixturePath);

    if (error || !data) {
      throw new Error(`Failed to load private holdout fixture: ${error?.message || "File not found"}`);
    }

    const textContent = await data.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(textContent);
    } catch {
      throw new Error("Private holdout fixture contains invalid JSON.");
    }

    const suite = parsed as BenchmarkSuite;
    const integrity = this.validateSuiteIntegrity(suite, options?.expectedSuiteHash);
    if (!integrity.valid) {
      throw new Error(`Private holdout suite integrity verification failed: ${integrity.reason}`);
    }

    return Object.freeze({
      suite: Object.freeze(suite),
      suiteHash: integrity.actualHash,
      isPrivateHoldout: true,
    });
  }

  /**
   * Validates in-memory synthetic fixture for development/unit testing.
   */
  loadSyntheticSuite(
    suite: BenchmarkSuite,
    options?: LoadFixtureOptions
  ): LoadedBenchmarkSuite {
    const integrity = this.validateSuiteIntegrity(suite, options?.expectedSuiteHash);
    if (!integrity.valid) {
      throw new Error(`Synthetic suite integrity verification failed: ${integrity.reason}`);
    }

    return Object.freeze({
      suite: Object.freeze(suite),
      suiteHash: integrity.actualHash,
      isPrivateHoldout: false,
    });
  }
}
