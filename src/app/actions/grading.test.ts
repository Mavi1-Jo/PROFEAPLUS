process.env.GEMINI_API_KEY = "mock";
process.env.GOOGLE_API_KEY = "mock";
import { runGradingAgent } from "./grading";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

async function runTests() {
  console.log("Running runGradingAgent security rules tests...");
  let errorFound = false;

  const agentStream = runGradingAgent("test-thread", {
    title: "Test",
    studentResponse: "",
    files: [{ base64: "dummy", type: "application/pdf" }]
  });

  for await (const event of agentStream) {
    if (event.error) {
      errorFound = true;
      assertEqual(
        event.error.includes("La revisión de archivos estará disponible cuando podamos proteger automáticamente los datos"),
        true,
        "Should block file attachments"
      );
    }
  }

  assertEqual(errorFound, true, "Should have yielded an error for files");
  console.log("runGradingAgent security rules tests passed! ✅");
}

runTests().catch((e) => {
  console.error(e);
  process.exit(1);
});
