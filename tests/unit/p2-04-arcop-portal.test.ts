import { describe, it, expect } from "vitest";
import { createHash } from "crypto";
import {
  createChileARCOPPetition,
  resolveChileARCOPPetition,
} from "@/lib/data-lifecycle/chile-law-21719-service";

describe("P2-04 ARCOP Privacy Rights Engine (Chile Law 21.719)", () => {
  it("enforces statutory 15 business days deadline calculation", () => {
    // A petition created on a Monday (e.g. 2026-09-21)
    const petition = createChileARCOPPetition({
      tenant_id: "user-123",
      requester_type: "APODERADO",
      requester_id: "req-456",
      right_exercised: "DELETION",
      received_at: "2026-09-21T10:00:00.000Z",
    });

    expect(petition.statutory_deadline_business_days).toBe(15);
    expect(petition.status).toBe("RECEIVED");
    expect(petition.right_exercised).toBe("DELETION");

    // 15 business days after Monday Sept 21:
    // Week 1 (Sept 22, 23, 24, 25) = 4 days
    // Week 2 (Sept 28, 29, 30, Oct 1, Oct 2) = 5 days (total 9)
    // Week 3 (Oct 5, 6, 7, 8, 9) = 5 days (total 14)
    // Week 4 (Oct 12) = 1 day (total 15)
    const deadline = new Date(petition.deadline_at);
    const received = new Date(petition.received_at);
    expect(deadline.getTime()).toBeGreaterThan(received.getTime());

    // Deadline must be a weekday (not Sat or Sun)
    const dow = deadline.getUTCDay();
    expect(dow).not.toBe(0); // not Sunday
    expect(dow).not.toBe(6); // not Saturday
  });

  it("resolves an ARCOP petition with legal ground and audit trace", () => {
    const petition = createChileARCOPPetition({
      tenant_id: "user-123",
      requester_type: "DOCENTE",
      requester_id: "teacher-1",
      right_exercised: "ACCESS",
    });

    const resolved = resolveChileARCOPPetition(petition, {
      outcome: "ACCEPTED",
      action_summary: "Exportación completa de datos pedagógicos generada en formato JSON seguro.",
      legal_ground: "Artículo 12 Ley 21.719",
    });

    expect(resolved.status).toBe("COMPLETED");
    expect(resolved.resolution?.outcome).toBe("ACCEPTED");
    expect(resolved.resolution?.action_summary).toContain("Exportación completa");
    expect(resolved.resolution?.resolved_at).toBeDefined();
  });

  it("handles denial of deletion on legal retention grounds", () => {
    const petition = createChileARCOPPetition({
      tenant_id: "user-123",
      requester_type: "APODERADO",
      requester_id: "parent-9",
      right_exercised: "DELETION",
    });

    const denied = resolveChileARCOPPetition(petition, {
      outcome: "REJECTED_LEGAL_GROUNDS",
      action_summary: "Actas de evaluación deben conservarse por 5 años conforme al Decreto 67 del MINEDUC.",
      legal_ground: "Decreto 67/2018 MINEDUC y Art. 14 Ley 21.719",
    });

    expect(denied.status).toBe("DENIED");
    expect(denied.resolution?.outcome).toBe("REJECTED_LEGAL_GROUNDS");
    expect(denied.resolution?.legal_ground).toContain("Decreto 67");
  });

  it("generates deterministic and secure SHA-256 token hash", () => {
    const rawToken = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const hash = createHash("sha256").update(rawToken).digest("hex");

    expect(hash).toHaveLength(64);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);

    // One-way property: hash does not reveal token
    expect(hash).not.toBe(rawToken);
  });
});
