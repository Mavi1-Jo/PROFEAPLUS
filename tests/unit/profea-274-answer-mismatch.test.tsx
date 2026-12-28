// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";

vi.mock("@/app/actions/test-prep", () => ({ deleteTestPrepQuestion: vi.fn(), updateTestPrepQuestion: vi.fn() }));

import { hasAnswerMismatch } from "@/lib/test-prep-answer-check";
import { TestPrepQuestionCard } from "@/components/test-prep/test-prep-question-card";

// PROFEA-274: el docente ve un aviso cuando la respuesta correcta no coincide con ninguna alternativa.
const options = [
  { label: "A", text: "La célula animal" },
  { label: "B", text: "La célula vegetal" },
];
const aviso = /no coincide con ninguna alternativa/i;

describe("PROFEA-274 respuesta correcta frente a las alternativas", () => {
  afterEach(() => cleanup());

  it.each(["B", "b)", "B.", "(B)", "B) La célula vegetal", "Alternativa B", "La respuesta correcta es B", "la celula vegetal.", "A y B"])(
    "acepta «%s»",
    (answer) => expect(hasAnswerMismatch("alternatives", options, answer)).toBe(false)
  );

  it.each(["C", "La mitocondria", "Alternativa D", "", null])("marca «%s»", (answer) =>
    expect(hasAnswerMismatch("alternatives", options, answer)).toBe(true)
  );

  it("marca una pregunta de alternativas sin alternativas y no toca otros tipos", () => {
    expect(hasAnswerMismatch("alternatives", null, "A")).toBe(true);
    expect(hasAnswerMismatch("short_answer", null, "cualquier texto")).toBe(false);
  });

  it("entiende las alternativas guardadas como texto", () => {
    const texts = ["A. La célula animal", "B. La célula vegetal"];
    for (const answer of ["B", "La célula vegetal", "B. La célula vegetal"]) {
      expect(hasAnswerMismatch("alternatives", texts, answer)).toBe(false);
    }
    expect(hasAnswerMismatch("alternatives", texts, "C")).toBe(true);
  });

  const question = (correct_answer: string) =>
    ({
      id: "q1",
      question_number: 1,
      question_text: "¿Cuál tiene pared celular?",
      question_type: "alternatives",
      difficulty: "medium",
      points: 1,
      options,
      correct_answer,
    }) as unknown as React.ComponentProps<typeof TestPrepQuestionCard>["question"];

  it("la tarjeta muestra el aviso solo cuando no coincide", () => {
    render(<TestPrepQuestionCard question={question("C")} showAnswer />);
    expect(screen.getByRole("alert").textContent).toMatch(aviso);
    cleanup();
    render(<TestPrepQuestionCard question={question("B")} showAnswer />);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
