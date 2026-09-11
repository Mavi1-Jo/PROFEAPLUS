/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS
 * MP04: Bounded Health Snapshot Cache for Serverless Request Path
 */

import type { AiModelHealthStateRecord, HealthState } from "./types";

export interface CacheOptions {
  readonly ttlMs: number;
  readonly maxEntries: number;
}

const DEFAULT_CACHE_OPTIONS: CacheOptions = {
  ttlMs: 30000, // 30 seconds bounded staleness
  maxEntries: 500, // Max 500 health target entries in-memory
};

interface CacheEntry<T> {
  readonly value: T;
  readonly storedAt: number;
  readonly expiresAt: number;
}

export class HealthSnapshotCache {
  private readonly cache = new Map<string, CacheEntry<AiModelHealthStateRecord>>();
  private readonly options: CacheOptions;
  private lastKnownSnapshot: ReadonlyMap<string, AiModelHealthStateRecord> = new Map();
  private readonly inFlightFailedTargets = new Set<string>();

  constructor(options: Partial<CacheOptions> = {}) {
    this.options = { ...DEFAULT_CACHE_OPTIONS, ...options };
  }

  /**
   * Retrieves health record from cache if present and unexpired.
   */
  get(targetKey: string, now: number = Date.now()): AiModelHealthStateRecord | null {
    const entry = this.cache.get(targetKey);
    if (!entry) return null;

    if (entry.expiresAt <= now) {
      this.cache.delete(targetKey);
      return null;
    }

    return entry.value;
  }

  /**
   * Returns observable snapshot age in milliseconds.
   * Invariant: HEALTH_SNAPSHOT_AGE_OBSERVABLE = True
   */
  getSnapshotAgeMs(targetKey: string, now: number = Date.now()): number | null {
    const entry = this.cache.get(targetKey);
    if (!entry) return null;
    return Math.max(0, now - entry.storedAt);
  }

  /**
   * Immediately records that a target has failed within the active request.
   * Invariant: CURRENT_REQUEST_DOES_NOT_RETRY_TARGET_THAT_JUST_FAILED = True
   */
  recordCurrentRequestFailure(targetKey: string): void {
    this.inFlightFailedTargets.add(targetKey);
  }

  isTargetExcludedInCurrentRequest(targetKey: string): boolean {
    return this.inFlightFailedTargets.has(targetKey);
  }

  clearCurrentRequestFailures(): void {
    this.inFlightFailedTargets.clear();
  }

  /**
   * Stores a health record in cache with TTL and bounded eviction.
   */
  set(record: AiModelHealthStateRecord, now: number = Date.now()): void {
    if (this.cache.size >= this.options.maxEntries && !this.cache.has(record.targetKey)) {
      // Evict oldest entry (bounded cache invariant)
      const firstKey = this.cache.keys().next().value;
      if (firstKey) this.cache.delete(firstKey);
    }

    this.cache.set(record.targetKey, {
      value: record,
      storedAt: now,
      expiresAt: now + this.options.ttlMs,
    });

    // Update fallback snapshot
    const updated = new Map(this.lastKnownSnapshot);
    updated.set(record.targetKey, record);
    this.lastKnownSnapshot = updated;
  }

  /**
   * Bulk loads a snapshot into cache.
   */
  loadSnapshot(records: readonly AiModelHealthStateRecord[], now: number = Date.now()): void {
    const snapshotMap = new Map<string, AiModelHealthStateRecord>();
    for (const record of records) {
      this.set(record, now);
      snapshotMap.set(record.targetKey, record);
    }
    this.lastKnownSnapshot = snapshotMap;
  }

  /**
   * Returns the fallback last-known health snapshot when DB/control plane is unreachable.
   * Invariant: HEALTH_CONTROL_PLANE_OUTAGE_DOES_NOT_TRIGGER_MARKET_DISCOVERY = True
   */
  getLastKnownSnapshot(): ReadonlyMap<string, AiModelHealthStateRecord> {
    return this.lastKnownSnapshot;
  }

  /**
   * Fast evaluation of target state from cache or default HEALTHY.
   */
  getTargetHealthState(targetKey: string, now: number = Date.now()): HealthState {
    const cached = this.get(targetKey, now);
    if (cached) return cached.healthState;

    // Check last-known snapshot fallback
    const fallback = this.lastKnownSnapshot.get(targetKey);
    if (fallback) return fallback.healthState;

    return "HEALTHY";
  }

  /**
   * Clears the in-memory cache (for testing or immediate invalidation).
   */
  clear(): void {
    this.cache.clear();
  }

  get size(): number {
    return this.cache.size;
  }
}
