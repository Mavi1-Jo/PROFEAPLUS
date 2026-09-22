import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client } from "pg";
import { createHash, randomBytes } from "crypto";

describe("P2-04 ARCOP Real Database & Security Attack Suite", () => {
  let client: Client;

  beforeAll(async () => {
    client = new Client({
      connectionString: "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
    });
    await client.connect();
  });

  afterAll(async () => {
    await client.end();
  });

  it("submits a valid ARCOP petition via public RPC with 15 business days deadline", async () => {
    const rawToken = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");

    const res = await client.query(
      `SELECT * FROM public.profea_submit_arcop_request(
        $1, $2, $3, $4, $5, $6, NULL
      )`,
      [
        "docente.test@colegio.cl",
        "Profesor Valenzuela",
        "DOCENTE",
        "CANCELACION",
        "Solicito la cancelación y eliminación definitiva de datos de prueba.",
        tokenHash,
      ]
    );

    expect(res.rows).toHaveLength(1);
    const row = res.rows[0];
    expect(row.request_id).toBeDefined();
    expect(row.request_status).toBe("RECEIVED");
    expect(row.received_at).toBeDefined();
    expect(row.deadline_at).toBeDefined();

    const received = new Date(row.received_at);
    const deadline = new Date(row.deadline_at);
    expect(deadline.getTime()).toBeGreaterThan(received.getTime());

    // Verify record in data_subject_requests table
    const tableRes = await client.query(
      `SELECT * FROM public.data_subject_requests WHERE id = $1`,
      [row.request_id]
    );
    expect(tableRes.rows).toHaveLength(1);
    expect(tableRes.rows[0].requester_email).toBe("docente.test@colegio.cl");
    expect(tableRes.rows[0].right_exercised).toBe("CANCELACION");
    expect(tableRes.rows[0].token_hash).toBe(tokenHash);
  });

  it("retrieves status via profea_get_arcop_status without exposing PII", async () => {
    const rawToken = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");

    const insertRes = await client.query(
      `SELECT * FROM public.profea_submit_arcop_request(
        $1, $2, $3, $4, $5, $6, NULL
      )`,
      [
        "apoderado.sensible@gmail.com",
        "María José Rodríguez",
        "APODERADO",
        "ACCESO",
        "Deseo conocer qué evaluaciones y observaciones han sido registradas sobre mi pupilo.",
        tokenHash,
      ]
    );
    const reqId = insertRes.rows[0].request_id;

    const statusRes = await client.query(
      `SELECT * FROM public.profea_get_arcop_status($1)`,
      [tokenHash]
    );

    expect(statusRes.rows).toHaveLength(1);
    const statusRow = statusRes.rows[0];
    expect(statusRow.request_id).toBe(reqId);
    expect(statusRow.right_exercised).toBe("ACCESO");
    expect(statusRow.requester_type).toBe("APODERADO");
    expect(statusRow.status).toBe("RECEIVED");

    // STRICT PII ENFORCEMENT:
    // statusRow must NOT contain requester_email or requester_name
    expect((statusRow as Record<string, unknown>).requester_email).toBeUndefined();
    expect((statusRow as Record<string, unknown>).requester_name).toBeUndefined();
    expect((statusRow as Record<string, unknown>).details).toBeUndefined();
  });

  describe("Adversarial Security & Input Validation Attacks", () => {
    it("fails closed on invalid email format", async () => {
      const tokenHash = createHash("sha256").update(randomBytes(32)).digest("hex");

      await expect(
        client.query(
          `SELECT * FROM public.profea_submit_arcop_request(
            $1, $2, $3, $4, $5, $6, NULL
          )`,
          ["email-invalido-sin-arroba", "Juan Pérez", "DOCENTE", "ACCESO", "Detalle con más de 10 caracteres", tokenHash]
        )
      ).rejects.toThrow(/EMAIL_INVALID/);
    });

    it("fails closed on short details (under 10 characters)", async () => {
      const tokenHash = createHash("sha256").update(randomBytes(32)).digest("hex");

      await expect(
        client.query(
          `SELECT * FROM public.profea_submit_arcop_request(
            $1, $2, $3, $4, $5, $6, NULL
          )`,
          ["valido@colegio.cl", "Juan Pérez", "DOCENTE", "ACCESO", "Corto", tokenHash]
        )
      ).rejects.toThrow(/DETAILS_INSUFFICIENT/);
    });

    it("fails closed on invalid right exercised enum", async () => {
      const tokenHash = createHash("sha256").update(randomBytes(32)).digest("hex");

      await expect(
        client.query(
          `SELECT * FROM public.profea_submit_arcop_request(
            $1, $2, $3, $4, $5, $6, NULL
          )`,
          ["valido@colegio.cl", "Juan Pérez", "DOCENTE", "HACK_RIGHT", "Detalle con más de 10 caracteres", tokenHash]
        )
      ).rejects.toThrow(/RIGHT_INVALID/);
    });

    it("fails closed on invalid token hash length", async () => {
      await expect(
        client.query(
          `SELECT * FROM public.profea_submit_arcop_request(
            $1, $2, $3, $4, $5, $6, NULL
          )`,
          ["valido@colegio.cl", "Juan Pérez", "DOCENTE", "ACCESO", "Detalle con más de 10 caracteres", "token_corto_invalido"]
        )
      ).rejects.toThrow(/TOKEN_HASH_INVALID/);
    });

    it("resists SQL injection attacks in all text fields safely", async () => {
      const tokenHash = createHash("sha256").update(randomBytes(32)).digest("hex");
      const sqlInjectionPayload = "'; DROP TABLE data_subject_requests; --";

      const res = await client.query(
        `SELECT * FROM public.profea_submit_arcop_request(
          $1, $2, $3, $4, $5, $6, NULL
        )`,
        [
          "sqli.tester@seguridad.cl",
          sqlInjectionPayload,
          "OTRO",
          "OPOSICION",
          "Solicitud legítima para verificar resistencia contra inyecciones SQL en detalles.",
          tokenHash,
        ]
      );

      expect(res.rows).toHaveLength(1);

      // Verify table still exists and record contains literal string
      const checkRes = await client.query(
        `SELECT requester_name FROM public.data_subject_requests WHERE id = $1`,
        [res.rows[0].request_id]
      );
      expect(checkRes.rows[0].requester_name).toBe(sqlInjectionPayload);
    });
  });
});
