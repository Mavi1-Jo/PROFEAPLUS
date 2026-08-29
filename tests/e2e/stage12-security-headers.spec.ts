import { test, expect } from "@playwright/test";
import { spawn, execFileSync, ChildProcess } from "child_process";
import http from "http";

const TEST_PORT = 3942;
let serverProcess: ChildProcess | null = null;

function killProcessTree(pid?: number) {
  if (!pid) return;
  try {
    if (process.platform === "win32") {
      execFileSync("taskkill.exe", ["/F", "/T", "/PID", String(pid)], { stdio: "ignore" });
    } else {
      process.kill(pid, "SIGKILL");
    }
  } catch {}
}

function waitForServer(url: string, timeoutMs = 30000): Promise<void> {
  const startTime = Date.now();
  return new Promise((resolve, reject) => {
    function check() {
      http
        .get(url, (res) => {
          if (res.statusCode) {
            resolve();
          } else {
            retry();
          }
          res.resume();
        })
        .on("error", () => {
          retry();
        });
    }

    function retry() {
      if (Date.now() - startTime > timeoutMs) {
        reject(new Error(`Timed out waiting for server at ${url}`));
      } else {
        setTimeout(check, 500);
      }
    }

    check();
  });
}

test.describe("Stage 12 — Real Local HTTP Security Headers Specification", () => {
  test.beforeAll(async () => {
    serverProcess = spawn("npx", ["next", "start", "-p", String(TEST_PORT)], {
      shell: true,
      env: { ...process.env, NODE_ENV: "production" },
      stdio: "pipe",
    });

    await waitForServer(`http://127.0.0.1:${TEST_PORT}/login`, 30000);
  });

  test.afterAll(async () => {
    if (serverProcess?.pid) {
      killProcessTree(serverProcess.pid);
      serverProcess = null;
    }
  });

  test("serves baseline security headers on real local HTTP responses", async ({ page }) => {
    const response = await page.goto(`http://127.0.0.1:${TEST_PORT}/login`);
    expect(response).not.toBeNull();
    expect(response!.status()).toBeLessThan(500);

    const headers = response!.headers();

    // 1. X-Content-Type-Options
    expect(headers["x-content-type-options"]).toBe("nosniff");

    // 2. Referrer-Policy
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");

    // 3. Permissions-Policy
    expect(headers["permissions-policy"]).toBeDefined();
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["permissions-policy"]).toContain("microphone=()");
    expect(headers["permissions-policy"]).toContain("geolocation=()");
    expect(headers["permissions-policy"]).not.toContain("clipboard=()");

    // 4. Anti-framing protection
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");

    // 5. Production HTTP includes Strict-Transport-Security
    expect(headers["strict-transport-security"]).toBeDefined();
    expect(headers["strict-transport-security"]).toContain("max-age=31536000");
    expect(headers["strict-transport-security"]).toContain("includeSubDomains");
  });
});
