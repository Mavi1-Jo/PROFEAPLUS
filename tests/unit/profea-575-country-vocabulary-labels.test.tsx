// @vitest-environment jsdom
/**
 * PROFEA-575 — la pantalla de país muestra la terminología escolar con nombres que un
 * docente entiende, no con los nombres internos (GRADE_LEVEL, STUDENT_ID...).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("@/app/actions/country-pack", () => ({ updateTeacherCountryPack: vi.fn() }));

import { CountryPackSelector } from "@/components/country-pack/country-pack-selector";
import { COUNTRY_PACKS } from "@/lib/country-pack/country-pack-service";

afterEach(cleanup);

describe("PROFEA-575: terminología escolar sin nombres internos", () => {
  it.each(["CL", "MX", "CO", "PE", "AR"] as const)("%s", (code) => {
    const pack = COUNTRY_PACKS[code];
    const { container } = render(
      <CountryPackSelector
        initialActivePack={pack}
        initialConfirmed
        isAuthenticated
        availablePacks={[
          {
            countryCode: code,
            countryName: pack.metadata.country_name,
            defaultLocale: pack.metadata.default_locale,
            officialCurrency: pack.metadata.official_currency,
            status: pack.metadata.status,
            gradingScaleName: pack.grading.default_scale,
            minGrade: pack.grading.minimum_grade,
            passingGrade: pack.grading.passing_grade,
            maxGrade: pack.grading.maximum_grade,
            ministryName: pack.ministry.authority_name,
            vocabularySample: pack.vocabulary,
          },
        ]}
      />
    );

    expect(container.textContent).not.toMatch(/grade_level|head_teacher|academic_lead|student_id|guardian|school/i);
    expect(screen.getByText("Profesor a cargo")).toBeTruthy();
    expect(screen.getByText("Identificación del alumno")).toBeTruthy();
    expect(screen.getByText(pack.vocabulary.guardian)).toBeTruthy();
  });
});
