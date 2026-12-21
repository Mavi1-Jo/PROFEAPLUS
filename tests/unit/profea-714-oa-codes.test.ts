import { describe, expect, it } from "vitest";
import { CANONICAL_BASELINE_OAS } from "@/lib/curriculum/curriculum-engine-service";
import { extractOaCodes } from "@/lib/curriculum/oa-codes";

describe("PROFEA-714 codigos OA para la evaluacion", () => {
  it("usa los OA elegidos del catalogo", () => {
    expect(extractOaCodes([CANONICAL_BASELINE_OAS[0], CANONICAL_BASELINE_OAS[1]])).toEqual(["OA 01", "OA 05"]);
  });
  it("incluye codigos escritos a mano, normalizados y sin duplicados", () => {
    expect(extractOaCodes([CANONICAL_BASELINE_OAS[0]], "Trabajar oa 1, OA 07 y OA07")).toEqual(["OA 01", "OA 07"]);
  });
  it("ignora texto libre sin codigos y respeta el tope", () => {
    expect(extractOaCodes([], "fortalecer lectura")).toEqual([]);
    const many = Array.from({ length: 30 }, (_, i) => `OA ${i + 1}`).join(" ");
    expect(extractOaCodes([], many, 20)).toHaveLength(20);
  });
});
