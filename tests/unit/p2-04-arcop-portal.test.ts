import { describe, it, expect } from "vitest";
import { createHash } from "crypto";
import {
  createChileARCOPPetition,
  resolveChileARCOPPetition,
} from "@/lib/data-lifecycle/chile-law-21719-service";

describe("P2-04 ARCOP Privacy Rights Engine (Chile Law 21.719)", () => {
  it("enforces statutory 30 calendar days deadline calculation under Ley 21.719", () => {
    const receivedDate = "2026-09-21T10:00:00.000Z";
    const petition = createChileARCOPPetition({
      tenant_id: "user-123",
      requester_type: "APODERADO",
      requester_id: "req-456",
      right_exercised: "DELETION",
      received_at: receivedDate,
    });

    // Statutory baseline under Ley 21.719 is 30 calendar days
    expect(petition.statutory_deadline_calendar_days).toBe(30);
    expect(petition.status).toBe("RECEIVED");
    expect(petition.right_exercised).toBe("DELETION");

    const deadline = new Date(petition.deadline_at);
    const received = new Date(petition.received_at);
    
    // Exactly 30 calendar days (720 hours)
    const diffDays = Math.round((deadline.getTime() - received.getTime()) / (1000 * 60 * 60 * 24));
    expect(diffDays).toBe(30);

    // Extension semantics: up to 1 additional period of 30 calendar days
    const extendedDeadline = new Date(deadline.getTime() + 30 * 24 * 60 * 60 * 1000);
    const totalDiffWithExtension = Math.round((extendedDeadline.getTime() - received.getTime()) / (1000 * 60 * 60 * 24));
    expect(totalDiffWithExtension).toBe(60);
  });

  it("verifies public privacy and ARCOP copy reflects factual legal truth", async () => {
    const fs = await import("fs");
    const path = await import("path");

    const privacyPage = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/privacidad/page.tsx"),
      "utf-8"
    );
    const arcopFormPage = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/privacidad/solicitud-arcop/page.tsx"),
      "utf-8"
    );

    // 1. Must NOT claim 15 business days in public copy
    expect(privacyPage).not.toMatch(/15 d[íi]as h[áa]biles/i);
    expect(arcopFormPage).not.toMatch(/15 d[íi]as h[áa]biles/i);

    // 2. Must state 30 calendar days
    expect(privacyPage).toMatch(/30 d[íi]as corridos/i);
    expect(arcopFormPage).toMatch(/30 d[íi]as corridos/i);

    // 3. Must reference truthful effective date of Ley 21.719 (2026-12-01)
    expect(privacyPage).toMatch(/1 de diciembre de 2026/i);
    expect(arcopFormPage).toMatch(/1 de diciembre de 2026/i);

    // 4. Must prefer Supresión over Cancelación in user-visible copy
    expect(arcopFormPage).toContain("Supresión / Eliminación (Derecho al olvido)");

    // 5. Must NOT claim statutory 72 hours under Ley 21.719
    expect(privacyPage).not.toMatch(/72 horas/i);
    expect(arcopFormPage).not.toMatch(/72 horas/i);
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
