import { execSync } from "child_process";
import path from "path";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

function assertContains(actual: string, expected: string, message: string) {
  if (!actual.includes(expected)) {
    throw new Error(`TEST FAILED: ${message} | Expected to contain: ${expected}, Actual: ${actual}`);
  }
}

function assertNotContains(actual: string, expected: string, message: string) {
  if (actual.includes(expected)) {
    throw new Error(`TEST FAILED: ${message} | Expected NOT to contain: ${expected}, Actual: ${actual}`);
  }
}

const scriptPath = path.join(__dirname, "gemini-manual-smoke.ts");

const runScript = (args: string[]) => {
  try {
    const output = execSync(`npx tsx ${scriptPath} ${args.join(" ")}`, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
    return { status: 0, output, stderr: "" };
  } catch (error: unknown) {
    const e = error as { status?: number; stdout?: Buffer | string; stderr?: Buffer | string };
    return { status: e.status ?? 1, output: e.stdout ? e.stdout.toString() : "", stderr: e.stderr ? e.stderr.toString() : "" };
  }
};

console.log("Running gemini-manual-smoke tests...");

try {
  // 1
  let result = runScript(["--mode", "dry-run"]);
  assertEqual(result.status, 0, "1. parser acepta --mode dry-run");
  assertContains(result.output, "\"mode\": \"dry-run\"", "1. output has mode");

  // 2
  result = runScript(["--mode", "fake"]);
  if (result.status !== 0) console.log("FAKE RESULT:", result);
  assertEqual(result.status, 0, "2. parser acepta --mode fake");
  assertContains(result.output, "\"mode\": \"fake\"", "2. output has mode");

  // 3
  result = runScript(["--mode", "invalid"]);
  assertEqual(result.status, 1, "3. parser rechaza mode inválido");
  assertContains(result.stderr, "Invalid --mode", "3. stderr correct");

  // 4
  result = runScript(["--unknown-flag"]);
  assertEqual(result.status, 1, "4. parser rechaza flags desconocidos");
  assertContains(result.stderr, "Unknown or malformed flag", "4. stderr correct");

  // 5
  result = runScript(["--mode", "real"]);
  assertEqual(result.status, 1, "5. real rechaza falta de allow flag");
  assertContains(result.stderr, "real mode requires --allow-real-provider-execution", "5. stderr correct");

  // 6
  result = runScript(["--mode", "real", "--allow-real-provider-execution"]);
  assertEqual(result.status, 1, "6. real rechaza falta de confirm");
  assertContains(result.stderr, "real mode requires --confirm REAL_PROVIDER_SMOKE_TEST", "6. stderr correct");

  // 7
  result = runScript(["--mode", "real", "--allow-real-provider-execution", "--confirm", "REAL_PROVIDER_SMOKE_TEST"]);
  assertEqual(result.status, 1, "7. real rechaza falta de api key");
  assertContains(result.stderr, "real mode requires --api-key-stdin", "7. stderr correct");

  // 8
  result = runScript(["--provider", "openai"]);
  assertEqual(result.status, 1, "8. rechaza provider");
  assertContains(result.stderr, "Invalid provider", "8. stderr correct");

  // 9
  result = runScript(["--max-output-tokens", "300"]);
  assertEqual(result.status, 1, "9. rechaza tokens");
  assertContains(result.stderr, "Invalid --max-output-tokens", "9. stderr correct");

  // 15
  result = runScript(["--mode", "dry-run"]);
  assertNotContains(result.output, "apiKey", "15. output no contiene apiKey");

  // 16
  assertNotContains(result.output, "Responde en español con una frase", "16. output no contiene prompt");

  console.log("All gemini-manual-smoke tests passed! ✅");
} catch (e) {
  console.error(e);
  process.exit(1);
}
