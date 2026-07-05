import { createGeminiProviderAdapter } from "../../src/lib/ai-orchestration/gemini-provider-adapter";
import { AiProviderAdapterInput, AiProviderKey, AiModelAlias } from "../../src/lib/ai-orchestration/types";
import { AiOperationKey, isAiOperationKey } from "../../src/lib/ai-orchestration/operation-keys";

// --- Parser ---
const args = process.argv.slice(2);
const config = {
  mode: "dry-run" as "dry-run" | "fake" | "real",
  provider: "google_gemini",
  modelKey: "google_gemini.balanced_text",
  modelAlias: "balanced_text_current" as AiModelAlias,
  operationKey: "messages.generate" as AiOperationKey,
  confirm: "",
  allowRealProviderExecution: false,
  apiKeyStdin: false,
  maxOutputTokens: 64,
  printSafeSummary: true
};

for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === "--mode" && args[i + 1]) {
    const val = args[++i];
    if (val !== "dry-run" && val !== "fake" && val !== "real") {
      console.error("Invalid --mode. Allowed: dry-run, fake, real");
      process.exit(1);
    }
    config.mode = val as "dry-run" | "fake" | "real";
  } else if (arg === "--provider" && args[i + 1]) {
    config.provider = args[++i];
    if (config.provider !== "google_gemini") {
      console.error("Invalid provider. Only google_gemini is allowed for this smoke test.");
      process.exit(1);
    }
  } else if (arg === "--model-key" && args[i + 1]) {
    config.modelKey = args[++i];
  } else if (arg === "--model-alias" && args[i + 1]) {
    config.modelAlias = args[++i] as AiModelAlias;
  } else if (arg === "--operation-key" && args[i + 1]) {
    const val = args[++i];
    if (!isAiOperationKey(val)) {
      console.error("Invalid --operation-key");
      process.exit(1);
    }
    config.operationKey = val as AiOperationKey;
  } else if (arg === "--confirm" && args[i + 1]) {
    config.confirm = args[++i];
  } else if (arg === "--allow-real-provider-execution") {
    config.allowRealProviderExecution = true;
  } else if (arg === "--api-key-stdin") {
    config.apiKeyStdin = true;
  } else if (arg === "--max-output-tokens" && args[i + 1]) {
    const val = parseInt(args[++i], 10);
    if (isNaN(val) || val <= 0 || val > 256) {
      console.error("Invalid --max-output-tokens. Must be > 0 and <= 256");
      process.exit(1);
    }
    config.maxOutputTokens = val;
  } else if (arg === "--print-safe-summary") {
    // defaults to true anyway, could optionally parse "--print-safe-summary false"
    // but sticking to standard flag semantics
  } else {
    console.error(`Unknown or malformed flag: ${arg}`);
    process.exit(1);
  }
}

if (config.mode === "real") {
  if (!config.allowRealProviderExecution) {
    console.error("real mode requires --allow-real-provider-execution");
    process.exit(1);
  }
  if (config.confirm !== "REAL_PROVIDER_SMOKE_TEST") {
    console.error("real mode requires --confirm REAL_PROVIDER_SMOKE_TEST");
    process.exit(1);
  }
  if (!config.apiKeyStdin) {
    console.error("real mode requires --api-key-stdin");
    process.exit(1);
  }
}

// --- Stdin Reader ---
async function readApiKeyFromStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    let key = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      key += chunk;
      // If there's a newline, we can stop reading (for interactive paste).
      // Or we just wait for stream to close.
      if (key.includes("\n") || key.includes("\r")) {
         process.stdin.pause();
         resolve(key.trim());
      }
    });
    process.stdin.on("end", () => {
      resolve(key.trim());
    });
    process.stdin.on("error", () => {
      reject(new Error("Failed to read from stdin (safe error)"));
    });
  });
}

// --- Main Execution ---
async function run() {
  try {
    let apiKey = "";
    if (config.mode === "real" && config.apiKeyStdin) {
      apiKey = await readApiKeyFromStdin();
      if (!apiKey) {
        console.error("API key from stdin cannot be empty.");
        process.exit(1);
      }
    }

    const safeInputText = "Responde en español con una frase breve confirmando que el proveedor está disponible para una prueba técnica segura. No incluyas datos personales.";

    const input: AiProviderAdapterInput = {
      executionMode: config.mode === "real" ? "real" : (config.mode === "fake" ? "mock" : "dry_run"),
      dryRun: config.mode !== "real",
      provider: config.provider as AiProviderKey,
      modelKey: config.modelKey,
      modelAlias: config.modelAlias,
      operationKey: config.operationKey,
      pipelineMode: "single",
      role: "generator",
      promptSummary: safeInputText,
      maxOutputTokens: config.maxOutputTokens,
      runtime: config.mode === "real" ? {
        allowRealProviderExecution: true,
        provider: "google_gemini",
        apiKey,
        authorizedBy: "developer_local_test",
        authorizationReason: "Manual non-production provider smoke test",
        requestedAt: new Date().toISOString(),
        maxOutputTokens: config.maxOutputTokens
      } : undefined
    };

    const adapter = createGeminiProviderAdapter();
    const result = await adapter.execute(input);

    if (config.printSafeSummary) {
      const outputPreview = result.output?.outputText 
        ? (result.output.outputText.length > 160 ? result.output.outputText.substring(0, 160) + "..." : result.output.outputText)
        : "N/A";
        
      console.log(JSON.stringify({
        provider: result.output?.provider || config.provider,
        modelKey: result.output?.modelKey || config.modelKey,
        modelAlias: result.output?.modelAlias || config.modelAlias,
        operationKey: config.operationKey,
        mode: config.mode,
        ok: result.ok,
        errorCode: result.errorCode || null,
        estimatedInputTokens: result.output?.estimatedInputTokens || 0,
        estimatedOutputTokens: result.output?.estimatedOutputTokens || 0,
        outputPreview,
        warningsCount: result.warnings.length
      }, null, 2));
    }

    if (!result.ok) {
      process.exit(2);
    }
    
    process.exit(0);

  } catch (error) {
    console.error("Unexpected safe exception occurred.");
    process.exit(3);
  }
}

// Ensure it's not run in tests automatically unless required
if (require.main === module) {
  run();
}

export { run, readApiKeyFromStdin };
