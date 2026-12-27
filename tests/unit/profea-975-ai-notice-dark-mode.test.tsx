// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { SafeModeNotice } from "@/components/ai-safety/safe-mode-notice";

afterEach(cleanup);

describe("PROFEA-975: avisos de IA legibles en modo oscuro", () => {
  it.each(["green", "yellow", "red", "neutral"] as const)("la variante %s define fondo, borde, texto e icono oscuros", (variant) => {
    const { container } = render(<SafeModeNotice variant={variant} />);
    const box = container.firstElementChild!;
    expect(box.className).toMatch(/\bdark:bg-/);
    expect(box.className).toMatch(/\bdark:border-/);
    expect(box.className).toMatch(/\bdark:text-/);
    expect(box.querySelector("svg")!.getAttribute("class")).toMatch(/\bdark:text-/);
  });
});
