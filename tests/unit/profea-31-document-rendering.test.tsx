// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { Paragraph, Table } from "docx";
import { DocumentMarkdown } from "@/components/ui/document-markdown";
import { markdownToDocxParagraphs } from "@/lib/export/document-export";
import { splitMarkdownTables } from "@/lib/text/markdown-tables";

const ACTA = [
  "# Acta de Reunión",
  "",
  "**Curso/Nivel:** 6° Básico  ",
  "**Fecha:** 15 de marzo",
  "",
  "---",
  "",
  "| Tarea | Responsable |",
  "| :--- | :--- |",
  "| **Calendario** | Jefatura de 6° A |",
].join("\n");

describe("PROFEA-31 — el documento generado se lee sin símbolos de Markdown", () => {
  it("en pantalla muestra título, negritas y tabla", () => {
    const { container } = render(<DocumentMarkdown content={ACTA} />);
    expect(container.querySelector("h1")?.textContent).toBe("Acta de Reunión");
    expect(container.querySelectorAll("table tbody tr")).toHaveLength(1);
    expect(container.querySelector("td strong")?.textContent).toBe("Calendario");
    expect(container.textContent).not.toMatch(/\*\*|\||# /);
  });

  it("conserva los saltos de línea de un texto escrito a mano", () => {
    const { container } = render(<DocumentMarkdown content={"Primera línea\nSegunda línea"} />);
    const p = container.querySelector("p");
    expect(p?.textContent).toBe("Primera línea\nSegunda línea");
    expect(p?.className).toContain("whitespace-pre-line");
  });

  it("en DOCX la tabla es una tabla y no filas de texto", () => {
    const blocks = markdownToDocxParagraphs(ACTA);
    expect(blocks.filter((b) => b instanceof Table)).toHaveLength(1);
    expect(blocks.filter((b) => b instanceof Paragraph).length).toBeGreaterThan(0);
  });

  it("una línea con barra suelta no se toma como tabla", () => {
    expect(splitMarkdownTables("| solo una línea")).toEqual([{ type: "text", text: "| solo una línea" }]);
  });
});
