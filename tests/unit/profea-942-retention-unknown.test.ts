import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/admin-access", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: vi.fn() }));

import { createServiceClient } from "@/lib/supabase/service";
import { getDataRetentionDryRun, runDataRetentionCleanup } from "@/app/actions/data-retention";

// PROFEA-942 (SEC-05): un fallo al contar, borrar o archivar no se informa como cero.
function use(failing: (table: string, severity: string | null) => boolean) {
  vi.mocked(createServiceClient).mockReturnValue({
    from(table: string) {
      let severity: string | null = null;
      const chain: Record<string, unknown> = {
        eq(column: string, value: string) {
          if (column === "severity") severity = value;
          return chain;
        },
        then(resolve: (v: unknown) => unknown) {
          return Promise.resolve(
            failing(table, severity) ? { count: null, error: { message: "fallo inducido" } } : { count: 0, error: null },
          ).then(resolve);
        },
      };
      for (const m of ["select", "delete", "update", "lt", "or"]) chain[m] = () => chain;
      return chain;
    },
  } as never);
}
const byTarget = (rows: { target: string; matchingRows: number | null }[]) =>
  Object.fromEntries(rows.map((r) => [r.target, r.matchingRows]));
const runs = [
  ["vista previa", () => getDataRetentionDryRun()],
  ["limpieza", () => runDataRetentionCleanup({ confirm: "RUN_RETENTION_CLEANUP" })],
] as const;

describe.each(runs)("PROFEA-942 retención (%s)", (_name, run) => {
  it("distingue resultado desconocido de cero real, destino por destino", async () => {
    use((table, severity) => table === "usage_events" || severity === "warning" || table === "quality_checks");
    expect(byTarget(await run())).toEqual({
      usage_events: null,
      system_events_info: 0,
      system_events_warning: null,
      system_events_error: 0,
      quality_checks_draft: null,
    });
  });
});
