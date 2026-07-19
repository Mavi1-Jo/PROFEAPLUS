process.env.GEMINI_API_KEY = "mock";
process.env.GOOGLE_API_KEY = "mock";
import { runGradingAgent, _gradingDeps } from "./grading";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

async function runTests() {
  console.log("Running runGradingAgent security rules tests...");
  let errorFound = false;

  let legalCalled = false;
  let clientCalled = false;

  // Mock dependencies
  _gradingDeps.requireCurrentLegalAcceptance = async () => {
    legalCalled = true;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { userId: "123", user: {} as any };
  };
  _gradingDeps.createClient = async () => {
    clientCalled = true;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { auth: { getUser: async () => ({ data: { user: { id: "123" } } }) } } as any;
  };
  _gradingDeps.assertWithinPlanLimit = async () => true;
  _gradingDeps.getGradingGraph = async () => ({
    getState: async () => ({ next: [], values: {} }),
    stream: async function* () { yield {}; }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any);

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
  assertEqual(legalCalled, true, "Should have called legal guard");
  assertEqual(clientCalled, true, "Should have called createClient after legal guard");
  console.log("runGradingAgent security rules tests passed! ✅");
}

runTests().catch((e) => {
  console.error(e);
  process.exit(1);
});
