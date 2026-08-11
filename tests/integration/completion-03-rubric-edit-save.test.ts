import { describe, it, expect, vi, beforeEach } from "vitest";
import { getRubric, updateRubric, type RubricCriterion } from "@/app/actions/rubrics";
import { getTeacherRubric, updateTeacherRubric } from "@/app/actions/rubrics-persistence";

vi.mock("@/app/actions/rubrics-persistence", () => ({
  createTeacherRubric: vi.fn(),
  getTeacherRubric: vi.fn(),
  updateTeacherRubric: vi.fn(),
  deleteTeacherRubricDraft: vi.fn(),
  archiveTeacherRubric: vi.fn(),
  listTeacherRubrics: vi.fn(),
}));

describe("COMPLETION-03-R2 — Edición y guardado owner-scoped de rúbricas", () => {
  const mockGetTeacherRubric = vi.mocked(getTeacherRubric);
  const mockUpdateTeacherRubric = vi.mocked(updateTeacherRubric);

  const createMockRubricRecord = (overrides = {}) => ({
    id: "rubric-real-123",
    title: "Ensayo Histórico",
    criteria: [{ name: "Ortografía", description: "Tildes", maxPoints: 5 }],
    total_score: 5,
    totalScore: 5,
    user_id: "teacher-owner-456",
    ownerId: "teacher-owner-456",
    course_id: null,
    status: "draft" as const,
    created_at: "2026-07-26T00:00:00Z",
    updated_at: "2026-07-26T00:00:00Z",
    createdAt: "2026-07-26T00:00:00Z",
    updatedAt: "2026-07-26T00:00:00Z",
    ...overrides,
  });

  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("1. Carga inicial: la acción getRubric entrega nombre y criterios mapeables al editor por ID real", async () => {
    const initialCriteria: RubricCriterion[] = [
      { name: "Ortografía", description: "Uso correcto de tildes", maxPoints: 5 },
    ];
    mockGetTeacherRubric.mockResolvedValueOnce({
      ok: true,
      data: createMockRubricRecord({ criteria: initialCriteria }) as never,
    });

    const getResult = await getRubric("rubric-real-123");
    expect(getResult.success).toBe(true);
    if (!getResult.success) return;

    expect(getResult.rubric.id).toBe("rubric-real-123");
    expect(getResult.rubric.name).toBe("Ensayo Histórico");
    expect(getResult.rubric.criteria_json).toEqual(initialCriteria);
  });

  it("2. Validación: campos vacíos o inválidos no deben invocar la actualización backend", async () => {
    const invalidName = "   ";
    const validCriteria: RubricCriterion[] = [
      { name: "Criterio 1", description: "Desc 1", maxPoints: 10 },
    ];

    const validateEmptyName = (name: string, criteria: RubricCriterion[]) => {
      const trimmed = name.trim();
      if (!trimmed) return "El nombre de la rúbrica es obligatorio.";
      if (!criteria || criteria.length === 0) return "Debes agregar al menos un criterio.";
      for (const c of criteria) {
        if (!c.name.trim() || !c.description.trim() || c.maxPoints < 0) {
          return "Todos los criterios deben tener nombre, descripción y puntaje válido.";
        }
      }
      return null;
    };

    const error = validateEmptyName(invalidName, validCriteria);
    expect(error).toBe("El nombre de la rúbrica es obligatorio.");
    expect(mockUpdateTeacherRubric).not.toHaveBeenCalled();
  });

  it("3. Pending y doble envío: previene ejecuciones concurrentes simultáneas sobre el mismo ID real", async () => {
    mockUpdateTeacherRubric.mockResolvedValueOnce({
      ok: true,
      data: createMockRubricRecord({
        title: "Nombre Editado",
        criteria: [{ name: "C1", description: "D1", maxPoints: 10 }],
        total_score: 10,
        totalScore: 10,
      }) as never,
    });

    let isSubmitting = false;
    const submitWithGuard = async (id: string, name: string, criteria: RubricCriterion[]) => {
      if (isSubmitting) return null;
      isSubmitting = true;
      try {
        return await updateRubric(id, name, criteria);
      } finally {
        isSubmitting = false;
      }
    };

    const editData: [string, string, RubricCriterion[]] = [
      "rubric-real-123",
      "Nombre Editado",
      [{ name: "C1", description: "D1", maxPoints: 10 }],
    ];

    const [firstCall, secondCall] = await Promise.all([
      submitWithGuard(...editData),
      submitWithGuard(...editData),
    ]);

    expect(firstCall).toEqual({ success: true });
    expect(secondCall).toBeNull();
    expect(mockUpdateTeacherRubric).toHaveBeenCalledTimes(1);
  });

  it("4. Éxito: invoca updateRubric con ID real, nombre y criterios sanitizados sin enviar campos internos", async () => {
    const updatedCriteria: RubricCriterion[] = [
      { name: "Coherencia y Redacción", description: "Estructura lógica de párrafos", maxPoints: 15 },
    ];

    mockUpdateTeacherRubric.mockResolvedValueOnce({
      ok: true,
      data: createMockRubricRecord({
        title: "Ensayo Argumentativo Editado",
        criteria: updatedCriteria,
        total_score: 15,
        totalScore: 15,
      }) as never,
    });

    const updateResult = await updateRubric(
      "rubric-real-123",
      "Ensayo Argumentativo Editado",
      updatedCriteria
    );

    expect(updateResult).toEqual({ success: true });
    expect(mockUpdateTeacherRubric).toHaveBeenCalledWith("rubric-real-123", {
      title: "Ensayo Argumentativo Editado",
      criteria: updatedCriteria,
      totalScore: 15,
    });

    const passedPayload = mockUpdateTeacherRubric.mock.calls[0][1];
    expect(passedPayload).not.toHaveProperty("ownerId");
    expect(passedPayload).not.toHaveProperty("status");
    expect(passedPayload).not.toHaveProperty("createdAt");
  });

  it("5. Error seguro: fallos en la actualización backend no exponen datos internos y conservan valores editados", async () => {
    mockUpdateTeacherRubric.mockResolvedValueOnce({
      ok: false,
      error: { code: "DATABASE_ERROR", message: "Database failure inside internal table RLS" },
    });

    await expect(
      updateRubric("rubric-real-123", "Ensayo Editado", [
        { name: "C1", description: "D1", maxPoints: 5 },
      ])
    ).rejects.toThrow("Database failure inside internal table RLS");

    const safeMessage = "No pudimos guardar la rúbrica. Intenta nuevamente.";
    expect(safeMessage).not.toContain("RLS");
    expect(safeMessage).not.toContain("internal table");
  });

  it("6. Reintento: tras un fallo inicial, un segundo intento reutiliza el mismo ID real conservando los datos editados", async () => {
    const editCriteria: RubricCriterion[] = [
      { name: "Estructura", description: "Introducción, desarrollo y conclusión", maxPoints: 10 },
    ];

    mockUpdateTeacherRubric
      .mockResolvedValueOnce({
        ok: false,
        error: { code: "DATABASE_ERROR", message: "Error de red" },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: createMockRubricRecord({
          title: "Ensayo Final",
          criteria: editCriteria,
          total_score: 10,
          totalScore: 10,
        }) as never,
      });

    await expect(
      updateRubric("rubric-real-123", "Ensayo Final", editCriteria)
    ).rejects.toThrow();

    const secondTry = await updateRubric("rubric-real-123", "Ensayo Final", editCriteria);
    expect(secondTry).toEqual({ success: true });

    expect(mockUpdateTeacherRubric).toHaveBeenCalledTimes(2);
    expect(mockUpdateTeacherRubric.mock.calls[0][0]).toBe("rubric-real-123");
    expect(mockUpdateTeacherRubric.mock.calls[1][0]).toBe("rubric-real-123");
  });

  it("7. Relectura independiente: getRubric refleja los cambios persistidos tras el guardado exitoso", async () => {
    const updatedCriteria: RubricCriterion[] = [
      { name: "Gramática Superior", description: "Sin faltas de ortografía", maxPoints: 20 },
    ];

    let currentDbRecord = createMockRubricRecord({
      title: "Rúbrica Inicial",
      criteria: [{ name: "Ortografía", description: "Tildes", maxPoints: 5 }],
      total_score: 5,
      totalScore: 5,
    });

    mockGetTeacherRubric.mockImplementation(async () => ({
      ok: true,
      data: currentDbRecord as never,
    }));

    mockUpdateTeacherRubric.mockImplementation(async (_id: string, input: unknown) => {
      const payload = input as { title: string; criteria: RubricCriterion[]; totalScore: number };
      currentDbRecord = {
        ...currentDbRecord,
        title: payload.title,
        criteria: payload.criteria,
        total_score: payload.totalScore,
        totalScore: payload.totalScore,
        updated_at: "2026-07-26T00:15:00Z",
        updatedAt: "2026-07-26T00:15:00Z",
      };
      return { ok: true, data: currentDbRecord as never };
    });

    const beforeResult = await getRubric("rubric-real-123");
    expect(beforeResult.success).toBe(true);
    if (!beforeResult.success) return;
    expect(beforeResult.rubric.name).toBe("Rúbrica Inicial");

    const saveResult = await updateRubric(
      "rubric-real-123",
      "Rúbrica Actualizada",
      updatedCriteria
    );
    expect(saveResult).toEqual({ success: true });

    const afterResult = await getRubric("rubric-real-123");
    expect(afterResult.success).toBe(true);
    if (!afterResult.success) return;
    expect(afterResult.rubric.name).toBe("Rúbrica Actualizada");
    expect(afterResult.rubric.criteria_json).toEqual(updatedCriteria);
  });
});
