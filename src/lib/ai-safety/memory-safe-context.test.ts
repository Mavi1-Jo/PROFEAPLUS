import { describe, it, expect } from "vitest";
import { buildMemoryAiSafeContext } from "./memory-safe-context";
import assert from "assert";


describe("memory safe context", () => {
  it("runs verification suite correctly", async () => {
console.log("Running memory-safe-context tests...");

let error: Error | null = null;
try {
  buildMemoryAiSafeContext({
    studentFirstName: "Juan",
    studentLastName: "Perez",
    studentId: "123-456",
    courseName: "Matematicas",
    studentNotes: "Juan tiene TDAH y sus padres están en proceso judicial.",
    history: { message: "Hola Juan Perez" },
    styleTone: "profesional"
  });
} catch (e) {
  error = e as Error;
}

assert(error !== null, "It should throw an error");
assert(error!.message.includes("Contenido sensible detectado") || error!.message.includes("datos"), "It should block because of sensitive words");

const { safePromptContext, alias } = buildMemoryAiSafeContext({
  studentFirstName: "Juan",
  studentLastName: "Perez",
  studentId: "123-456",
  courseName: "Matematicas",
  studentNotes: "Es un buen estudiante.",
  history: { message: "Juan Perez ha mejorado mucho." },
  styleTone: "profesional"
});

assert(!safePromptContext.includes("Juan"), "Real first name should be filtered");
assert(!safePromptContext.includes("Perez"), "Real last name should be filtered");
assert(safePromptContext.includes(alias), "Alias should be present");
assert(safePromptContext.includes("borrador para revisión docente"), "Must instruct teacher review");
assert(safePromptContext.includes("No diagnostiques"), "Must include safety instructions");

console.log("All memory-safe-context tests passed! ✅");

  });
});
