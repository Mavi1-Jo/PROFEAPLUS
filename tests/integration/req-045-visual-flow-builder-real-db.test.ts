/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFE A+ — REQ-045 Visual Flow Builder Real-DB Certification
 *
 * Demonstrates:
 * 1. Custom flow creation & DRAFT persistence in real Postgres
 * 2. Lossless visual layout roundtrip (_canvas_layout)
 * 3. Atomic versioning & update lifecycle
 * 4. Activation gate: valid executable flows enable successfully
 * 5. Activation blocker: incomplete / non-executable flows fail closed
 * 6. Multi-tenant RLS isolation: Teacher B cannot read or mutate Teacher A's custom flow
 * 7. Template-to-custom flow cloning & persistence
 */

import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import { randomUUID } from "node:crypto";
import {
  LEGAL_TERMS_VERSION,
  LEGAL_PRIVACY_VERSION,
  LEGAL_TEACHER_RESPONSIBILITY_VERSION,
} from "../../src/lib/legal/legal-versions";
import {
  saveCustomFlowDefinition,
  getCustomFlowDefinition,
  templateToCustomFlowGraph,
} from "../../src/lib/domains/automation/flow-builder-service";
import { FlowBuilderGraph } from "../../src/lib/domains/automation/flow-builder-types";
import { processOutboxEventRecord } from "../../src/lib/automation/engine/outbox-processor";
import { FLOW_TEMPLATE_REGISTRY } from "../../src/lib/automation/registries/flow-template-registry";


// PROFEA-36/39 (Owner, 28-12): hoy ningún evento está conectado al motor y nada se puede activar
// (ver tests/unit/engine-connection.test.ts). Esta prueba conserva intactas sus aserciones sobre el contrato
// de base de datos y la ejecución en el procesador, bajo la condición "los eventos ya están conectados".
vi.mock("@/lib/automation/engine/engine-connection", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/automation/engine/engine-connection")>()),
  isTriggerEngineConnected: () => true,
  // La espera de aprobación de flujos por evento se prueba en tests/unit/automation-approval-and-course.test.ts.
  isApprovalWaitMissing: () => false,
}));

const API_URL = "http://127.0.0.1:54321";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_A = "00000000-0000-4000-a045-000000000041";
const TEACHER_B = "00000000-0000-4000-a045-000000000042";

describe("REQ-045 — Visual Flow Builder Real-DB Certification", () => {
  const adminClient = createClient(API_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  let pgClient: PgClient;

  async function cleanupTestData() {
    await pgClient.query(`
      DELETE FROM automation_execution_steps
      WHERE execution_id IN (
        SELECT execution_id FROM automation_executions WHERE teacher_id IN ($1, $2)
      )
    `, [TEACHER_A, TEACHER_B]);
    await pgClient.query("DELETE FROM automation_executions WHERE teacher_id IN ($1, $2)", [
      TEACHER_A,
      TEACHER_B,
    ]);
    await pgClient.query("DELETE FROM teacher_tasks WHERE user_id IN ($1, $2)", [
      TEACHER_A,
      TEACHER_B,
    ]);
    await pgClient.query("DELETE FROM alerts WHERE user_id IN ($1, $2)", [
      TEACHER_A,
      TEACHER_B,
    ]);
    await pgClient.query(
      "UPDATE automation_definitions SET status = 'DRAFT', current_version_id = NULL WHERE teacher_id IN ($1, $2)",
      [TEACHER_A, TEACHER_B]
    );
    await pgClient.query("DELETE FROM automation_definition_versions WHERE created_by IN ($1, $2)", [
      TEACHER_A,
      TEACHER_B,
    ]);
    await pgClient.query("DELETE FROM automation_definitions WHERE teacher_id IN ($1, $2)", [
      TEACHER_A,
      TEACHER_B,
    ]);
  }

  beforeAll(async () => {
    pgClient = new PgClient({ connectionString: DB_URL });
    await pgClient.connect();

    const legalMeta = {
      termsAccepted: true,
      termsVersion: LEGAL_TERMS_VERSION,
      privacyAccepted: true,
      privacyVersion: LEGAL_PRIVACY_VERSION,
      teacherResponsibilityAccepted: true,
      teacherResponsibilityVersion: LEGAL_TEACHER_RESPONSIBILITY_VERSION,
    };

    // Provision test teachers
    for (const [id, email] of [
      [TEACHER_A, "teacher_flow_a@example.test"],
      [TEACHER_B, "teacher_flow_b@example.test"],
    ]) {
      await adminClient.auth.admin.deleteUser(id).catch(() => null);
      await adminClient.auth.admin.createUser({
        id,
        email,
        password: "Password123!",
        email_confirm: true,
        user_metadata: legalMeta,
      });

      await pgClient.query(
        `INSERT INTO user_entitlements (user_id, plan_key, status, is_admin_override, created_at, updated_at)
         VALUES ($1, 'profea_plus', 'active', false, NOW(), NOW())
         ON CONFLICT (user_id) DO UPDATE SET plan_key = 'profea_plus', status = 'active'`,
        [id]
      );
    }

    await cleanupTestData();
  });

  afterAll(async () => {
    await cleanupTestData();
    await pgClient.end();
  });

  const sampleExecutableGraph: FlowBuilderGraph = {
    name: "Alerta de Entrega Pendiente",
    description: "Genera una tarea y borrador cuando una tarea vence.",
    approvalPreference: "ALWAYS_HUMAN_APPROVAL",
    nodes: [
      {
        id: "node-trigger-1",
        type: "trigger",
        title: "Evaluación calificada",
        stepOrder: 1,
        position: { x: 250, y: 50 },
        data: {
          kind: "trigger",
          triggerType: "DOMAIN_EVENT",
          eventType: "assessment.graded",
          teacherFriendlyLabel: "Cuando se califica una evaluación",
        },
      },
      {
        id: "node-cond-1",
        type: "condition",
        title: "Días de retraso > 3",
        stepOrder: 2,
        position: { x: 250, y: 180 },
        data: {
          kind: "condition",
          fieldRef: "event.score_percentage",
          operator: "less_than",
          value: 50,
          teacherFriendlyLabel: "Nota < 50%",
        },
      },
      {
        id: "node-act-1",
        type: "action",
        title: "Crear tarea de refuerzo",
        stepOrder: 3,
        position: { x: 250, y: 310 },
        data: {
          kind: "action",
          actionType: "task.create_teacher_task",
          actionVersion: "1.0.0",
          inputMapping: { task_text: "Contactar apoderado por tareas pendientes" },
          approvalPreference: "ALWAYS_HUMAN_APPROVAL",
          teacherFriendlyLabel: "Crear tarea de contacto",
        },
      },
    ],
    edges: [
      { id: "e1", source: "node-trigger-1", target: "node-cond-1" },
      { id: "e2", source: "node-cond-1", target: "node-act-1" },
    ],
  };

  it("1. Persists a custom flow graph as DRAFT with lossless _canvas_layout", async () => {
    const result = await saveCustomFlowDefinition(
      adminClient,
      TEACHER_A,
      {
        name: sampleExecutableGraph.name,
        description: sampleExecutableGraph.description,
        graph: sampleExecutableGraph,
      },
      "DRAFT"
    );

    expect(result.definitionId).toBeDefined();
    expect(result.versionId).toBeDefined();
    expect(result.status).toBe("DRAFT");

    // Verify row in automation_definitions
    const defRes = await pgClient.query(
      "SELECT id, name, status, teacher_id, current_version_id FROM automation_definitions WHERE id = $1",
      [result.definitionId]
    );
    expect(defRes.rows).toHaveLength(1);
    expect(defRes.rows[0].status).toBe("DRAFT");
    expect(defRes.rows[0].teacher_id).toBe(TEACHER_A);
    expect(defRes.rows[0].current_version_id).toBe(result.versionId);

    // Verify row in automation_definition_versions
    const verRes = await pgClient.query(
      "SELECT version_number, trigger, condition_tree, action_steps, canvas_layout FROM automation_definition_versions WHERE id = $1",
      [result.versionId]
    );
    expect(verRes.rows).toHaveLength(1);
    expect(verRes.rows[0].version_number).toBe(1);
    expect(verRes.rows[0].canvas_layout).toBeDefined();
    expect(verRes.rows[0].canvas_layout.nodes).toHaveLength(3);
  });

  it("2. Reconstructs the exact FlowBuilderGraph on load", async () => {
    // First save a flow
    const saved = await saveCustomFlowDefinition(
      adminClient,
      TEACHER_A,
      {
        name: "Flujo para Lectura",
        description: "Prueba de recarga de grafo",
        graph: sampleExecutableGraph,
      },
      "DRAFT"
    );

    // Load back
    const loaded = await getCustomFlowDefinition(adminClient, TEACHER_A, saved.definitionId);
    expect(loaded.definitionId).toBe(saved.definitionId);
    expect(loaded.name).toBe("Flujo para Lectura");
    expect(loaded.status).toBe("DRAFT");
    expect(loaded.graph.nodes).toHaveLength(3);
    expect(loaded.graph.edges).toHaveLength(2);
    expect(loaded.graph.nodes[0].position.x).toBe(250);
  });

  it("3. Incrementally updates an existing flow creating a new version", async () => {
    const saved = await saveCustomFlowDefinition(
      adminClient,
      TEACHER_A,
      {
        name: "Flujo Editable v1",
        description: "Versión 1",
        graph: sampleExecutableGraph,
      },
      "DRAFT"
    );

    // Update with modified name and graph
    const updatedGraph: FlowBuilderGraph = {
      ...sampleExecutableGraph,
      name: "Flujo Editable v2",
    };

    const updated = await saveCustomFlowDefinition(
      adminClient,
      TEACHER_A,
      {
        definitionId: saved.definitionId,
        name: updatedGraph.name,
        description: "Versión 2 modificada",
        graph: updatedGraph,
      },
      "DRAFT"
    );

    expect(updated.definitionId).toBe(saved.definitionId);
    expect(updated.versionId).not.toBe(saved.versionId);

    // Verify 2 versions in DB
    const verRes = await pgClient.query(
      "SELECT version_number FROM automation_definition_versions WHERE definition_id = $1 ORDER BY version_number ASC",
      [saved.definitionId]
    );
    expect(verRes.rows).toHaveLength(2);
    expect(verRes.rows[0].version_number).toBe(1);
    expect(verRes.rows[1].version_number).toBe(2);
  });

  it("4. Activates an executable flow (status = ENABLED)", async () => {
    const saved = await saveCustomFlowDefinition(
      adminClient,
      TEACHER_A,
      {
        name: "Flujo Listo para Activar",
        description: "Completamente ejecutable",
        graph: sampleExecutableGraph,
      },
      "DRAFT"
    );

    const activated = await saveCustomFlowDefinition(
      adminClient,
      TEACHER_A,
      {
        definitionId: saved.definitionId,
        name: "Flujo Listo para Activar",
        graph: sampleExecutableGraph,
      },
      "ENABLED"
    );

    expect(activated.status).toBe("ENABLED");

    const checkRes = await pgClient.query(
      "SELECT status FROM automation_definitions WHERE id = $1",
      [saved.definitionId]
    );
    expect(checkRes.rows[0].status).toBe("ENABLED");
  });

  it("5. Blocks activation of invalid/incomplete flow with ACTIVATION_BLOCKED", async () => {
    const invalidGraph: FlowBuilderGraph = {
      ...sampleExecutableGraph,
      name: "Flujo Inválido",
      nodes: [
        sampleExecutableGraph.nodes[0], // Trigger only, no actions
      ],
      edges: [],
    };

    await expect(
      saveCustomFlowDefinition(
        adminClient,
        TEACHER_A,
        {
          name: "Flujo Inválido",
          graph: invalidGraph,
        },
        "ENABLED"
      )
    ).rejects.toThrow("No es posible activar este flujo");
  });

  it("6. Strictly enforces multi-tenant RLS isolation between teachers", async () => {
    // Teacher A creates a flow
    const flowA = await saveCustomFlowDefinition(
      adminClient,
      TEACHER_A,
      {
        name: "Flujo Privado de Docente A",
        graph: sampleExecutableGraph,
      },
      "DRAFT"
    );

    // Teacher B tries to read Teacher A's flow -> fails
    await expect(
      getCustomFlowDefinition(adminClient, TEACHER_B, flowA.definitionId)
    ).rejects.toThrow("no existe o no tienes permiso");

    // Teacher B tries to mutate Teacher A's flow -> fails
    await expect(
      saveCustomFlowDefinition(
        adminClient,
        TEACHER_B,
        {
          definitionId: flowA.definitionId,
          name: "Flujo Hackeado",
          graph: sampleExecutableGraph,
        },
        "DRAFT"
      )
    ).rejects.toThrow("no existe o no tienes permiso");
  });

  it("7. Converts template MF04 into custom flow and saves to real-DB", async () => {
    const customGraph = templateToCustomFlowGraph("MF04");
    expect(customGraph).toBeDefined();

    const saved = await saveCustomFlowDefinition(
      adminClient,
      TEACHER_A,
      {
        name: customGraph.name,
        description: customGraph.description,
        graph: customGraph,
      },
      "DRAFT"
    );

    expect(saved.definitionId).toBeDefined();
    expect(saved.status).toBe("DRAFT");

    // Verify it is stored as a custom definition (template_id is null on the custom version)
    const verRes = await pgClient.query(
      "SELECT template_id FROM automation_definition_versions WHERE id = $1",
      [saved.versionId]
    );
    expect(verRes.rows[0].template_id).toBeNull();
  });

  it("8. PROVES REAL RUNTIME EXECUTION: custom flow created via Builder contracts executes deterministically in outbox-processor", async () => {
    // 1. Create custom flow using builder contracts:
    // Trigger: assessment.graded
    // Condition: score_percentage < 60
    // Action: task.create_teacher_task
    const customRuntimeGraph: FlowBuilderGraph = {
      name: "Flujo Personalizado de Acompañamiento",
      description: "Genera tarea docente cuando una nota es menor al 60%",
      approvalPreference: "ALWAYS_HUMAN_APPROVAL",
      nodes: [
        {
          id: "node-trig-runtime",
          type: "trigger",
          title: "Evaluación Calificada",
          description: "assessment.graded",
          stepOrder: 0,
          position: { x: 50, y: 150 },
          data: {
            kind: "trigger",
            triggerType: "DOMAIN_EVENT",
            eventType: "assessment.graded",
          },
        },
        {
          id: "node-cond-runtime",
          type: "condition",
          title: "Bajo Rendimiento",
          description: "score_percentage < 60",
          stepOrder: 1,
          position: { x: 250, y: 150 },
          data: {
            kind: "condition",
            fieldRef: "event.score_percentage",
            operator: "less_than",
            value: 60,
          },
        },
        {
          id: "node-act-runtime",
          type: "action",
          title: "Crear Tarea Docente",
          description: "task.create_teacher_task",
          stepOrder: 2,
          position: { x: 450, y: 150 },
          data: {
            kind: "action",
            actionType: "task.create_teacher_task",
            actionVersion: "1.0.0",
            approvalPreference: "ALWAYS_HUMAN_APPROVAL",
            inputMapping: {
              task_text: "Revisar plan de refuerzo para estudiante con puntaje inferior al 60%",
            },
          },
        },
      ],
      edges: [
        { id: "e1-rt", source: "node-trig-runtime", target: "node-cond-runtime" },
        { id: "e2-rt", source: "node-cond-runtime", target: "node-act-runtime" },
      ],
    };

    // 2. Persist and activate via saveCustomFlowDefinition with status 'ENABLED'
    const saved = await saveCustomFlowDefinition(
      adminClient,
      TEACHER_A,
      {
        name: customRuntimeGraph.name,
        description: customRuntimeGraph.description,
        graph: customRuntimeGraph,
      },
      "ENABLED"
    );

    expect(saved.definitionId).toBeDefined();
    expect(saved.status).toBe("ENABLED");

    // Clean any prior tasks for Teacher A to ensure pristine audit
    await pgClient.query("DELETE FROM teacher_tasks WHERE user_id = $1", [TEACHER_A]);

    // 3. Emit matching outbox event with score = 45% (condition passes: 45 < 60)
    const eventId = randomUUID();
    const eventPayload = {
      event_id: eventId,
      event_type: "assessment.graded",
      teacher_id: TEACHER_A,
      correlation_id: `corr-${eventId}`,
      minimal_facts: {
        score_percentage: 45.0,
        score: 18,
        approved_score: 18,
        max_score: 40,
        status: "approved",
      },
      reference_ids: {
        grading_record_id: `rec-${eventId}`,
        student_id: `stu-${eventId}`,
      },
    };

    // 4. Process event with outbox-processor against real DB client
    const processResult = await processOutboxEventRecord(adminClient, eventPayload);

    // 5. Verify engine matched the custom definition and committed successfully
    expect(processResult.matchedDefinitions).toBeGreaterThanOrEqual(1);
    const customExec = processResult.executions.find(
      (e) => e.definitionId === saved.definitionId
    );
    expect(customExec).toBeDefined();
    expect(customExec?.status).toBe("COMPLETED");

    // 6. Verify safe side-effect in real DB: teacher task created under TEACHER_A ownership
    const taskRes = await pgClient.query(
      "SELECT * FROM teacher_tasks WHERE user_id = $1 AND title LIKE $2",
      [TEACHER_A, "%inferior al 60%%"]
    );
    expect(taskRes.rows.length).toBe(1);
    expect(taskRes.rows[0].priority).toBe("medium");
    expect(taskRes.rows[0].status).toBe("open");

    // 7. Verify audit receipts in real DB
    const stepReceiptRes = await pgClient.query(
      "SELECT * FROM automation_execution_steps WHERE execution_id = $1",
      [customExec?.executionId]
    );
    expect(stepReceiptRes.rows.length).toBe(1);
    expect(stepReceiptRes.rows[0].status).toBe("COMPLETED");
    expect(stepReceiptRes.rows[0].action_type).toBe("task.create_teacher_task");
    expect(stepReceiptRes.rows[0].receipt_payload).toBeDefined();

    // 8. Prove condition evaluator works negatively: score = 85% (85 < 60 is FALSE -> SKIPPED)
    const highEventId = randomUUID();
    const highEventPayload = {
      event_id: highEventId,
      event_type: "assessment.graded",
      teacher_id: TEACHER_A,
      correlation_id: `corr-${highEventId}`,
      minimal_facts: {
        score_percentage: 85.0,
        score: 34,
        approved_score: 34,
        max_score: 40,
        status: "approved",
      },
      reference_ids: {
        grading_record_id: `rec-${highEventId}`,
      },
    };

    const highResult = await processOutboxEventRecord(adminClient, highEventPayload);
    const highExec = highResult.executions.find(
      (e) => e.definitionId === saved.definitionId
    );
    expect(highExec).toBeDefined();
    expect(highExec?.status).toBe("SKIPPED");
  });

  it("9. Exhaustively clones all 29 catalog templates into valid FlowBuilderGraph instances", () => {
    const templateIds = Object.keys(FLOW_TEMPLATE_REGISTRY);
    expect(templateIds.length).toBe(29);

    let mfCloned = 0;
    let rfCloned = 0;
    let heroCloned = 0;

    for (const tId of templateIds) {
      if (tId.startsWith("MF")) mfCloned++;
      else if (tId.startsWith("RF")) rfCloned++;
      else if (tId.startsWith("HERO")) heroCloned++;

      const graph = templateToCustomFlowGraph(tId);
      expect(graph).toBeDefined();
      expect(graph.name).toBeTruthy();
      expect(graph.nodes.length).toBeGreaterThanOrEqual(2); // At least 1 trigger + 1 action
      expect(graph.edges.length).toBeGreaterThanOrEqual(1);

      // Verify node integrity
      const triggerNode = graph.nodes.find((n) => n.type === "trigger");
      expect(triggerNode).toBeDefined();
      expect(triggerNode?.data.kind).toBe("trigger");

      const actionNodes = graph.nodes.filter((n) => n.type === "action");
      expect(actionNodes.length).toBeGreaterThanOrEqual(1);
      for (const aNode of actionNodes) {
        expect(aNode.data.kind).toBe("action");
      }
    }

    expect(mfCloned).toBe(12);
    expect(rfCloned).toBe(14);
    expect(heroCloned).toBe(3);
    expect(mfCloned + rfCloned + heroCloned).toBe(29);
  });
});
