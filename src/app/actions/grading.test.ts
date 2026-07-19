/* eslint-disable */
// @ts-nocheck
import { runGradingAgent } from "./grading";

describe("runGradingAgent security rules", () => {
  it("should block file attachments due to lack of PII sanitation pipeline", async () => {
    const generator = runGradingAgent("test_thread", {
      title: "Test",
      studentResponse: "Texto",
      files: [{ base64: "dummy", type: "image/png" }]
    });

    const result = await generator.next();
    expect(result.value).toEqual({
      error: "La revisión de archivos estará disponible cuando podamos proteger automáticamente los datos personales contenidos en ellos. Por ahora, puedes pegar el texto de la respuesta."
    });
  });
});
