import "server-only";
import path from "path";
import { createWorker } from "tesseract.js";

export interface PrivateOcrWorker {
  recognize(image: Uint8Array): Promise<{
    text: string;
    confidence: number;
  }>;
  terminate(): Promise<void>;
}

// Global concurrency lock to guarantee OCR_MAX_CONCURRENT_WORKERS = 1 per process
class SimpleMutex {
  private queue: Array<() => void> = [];
  private locked = false;

  async acquire(): Promise<() => void> {
    if (this.locked) {
      await new Promise<void>(resolve => this.queue.push(resolve));
    }
    this.locked = true;

    let released = false;
    return () => {
      if (released) return;
      released = true;
      const next = this.queue.shift();
      if (next) {
        next();
      } else {
        this.locked = false;
      }
    };
  }
}

export const ocrConcurrencyMutex = new SimpleMutex();

export async function createPrivateSpanishOcrWorker(): Promise<PrivateOcrWorker> {
  const workerScriptPath = require.resolve("tesseract.js/src/worker-script/node/index.js");
  const coreJsPath = require.resolve("tesseract.js-core/tesseract-core.wasm.js");
  const corePath = path.dirname(coreJsPath);
  const langPkgPath = require.resolve("@tesseract.js-data/spa/package.json");
  const langPath = path.join(path.dirname(langPkgPath), "4.0.0_best_int");

  const worker = await createWorker("spa", 1, {
    workerPath: workerScriptPath,
    corePath: corePath,
    langPath: langPath,
    cachePath: langPath,
    gzip: true,
    logger: () => {}
  });

  return {
    async recognize(image: Uint8Array): Promise<{ text: string; confidence: number }> {
      const result = await worker.recognize(Buffer.from(image));
      const text = result.data ? result.data.text : "";
      const confidence = result.data && typeof result.data.confidence === "number" ? result.data.confidence : 0;
      return { text, confidence };
    },
    async terminate(): Promise<void> {
      await worker.terminate().catch(() => {});
    }
  };
}
