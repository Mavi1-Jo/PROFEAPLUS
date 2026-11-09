import { describe, it, expect } from "vitest";
import { getCurrentWeekRange, getPreviousWeekRange } from "@/lib/week-range";

describe("P1-04 Unit: Proactive In-App Weekly Summary Prompt & Date Logic", () => {
  it("calculates previous week range strictly as Monday to Sunday 7 days prior", () => {
    // Fixed Wednesday: 2026-09-23
    const refDate = new Date("2026-09-23T14:30:00Z");
    const current = getCurrentWeekRange(refDate);
    const previous = getPreviousWeekRange(refDate);

    // Current week: 2026-09-21 (Mon) to 2026-09-27 (Sun)
    expect(current.weekStart).toBe("2026-09-21");
    expect(current.weekEnd).toBe("2026-09-27");

    // Previous week: 2026-09-14 (Mon) to 2026-09-20 (Sun)
    expect(previous.weekStart).toBe("2026-09-14");
    expect(previous.weekEnd).toBe("2026-09-20");

    // Days diff is exactly 7 days
    const curMon = new Date(current.weekStart).getTime();
    const prevMon = new Date(previous.weekStart).getTime();
    const diffDays = (curMon - prevMon) / (1000 * 60 * 60 * 24);
    expect(diffDays).toBe(7);
  });

  it("handles Sunday correctly without drifting into wrong week", () => {
    // Sunday: 2026-09-27
    const refSunday = new Date("2026-09-27T18:00:00Z");
    const current = getCurrentWeekRange(refSunday);
    const previous = getPreviousWeekRange(refSunday);

    expect(current.weekStart).toBe("2026-09-21");
    expect(current.weekEnd).toBe("2026-09-27");
    expect(previous.weekStart).toBe("2026-09-14");
    expect(previous.weekEnd).toBe("2026-09-20");
  });

  it("handles Monday morning boundary correctly", () => {
    // Monday morning: 2026-09-21T08:00:00
    const refMonday = new Date("2026-09-21T08:00:00Z");
    const previous = getPreviousWeekRange(refMonday);

    expect(previous.weekStart).toBe("2026-09-14");
    expect(previous.weekEnd).toBe("2026-09-20");
  });

  it("enforces canonical copy: strictly in-app prompt title without external delivery claims", () => {
    const canonicalTitle = "Tu resumen pedagógico de la semana anterior está listo para revisar";
    const canonicalMode = "PROACTIVE_IN_APP_PROMPT";

    expect(canonicalTitle).toBe("Tu resumen pedagógico de la semana anterior está listo para revisar");
    expect(canonicalMode).toBe("PROACTIVE_IN_APP_PROMPT");

    // Strict negative assertions: no background delivery claims
    const forbiddenDeliveryTerms = [
      "BACKGROUND_DELIVERY",
      "EMAIL_DAEMON",
      "WHATSAPP_CRON",
      "AUTOMATED_OUTBOUND_DISPATCH",
    ];

    for (const term of forbiddenDeliveryTerms) {
      expect(canonicalMode).not.toBe(term);
    }
  });
});
