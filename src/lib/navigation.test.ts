import { mergeWithDefaults, DEFAULT_EXPANDED_GROUPS, NavigationGroupId } from "@/lib/navigation";

describe("mergeWithDefaults", () => {
  it("should return defaults when passed null", () => {
    const result = mergeWithDefaults(null);
    expect(result).toEqual(DEFAULT_EXPANDED_GROUPS);
    // ensure it's a new object, not a reference to the same default object
    expect(result).not.toBe(DEFAULT_EXPANDED_GROUPS);
  });

  it("should return defaults when passed an empty object", () => {
    const result = mergeWithDefaults({});
    expect(result).toEqual(DEFAULT_EXPANDED_GROUPS);
  });

  it("should merge provided valid boolean keys with defaults", () => {
    const partial: Partial<Record<NavigationGroupId, boolean>> = {
      cursos_estudiantes: false,
      comunicaciones: false,
    };
    const result = mergeWithDefaults(partial);

    expect(result).toEqual({
      ...DEFAULT_EXPANDED_GROUPS,
      cursos_estudiantes: false,
      comunicaciones: false,
    });
  });

  it("should ignore keys that are not valid NavigationGroupId", () => {
    const invalidPartial = {
      evaluaciones: false,
      invalid_key_1: true,
      invalid_key_2: false,
    } as unknown as Partial<Record<NavigationGroupId, boolean>>;

    const result = mergeWithDefaults(invalidPartial);

    expect(result).toEqual({
      ...DEFAULT_EXPANDED_GROUPS,
      evaluaciones: false,
    });
    expect(result).not.toHaveProperty("invalid_key_1");
    expect(result).not.toHaveProperty("invalid_key_2");
  });

  it("should ignore values that are not booleans for valid keys", () => {
    const invalidTypesPartial = {
      seguimiento: "true",
      materiales: null,
      configuracion: undefined,
      administracion: 1,
      evaluaciones: false, // only valid one
    } as unknown as Partial<Record<NavigationGroupId, boolean>>;

    const result = mergeWithDefaults(invalidTypesPartial);

    expect(result).toEqual({
      ...DEFAULT_EXPANDED_GROUPS,
      evaluaciones: false,
    });
  });

  it("should override all defaults if full object provided", () => {
    const fullOverride: Record<NavigationGroupId, boolean> = {
      cursos_estudiantes: false,
      evaluaciones: false,
      seguimiento: false,
      materiales: false,
      comunicaciones: false,
      configuracion: false,
      administracion: false,
    };

    const result = mergeWithDefaults(fullOverride);

    expect(result).toEqual(fullOverride);
  });
});
