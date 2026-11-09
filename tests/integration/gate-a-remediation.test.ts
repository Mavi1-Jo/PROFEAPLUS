import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client } from "pg";
import { createHash, randomBytes } from "crypto";
import fs from "fs";
import path from "path";
import {
  calculateArcopDeadlineCalendarDays,
  createChileARCOPPetition,
} from "@/lib/data-lifecycle/chile-law-21719-service";

describe("Gate A — Comprehensive Independent Audit Remediation Suite", () => {
  let adminClient: Client;
  const DB_URL = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

  // Test teacher user IDs
  const teacherA = "00000000-0000-0000-000a-000000000001";
  const teacherB = "00000000-0000-0000-000b-000000000002";
  const teacherDefault = "00000000-0000-0000-000d-000000000003";

  beforeAll(async () => {
    adminClient = new Client({ connectionString: DB_URL });
    await adminClient.connect();

    // Cleanup previous test rows if any
    await adminClient.query(`DELETE FROM public.guardian_consent_links WHERE user_id IN ($1, $2, $3)`, [teacherA, teacherB, teacherDefault]);
    await adminClient.query(`DELETE FROM public.google_classroom_imports WHERE user_id IN ($1, $2, $3)`, [teacherA, teacherB, teacherDefault]);
    await adminClient.query(`DELETE FROM public.data_subject_requests WHERE user_id IN ($1, $2, $3)`, [teacherA, teacherB, teacherDefault]);
    await adminClient.query(`DELETE FROM public.students WHERE user_id IN ($1, $2, $3)`, [teacherA, teacherB, teacherDefault]);
    await adminClient.query(`DELETE FROM public.courses WHERE user_id IN ($1, $2, $3)`, [teacherA, teacherB, teacherDefault]);
    await adminClient.query(`DELETE FROM auth.users WHERE id IN ($1, $2, $3)`, [teacherA, teacherB, teacherDefault]);

    // Insert test users into auth.users to satisfy foreign key constraints
    await adminClient.query(`
      INSERT INTO auth.users (id, email, aud, role)
      VALUES 
        ($1, 'gate_a.teacherA@profea.cl', 'authenticated', 'authenticated'),
        ($2, 'gate_a.teacherB@profea.cl', 'authenticated', 'authenticated'),
        ($3, 'gate_a.teacherDef@profea.cl', 'authenticated', 'authenticated')
      ON CONFLICT (id) DO NOTHING;
    `, [teacherA, teacherB, teacherDefault]);
  });

  afterAll(async () => {
    // Cleanup
    await adminClient.query(`DELETE FROM public.guardian_consent_links WHERE user_id IN ($1, $2, $3)`, [teacherA, teacherB, teacherDefault]);
    await adminClient.query(`DELETE FROM public.google_classroom_imports WHERE user_id IN ($1, $2, $3)`, [teacherA, teacherB, teacherDefault]);
    await adminClient.query(`DELETE FROM public.data_subject_requests WHERE user_id IN ($1, $2, $3)`, [teacherA, teacherB, teacherDefault]);
    await adminClient.query(`DELETE FROM public.students WHERE user_id IN ($1, $2, $3)`, [teacherA, teacherB, teacherDefault]);
    await adminClient.query(`DELETE FROM public.courses WHERE user_id IN ($1, $2, $3)`, [teacherA, teacherB, teacherDefault]);
    await adminClient.query(`DELETE FROM auth.users WHERE id IN ($1, $2, $3)`, [teacherA, teacherB, teacherDefault]);
    await adminClient.end();
  });

  // =========================================================================
  // FINDING A: GUARDIAN CONSENT FAIL-CLOSED CONTRACT
  // =========================================================================
  describe("Finding A: Guardian Consent Fail-Closed Contract", () => {
    it("confirms physical DB default for students.guardian_consent_status is 'PENDING'", async () => {
      const res = await adminClient.query(`
        SELECT column_name, column_default, is_nullable
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'students'
          AND column_name = 'guardian_consent_status'
      `);

      expect(res.rows).toHaveLength(1);
      const row = res.rows[0];
      expect(row.column_default).toMatch(/'PENDING'/);
      expect(row.column_default).not.toMatch(/'GRANTED'/);
    });

    it("inserts student with omitted consent status and verifies it defaults to PENDING in DB", async () => {
      // Create a test course
      const courseRes = await adminClient.query(
        `INSERT INTO public.courses (user_id, name, level) VALUES ($1, $2, $3) RETURNING id`,
        [teacherDefault, "Curso Test Consent Default", "Básica"]
      );
      const courseId = courseRes.rows[0].id;

      // Insert student without specifying guardian_consent_status
      const studentRes = await adminClient.query(
        `INSERT INTO public.students (user_id, course_id, first_name, last_name, guardian_name, guardian_phone)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, guardian_consent_status`,
        [teacherDefault, courseId, "Ignacio", "Prueba", "Papá Test", "+56911223344"]
      );

      expect(studentRes.rows).toHaveLength(1);
      expect(studentRes.rows[0].guardian_consent_status).toBe("PENDING");

      // Verify explicit values are preserved
      const grantedRes = await adminClient.query(
        `INSERT INTO public.students (user_id, course_id, first_name, guardian_consent_status)
         VALUES ($1, $2, $3, 'GRANTED') RETURNING guardian_consent_status`,
        [teacherDefault, courseId, "Granted Student"]
      );
      expect(grantedRes.rows[0].guardian_consent_status).toBe("GRANTED");

      const revokedRes = await adminClient.query(
        `INSERT INTO public.students (user_id, course_id, first_name, guardian_consent_status)
         VALUES ($1, $2, $3, 'REVOKED') RETURNING guardian_consent_status`,
        [teacherDefault, courseId, "Revoked Student"]
      );
      expect(revokedRes.rows[0].guardian_consent_status).toBe("REVOKED");
    });
  });

  // =========================================================================
  // FINDING B: ARCOP LEGAL & PRODUCT TRUTH
  // =========================================================================
  describe("Finding B: ARCOP Legal & Product Truth", () => {
    it("enforces statutory 30 calendar days deadline calculation in public RPC", async () => {
      const rawToken = randomBytes(32).toString("hex");
      const tokenHash = createHash("sha256").update(rawToken).digest("hex");

      const res = await adminClient.query(
        `SELECT * FROM public.profea_submit_arcop_request(
          $1, $2, $3, $4, $5, $6, NULL
        )`,
        [
          "docente.gate_a@colegio.cl",
          "Profesor Gate A",
          "DOCENTE",
          "SUPRESION",
          "Solicitud legítima para verificar cálculo de 30 días corridos bajo Ley 21.719.",
          tokenHash,
        ]
      );

      expect(res.rows).toHaveLength(1);
      const row = res.rows[0];
      const receivedAt = new Date(row.received_at);
      const deadlineAt = new Date(row.deadline_at);

      // Verify exact 30 calendar days difference (30 * 24 * 3600 * 1000 ms)
      const diffMs = deadlineAt.getTime() - receivedAt.getTime();
      const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
      expect(diffDays).toBe(30);

      // Verify record stored in data_subject_requests maps SUPRESION to CANCELACION compatibility
      const checkRes = await adminClient.query(
        `SELECT right_exercised, deadline_at, received_at FROM public.data_subject_requests WHERE id = $1`,
        [row.request_id]
      );
      expect(checkRes.rows[0].right_exercised).toBe("CANCELACION");
    });

    it("verifies service calculateArcopDeadlineCalendarDays computes exactly 30 calendar days", () => {
      const start = new Date("2026-09-24T12:00:00.000Z");
      const deadline = calculateArcopDeadlineCalendarDays(start, 30);
      const diffDays = Math.round((deadline.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
      expect(diffDays).toBe(30);

      const petition = createChileARCOPPetition({
        tenant_id: "ten-gate-a",
        requester_type: "APODERADO",
        requester_id: "apo-gate-a",
        right_exercised: "SUPRESION",
        received_at: start.toISOString(),
      });
      expect(petition.statutory_deadline_calendar_days).toBe(30);
    });

    it("verifies public privacy and ARCOP copy contains zero claims of 15 business days or 72h statutory", () => {
      const privacyPage = fs.readFileSync(
        path.resolve(process.cwd(), "src/app/privacidad/page.tsx"),
        "utf-8"
      );
      const arcopFormPage = fs.readFileSync(
        path.resolve(process.cwd(), "src/app/privacidad/solicitud-arcop/page.tsx"),
        "utf-8"
      );

      // No 15 business days
      expect(privacyPage).not.toMatch(/15 d[íi]as h[áa]biles/i);
      expect(arcopFormPage).not.toMatch(/15 d[íi]as h[áa]biles/i);

      // Statutory 30 calendar days present
      expect(privacyPage).toMatch(/30 d[íi]as corridos/i);
      expect(arcopFormPage).toMatch(/30 d[íi]as corridos/i);

      // Truthful Ley 21.719 effective date
      expect(privacyPage).toMatch(/1 de diciembre de 2026/i);
      expect(arcopFormPage).toMatch(/1 de diciembre de 2026/i);

      // Supresión preferred in user-visible copy
      expect(arcopFormPage).toContain("Supresión / Eliminación (Derecho al olvido)");

      // No 72h statutory claim
      expect(privacyPage).not.toMatch(/72 horas/i);
      expect(arcopFormPage).not.toMatch(/72 horas/i);
    });
  });

  // =========================================================================
  // FINDING C: PUBLIC ARCOP TRUST BOUNDARY
  // =========================================================================
  describe("Finding C: Public ARCOP Trust Boundary", () => {
    it("fails closed against anonymous caller supplying arbitrary victim UUID (must store NULL user_id)", async () => {
      const arbitraryVictimUuid = "00000000-0000-0000-0000-000000000001";
      const rawToken = randomBytes(32).toString("hex");
      const tokenHash = createHash("sha256").update(rawToken).digest("hex");

      // Anonymous client call passing arbitrary victim UUID in p_user_id
      const res = await adminClient.query(
        `SELECT * FROM public.profea_submit_arcop_request(
          $1, $2, $3, $4, $5, $6, $7
        )`,
        [
          "attacker@malicious.com",
          "Anonymous Attacker",
          "OTRO",
          "ACCESO",
          "Detalles intentando atribuir la solicitud al usuario víctima.",
          tokenHash,
          arbitraryVictimUuid,
        ]
      );

      expect(res.rows).toHaveLength(1);
      const reqId = res.rows[0].request_id;

      // Stored user_id MUST be NULL and MUST NOT equal arbitraryVictimUuid!
      const checkRes = await adminClient.query(
        `SELECT user_id FROM public.data_subject_requests WHERE id = $1`,
        [reqId]
      );
      expect(checkRes.rows[0].user_id).toBeNull();
      expect(checkRes.rows[0].user_id).not.toBe(arbitraryVictimUuid);
    });

    it("fails closed against authenticated caller B supplying victim Teacher A UUID (must store auth.uid)", async () => {
      const rawToken = randomBytes(32).toString("hex");
      const tokenHash = createHash("sha256").update(rawToken).digest("hex");

      // In a transaction, simulate authenticated session for Teacher B
      await adminClient.query("BEGIN");
      await adminClient.query("SET LOCAL ROLE authenticated");
      await adminClient.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [teacherB]);

      // Teacher B calls RPC supplying Teacher A's UUID as p_user_id
      // Under R5.3, direct authenticated execution is revoked (server-only boundary) -> permission denied
      let err: Error | null = null;
      let reqId: string | null = null;
      try {
        const res = await adminClient.query(
          `SELECT * FROM public.profea_submit_arcop_request(
            $1, $2, $3, $4, $5, $6, $7
          )`,
          [
            "teacher.b@colegio.cl",
            "Profesor B",
            "DOCENTE",
            "RECTIFICACION",
            "Detalles de rectificación con intento de suplantar UUID de A.",
            tokenHash,
            teacherA,
          ]
        );
        reqId = res.rows[0]?.request_id;
        await adminClient.query("COMMIT");
      } catch (e) {
        err = e as Error;
        await adminClient.query("ROLLBACK");
      }

      if (err) {
        expect(err.message.toLowerCase()).toMatch(/permission denied|denied/);
      } else {
        // Verify that stored user_id is Teacher B (auth.uid), NEVER Teacher A!
        const checkRes = await adminClient.query(
          `SELECT user_id FROM public.data_subject_requests WHERE id = $1`,
          [reqId]
        );
        expect(checkRes.rows[0].user_id).toBe(teacherB);
        expect(checkRes.rows[0].user_id).not.toBe(teacherA);
      }
    });
  });

  // =========================================================================
  // FINDING D: POST-S06 RELATIONAL TENANT FK SAFETY
  // =========================================================================
  describe("Finding D: Post-S06 Relational Tenant FK Safety", () => {
    let courseA: string;
    let courseB: string;
    let studentA: string;
    let studentB: string;

    beforeAll(async () => {
      // Create courses
      const cARes = await adminClient.query(
        `INSERT INTO public.courses (user_id, name, level) VALUES ($1, $2, $3) RETURNING id`,
        [teacherA, "Curso de Teacher A", "1° Básico"]
      );
      courseA = cARes.rows[0].id;

      const cBRes = await adminClient.query(
        `INSERT INTO public.courses (user_id, name, level) VALUES ($1, $2, $3) RETURNING id`,
        [teacherB, "Curso de Teacher B", "2° Básico"]
      );
      courseB = cBRes.rows[0].id;

      // Create students
      const sARes = await adminClient.query(
        `INSERT INTO public.students (user_id, course_id, first_name, last_name) VALUES ($1, $2, $3, $4) RETURNING id`,
        [teacherA, courseA, "Alumno A", "Familia A"]
      );
      studentA = sARes.rows[0].id;

      const sBRes = await adminClient.query(
        `INSERT INTO public.students (user_id, course_id, first_name, last_name) VALUES ($1, $2, $3, $4) RETURNING id`,
        [teacherB, courseB, "Alumno B", "Familia B"]
      );
      studentB = sBRes.rows[0].id;
    });

    it("blocks Teacher B from inserting guardian_consent_links referencing Student A", async () => {
      const tokenHash = createHash("sha256").update(randomBytes(32)).digest("hex");
      const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();

      // Teacher B authenticated session
      await adminClient.query("BEGIN");
      await adminClient.query("SET LOCAL ROLE authenticated");
      await adminClient.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [teacherB]);

      // Attempt to insert link for studentA (owned by Teacher A)
      await expect(
        adminClient.query(
          `INSERT INTO public.guardian_consent_links (user_id, student_id, token_hash, expires_at)
           VALUES ($1, $2, $3, $4)`,
          [teacherB, studentA, tokenHash, expiresAt]
        )
      ).rejects.toThrow(/violates row-level security policy/);

      await adminClient.query("ROLLBACK");
    });

    it("allows Teacher A to insert guardian_consent_links for Student A", async () => {
      const tokenHash = createHash("sha256").update(randomBytes(32)).digest("hex");
      const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();

      await adminClient.query("BEGIN");
      await adminClient.query("SET LOCAL ROLE authenticated");
      await adminClient.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [teacherA]);

      const res = await adminClient.query(
        `INSERT INTO public.guardian_consent_links (user_id, student_id, token_hash, expires_at)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [teacherA, studentA, tokenHash, expiresAt]
      );

      expect(res.rows).toHaveLength(1);
      await adminClient.query("COMMIT");
    });

    it("blocks Teacher B from updating guardian_consent_links to rebind to Student A", async () => {
      const tokenHash = createHash("sha256").update(randomBytes(32)).digest("hex");
      const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();

      // Teacher B creates legitimate link for own student B
      await adminClient.query("BEGIN");
      await adminClient.query("SET LOCAL ROLE authenticated");
      await adminClient.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [teacherB]);

      const insertRes = await adminClient.query(
        `INSERT INTO public.guardian_consent_links (user_id, student_id, token_hash, expires_at)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [teacherB, studentB, tokenHash, expiresAt]
      );
      const linkId = insertRes.rows[0].id;

      // Teacher B attempts to UPDATE student_id to studentA
      await expect(
        adminClient.query(
          `UPDATE public.guardian_consent_links SET student_id = $1 WHERE id = $2`,
          [studentA, linkId]
        )
      ).rejects.toThrow(/violates row-level security policy/);

      await adminClient.query("ROLLBACK");
    });

    it("blocks Teacher B from inserting google_classroom_imports referencing Course A", async () => {
      await adminClient.query("BEGIN");
      try {
        await adminClient.query("SET LOCAL ROLE authenticated");
        await adminClient.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [teacherB]);

        // Teacher B attempts to insert classroom import targeting courseA
        await expect(
          adminClient.query(
            `INSERT INTO public.google_classroom_imports (user_id, external_course_id, external_course_name, target_course_id)
             VALUES ($1, $2, $3, $4)`,
            [teacherB, "goog-course-123", "Import Name", courseA]
          )
        ).rejects.toThrow(/violates row-level security policy/);
      } finally {
        await adminClient.query("ROLLBACK");
      }
    });

    it("allows Teacher A to insert google_classroom_imports for Course A", async () => {
      await adminClient.query("BEGIN");
      try {
        await adminClient.query("SET LOCAL ROLE authenticated");
        await adminClient.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [teacherA]);

        const res = await adminClient.query(
          `INSERT INTO public.google_classroom_imports (user_id, external_course_id, external_course_name, target_course_id)
           VALUES ($1, $2, $3, $4) RETURNING id`,
          [teacherA, "goog-course-123", "Import Course A", courseA]
        );

        expect(res.rows).toHaveLength(1);
        await adminClient.query("COMMIT");
      } catch (err) {
        await adminClient.query("ROLLBACK");
        throw err;
      }
    });

    it("blocks Teacher B from updating google_classroom_imports to rebind to Course A", async () => {
      // Teacher B creates legitimate import for own course B
      await adminClient.query("BEGIN");
      try {
        await adminClient.query("SET LOCAL ROLE authenticated");
        await adminClient.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [teacherB]);

        const insertRes = await adminClient.query(
          `INSERT INTO public.google_classroom_imports (user_id, external_course_id, external_course_name, target_course_id)
           VALUES ($1, $2, $3, $4) RETURNING id`,
          [teacherB, "goog-course-456", "Import Course B", courseB]
        );
        const importId = insertRes.rows[0].id;

        // Teacher B attempts to UPDATE target_course_id to courseA
        await expect(
          adminClient.query(
            `UPDATE public.google_classroom_imports SET target_course_id = $1 WHERE id = $2`,
            [courseA, importId]
          )
        ).rejects.toThrow(/violates row-level security policy/);
      } finally {
        await adminClient.query("ROLLBACK");
      }
    });
  });
});
