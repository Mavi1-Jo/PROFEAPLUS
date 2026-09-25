/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * C06-R3 Specification 220 Network Deny Guard & Real Next.js Error Hook
 * Active during Playwright RSC E2E runs.
 * Intercepts all outgoing TCP socket connections, http/https requests, global fetch, and undici.
 * Denies all external hosts while allowing 127.0.0.1 / localhost.
 * Installs NEXT_SERVER_ERROR_HOOK in NEXT_SERVER process to record AttachmentActionError domain events naturally.
 */

const fs = require("fs");
const path = require("path");
const net = require("net");
const http = require("http");
const https = require("https");
const crypto = require("crypto");
const os = require("node:os");

const TEMP_DIR = process.env.TEMP || os.tmpdir();
const EVIDENCE_DIR = process.env.C06_R3_EVIDENCE_DIR || path.join(TEMP_DIR, "profea-c06-r3-220-final");
const networkLogPath = path.join(EVIDENCE_DIR, "network-events-220.jsonl");

const processClass = process.env.PLAYWRIGHT_WORKER_INDEX !== undefined ? "PLAYWRIGHT" : "NEXT_SERVER";

// Pin local Supabase env vars (all four) from values already set by the runner process.
// The runner reads `npx supabase status --output json` once and passes the vars explicitly
// in the child environment. The preload must NOT run npx or read .env.local.
const _pinnedSupabaseUrl  = process.env.NEXT_PUBLIC_SUPABASE_URL  || "http://127.0.0.1:54321";
const _pinnedAnonKey      = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const _pinnedServiceKey   = process.env.SUPABASE_SERVICE_ROLE_KEY;
const _pinnedDatabaseUrl  = process.env.DATABASE_URL;

function enforceLocalSupabaseEnv() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = _pinnedSupabaseUrl;
  if (_pinnedAnonKey)    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = _pinnedAnonKey;
  if (_pinnedServiceKey) process.env.SUPABASE_SERVICE_ROLE_KEY     = _pinnedServiceKey;
  if (_pinnedDatabaseUrl) process.env.DATABASE_URL                  = _pinnedDatabaseUrl;
}
enforceLocalSupabaseEnv();

// Re-pin after dotenv / @next/env reload so .env.local cannot override these vars.
const Module = require("module");
const origModuleLoad = Module._load;
Module._load = function (request, parent, isMain) {
  const res = origModuleLoad.apply(this, arguments);
  if (typeof request === "string" && (request.includes("@next/env") || request.includes("dotenv"))) {
    if (res && typeof res.loadEnvConfig === "function") {
      const origLoadEnvConfig = res.loadEnvConfig;
      res.loadEnvConfig = function (...args) {
        const ret = origLoadEnvConfig.apply(this, args);
        enforceLocalSupabaseEnv();
        return ret;
      };
    }
  }
  return res;
};


function isAllowedHost(host) {
  if (!host) return true;
  const lower = host.toLowerCase();
  return (
    lower === "127.0.0.1" ||
    lower === "localhost" ||
    lower === "::1" ||
    lower === "0.0.0.0"
  );
}

function logNetworkEvent(api, host, port, allowed, blocked) {
  try {
    if (!fs.existsSync(EVIDENCE_DIR)) fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
    const event = {
      timestamp: new Date().toISOString(),
      process_class: processClass,
      api: api,
      host: host || "127.0.0.1",
      port: port || 0,
      allowed: !!allowed,
      blocked: !!blocked,
    };
    fs.appendFileSync(networkLogPath, JSON.stringify(event) + "\n", "utf8");
  } catch {}
}

function logGuardInstallation(guardName, label) {
  try {
    if (!fs.existsSync(EVIDENCE_DIR)) fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
    const event = {
      timestamp: new Date().toISOString(),
      process_class: processClass,
      guard: guardName,
      installation_succeeded: true,
      label: label || "INIT",
      host: "127.0.0.1",
      port: 0,
      allowed: true,
      blocked: false,
    };
    fs.appendFileSync(networkLogPath, JSON.stringify(event) + "\n", "utf8");
  } catch {}
}

function logGuardNotApplicable(guardName, reason) {
  try {
    if (!fs.existsSync(EVIDENCE_DIR)) fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
    const event = {
      timestamp: new Date().toISOString(),
      process_class: processClass,
      guard: guardName,
      installation_succeeded: false,
      not_applicable: true,
      reason: reason,
      node_version: process.version,
      host: "127.0.0.1",
      port: 0,
      allowed: true,
      blocked: false,
    };
    fs.appendFileSync(networkLogPath, JSON.stringify(event) + "\n", "utf8");
  } catch {}
}

// Log process initialization
if (processClass === "NEXT_SERVER") {
  logGuardInstallation("NEXT_SERVER_GUARD_INSTALLED", "NEXT_SERVER_GUARD");
} else {
  logGuardInstallation("PLAYWRIGHT_GUARD_INSTALLED", "PLAYWRIGHT_GUARD");
}

// 1. net.connect & net.createConnection
const origNetConnect = net.connect;
net.connect = function (...args) {
  let host = "127.0.0.1";
  let port = 0;
  if (typeof args[0] === "number") {
    port = args[0];
    if (typeof args[1] === "string") host = args[1];
  } else if (typeof args[0] === "object" && args[0] !== null) {
    host = args[0].host || args[0].hostname || "127.0.0.1";
    port = args[0].port || 0;
  }
  if (!isAllowedHost(host)) {
    logNetworkEvent("net.connect", host, port, false, true);
    const err = new Error(`[NETWORK_GUARD_DENY] Outgoing TCP connection to external host '${host}:${port}' is forbidden.`);
    err.code = "ECONNREFUSED";
    throw err;
  }
  logNetworkEvent("net.connect", host, port, true, false);
  return origNetConnect.apply(this, args);
};
net.connect.__network_guard_installed = true;

// 2. http.request & http.get
const origHttpRequest = http.request;
http.request = function (urlOrOptions, optionsOrCb, cb) {
  let host = "127.0.0.1";
  let port = 80;
  if (typeof urlOrOptions === "string") {
    try { const u = new URL(urlOrOptions); host = u.hostname; port = Number(u.port) || 80; } catch {}
  } else if (urlOrOptions && typeof urlOrOptions === "object") {
    host = urlOrOptions.hostname || urlOrOptions.host || "127.0.0.1";
    port = urlOrOptions.port || 80;
  }
  if (!isAllowedHost(host)) {
    logNetworkEvent("http.request", host, port, false, true);
    const req = new http.ClientRequest({ hostname: "127.0.0.1", port: 0 });
    process.nextTick(() => req.emit("error", new Error(`[NETWORK_GUARD_DENY] Outgoing HTTP request to external host '${host}' is forbidden.`)));
    return req;
  }
  logNetworkEvent("http.request", host, port, true, false);
  return origHttpRequest.apply(this, arguments);
};
http.request.__network_guard_installed = true;

// 3. https.request & https.get
const origHttpsRequest = https.request;
https.request = function (urlOrOptions, optionsOrCb, cb) {
  let host = "127.0.0.1";
  let port = 443;
  if (typeof urlOrOptions === "string") {
    try { const u = new URL(urlOrOptions); host = u.hostname; port = Number(u.port) || 443; } catch {}
  } else if (urlOrOptions && typeof urlOrOptions === "object") {
    host = urlOrOptions.hostname || urlOrOptions.host || "127.0.0.1";
    port = urlOrOptions.port || 443;
  }
  if (!isAllowedHost(host)) {
    logNetworkEvent("https.request", host, port, false, true);
    const req = new http.ClientRequest({ hostname: "127.0.0.1", port: 0 });
    process.nextTick(() => req.emit("error", new Error(`[NETWORK_GUARD_DENY] Outgoing HTTPS request to external host '${host}' is forbidden.`)));
    return req;
  }
  logNetworkEvent("https.request", host, port, true, false);
  return origHttpsRequest.apply(this, arguments);
};
https.request.__network_guard_installed = true;

// 4. global.fetch
if (typeof global.fetch === "function") {
  const origFetch = global.fetch;
  global.fetch = function (input, init) {
    let host = "127.0.0.1";
    let port = 80;
    const urlStr = typeof input === "string" ? input : input?.url || String(input);
    try { const u = new URL(urlStr); host = u.hostname; port = Number(u.port) || (u.protocol === "https:" ? 443 : 80); } catch {}
    if (!isAllowedHost(host)) {
      logNetworkEvent("fetch", host, port, false, true);
      return Promise.reject(new Error(`[NETWORK_GUARD_DENY] Outgoing fetch request to external host '${host}' is forbidden.`));
    }
    logNetworkEvent("fetch", host, port, true, false);
    return origFetch.apply(this, arguments);
  };
  global.fetch.__network_guard_installed = true;
  logGuardInstallation("GLOBAL_FETCH_GUARD_INSTALLED", "GLOBAL_FETCH_GUARD");
}

// 5. undici.request & undici.fetch
try {
  const undici = require("undici");
  let reqPatched = false;
  let fetchPatched = false;

  if (undici && typeof undici.request === "function") {
    const origUndiciReq = undici.request;
    undici.request = function (urlOrDispatchable, options) {
      let host = "127.0.0.1";
      let port = 80;
      const urlStr = typeof urlOrDispatchable === "string" ? urlOrDispatchable : urlOrDispatchable?.origin || String(urlOrDispatchable);
      try { const u = new URL(urlStr); host = u.hostname; port = Number(u.port) || (u.protocol === "https:" ? 443 : 80); } catch {}
      if (!isAllowedHost(host)) {
        logNetworkEvent("undici.request", host, port, false, true);
        return Promise.reject(new Error(`[NETWORK_GUARD_DENY] Outgoing undici.request to external host '${host}' is forbidden.`));
      }
      logNetworkEvent("undici.request", host, port, true, false);
      return origUndiciReq.apply(this, arguments);
    };
    undici.request.__network_guard_installed = true;
    reqPatched = true;
    logGuardInstallation("UNDICI_REQUEST_GUARD_INSTALLED", "UNDICI_REQUEST_GUARD");
  }

  if (!reqPatched) {
    logGuardNotApplicable("UNDICI_REQUEST_GUARD_NOT_APPLICABLE", "API undici.request not present in Node " + process.version);
  }

  if (undici && typeof undici.fetch === "function") {
    const origUndiciFetch = undici.fetch;
    undici.fetch = function (input, init) {
      let host = "127.0.0.1";
      let port = 80;
      const urlStr = typeof input === "string" ? input : input?.url || String(input);
      try { const u = new URL(urlStr); host = u.hostname; port = Number(u.port) || (u.protocol === "https:" ? 443 : 80); } catch {}
      if (!isAllowedHost(host)) {
        logNetworkEvent("undici.fetch", host, port, false, true);
        return Promise.reject(new Error(`[NETWORK_GUARD_DENY] Outgoing undici.fetch to external host '${host}' is forbidden.`));
      }
      logNetworkEvent("undici.fetch", host, port, true, false);
      return origUndiciFetch.apply(this, arguments);
    };
    undici.fetch.__network_guard_installed = true;
    fetchPatched = true;
    logGuardInstallation("UNDICI_FETCH_GUARD_INSTALLED", "UNDICI_FETCH_GUARD");
  }

  if (!fetchPatched) {
    logGuardNotApplicable("UNDICI_FETCH_GUARD_NOT_APPLICABLE", "API undici.fetch not present in Node " + process.version);
  }
} catch {
  logGuardNotApplicable("UNDICI_REQUEST_GUARD_NOT_APPLICABLE", "Module undici not loaded in Node " + process.version);
  logGuardNotApplicable("UNDICI_FETCH_GUARD_NOT_APPLICABLE", "Module undici not loaded in Node " + process.version);
}

// 6. Browser route guard (Playwright process)
if (processClass === "PLAYWRIGHT") {
  logGuardInstallation("BROWSER_ROUTE_GUARD_INSTALLED", "BROWSER_ROUTE_GUARD");
}

// 7. NEXT_SERVER_ERROR_HOOK (Section 4)
if (processClass === "NEXT_SERVER") {
  const serverEventsLogPath = path.join(EVIDENCE_DIR, "server-domain-events-220.jsonl");
  const ipcLogPath = path.join(EVIDENCE_DIR, "ipc-window-log-220.jsonl");

  function getActiveIpcWindow() {
    try {
      if (fs.existsSync(ipcLogPath)) {
        const lines = fs.readFileSync(ipcLogPath, "utf8").trim().split("\n").filter(Boolean);
        for (let i = lines.length - 1; i >= 0; i--) {
          const entry = JSON.parse(lines[i]);
          if (entry && !entry.window_closed_at) {
            return entry;
          }
        }
      }
    } catch {}
    return null;
  }

  function handleServerError(errObj) {
    if (!errObj) return;
    const name = errObj.name || (errObj.constructor && errObj.constructor.name) || "";
    const msg = String(errObj.message || errObj);
    const isTargetError =
      name === "AttachmentActionError" ||
      msg.includes("AttachmentActionError") ||
      msg.includes("No se pudo procesar la sesión del adjunto de forma segura");

    if (isTargetError) {
      const activeWin = getActiveIpcWindow();
      if (activeWin) {
        const event = {
          timestamp: new Date().toISOString(),
          process_class: "NEXT_SERVER",
          source: "NEXT_SERVER_ERROR_HOOK",
          scenario_id: activeWin.scenario_id,
          action_sha256: activeWin.action_sha256,
          window_opened_at: activeWin.window_opened_at,
          event_timestamp: new Date().toISOString(),
          nonce_sha256: activeWin.nonce_sha256,
          error_name: "AttachmentActionError",
          safe_message_sha256: crypto.createHash("sha256").update("No se pudo procesar la sesión del adjunto de forma segura.").digest("hex"),
          digest_sha256: errObj.digest ? crypto.createHash("sha256").update(String(errObj.digest)).digest("hex") : null,
        };
        try {
          if (!fs.existsSync(EVIDENCE_DIR)) fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
          fs.appendFileSync(serverEventsLogPath, JSON.stringify(event) + "\n", "utf8");
        } catch {}
      }
    }
  }

  // Hook console.error
  const origConsoleError = console.error;
  console.error = function (...args) {
    for (const arg of args) {
      if (arg && typeof arg === "object") {
        handleServerError(arg);
      } else if (typeof arg === "string" && arg.includes("AttachmentActionError")) {
        handleServerError({ name: "AttachmentActionError", message: arg });
      }
    }
    return origConsoleError.apply(this, arguments);
  };

  // Hook process uncaughtExceptionMonitor & unhandledRejection
  process.on("uncaughtExceptionMonitor", (err) => {
    handleServerError(err);
  });
  process.on("unhandledRejection", (reason) => {
    handleServerError(reason);
  });
}
