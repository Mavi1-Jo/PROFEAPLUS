import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

describe("FA-2: Logging Privacy and Sanitization Hygiene Regression Guard", () => {
  it("enforces absence of raw error sinks in calendar.ts and canonical safeErrorInfo usage", () => {
    const calendarPath = path.join(process.cwd(), "src/app/actions/calendar.ts");
    const content = fs.readFileSync(calendarPath, "utf8");

    // Must not log raw error objects
    expect(content).not.toMatch(/console\.error\([^,]+,\s*evalError\)/);
    expect(content).not.toMatch(/console\.error\([^,]+,\s*planError\)/);
    expect(content).not.toMatch(/console\.error\([^,]+,\s*taskError\)/);
    expect(content).not.toMatch(/console\.error\([^,]+,\s*err\)/);

    // Must use safeErrorInfo
    expect(content).toContain('console.error("[Calendar] Evaluations query error:", safeErrorInfo(evalError));');
    expect(content).toContain('console.error("[Calendar] Plan weeks query error:", safeErrorInfo(planError));');
    expect(content).toContain('console.error("[Calendar] Tasks query error:", safeErrorInfo(taskError));');
    expect(content).toContain('console.error("[Calendar] Unexpected error fetching events:", safeErrorInfo(err));');
    expect(content).toContain('console.error("[Calendar] Unexpected error generating ICS export:", safeErrorInfo(err));');
  });

  it("enforces absence of raw error sinks in country-pack.ts and canonical safeErrorInfo usage", () => {
    const countryPackPath = path.join(process.cwd(), "src/app/actions/country-pack.ts");
    const content = fs.readFileSync(countryPackPath, "utf8");

    // Must not log raw error objects
    expect(content).not.toMatch(/console\.error\([^,]+,\s*err\)/);
    expect(content).not.toMatch(/console\.error\([^,]+,\s*updateError\)/);

    // Must use safeErrorInfo
    expect(content).toContain('console.error("[CountryPack] Error fetching teacher pack:", safeErrorInfo(err));');
    expect(content).toContain('console.error("[CountryPack] Database error updating profile:", safeErrorInfo(updateError));');
    expect(content).toContain('console.error("[CountryPack] Unexpected error updating country pack:", safeErrorInfo(err));');
  });

  it("enforces absence of raw error sinks in sige-export.ts and canonical safeErrorInfo usage", () => {
    const sigePath = path.join(process.cwd(), "src/app/actions/sige-export.ts");
    const content = fs.readFileSync(sigePath, "utf8");

    // Must not log raw error objects
    expect(content).not.toMatch(/console\.error\([^,]+,\s*err\)/);

    // Must use safeErrorInfo
    expect(content).toContain('console.error("[SigeExport] Error generating SIGE CSV:", safeErrorInfo(err));');
    expect(content).toContain('console.error("[SigeExport] Error generating attendance SIGE CSV:", safeErrorInfo(err));');
  });

  it("enforces absence of raw error sinks in google-classroom client.ts and canonical safeErrorInfo usage", () => {
    const classroomPath = path.join(process.cwd(), "src/lib/integrations/google-classroom/client.ts");
    const content = fs.readFileSync(classroomPath, "utf8");

    // Must not log raw error objects
    expect(content).not.toMatch(/console\.warn\([^,]+,\s*error\)/);

    // Must use safeErrorInfo
    expect(content).toContain('console.warn("[GoogleClassroom] Live API call failed, falling back to sandbox:", safeErrorInfo(error));');
  });

  it("enforces client-safe static logging in whatsapp-deeplink-button.tsx without raw error leakage", () => {
    const whatsappPath = path.join(process.cwd(), "src/components/messages/whatsapp-deeplink-button.tsx");
    const content = fs.readFileSync(whatsappPath, "utf8");

    // Must not log raw error or dynamic err
    expect(content).not.toMatch(/console\.error\([^,]+,\s*err\)/);
    expect(content).not.toMatch(/console\.error\([^)]*err\.message[^)]*\)/);

    // Must use pure bounded static log
    expect(content).toContain('console.error("[WHATSAPP_OPEN_AUDIT_FAILED]");');
  });
});
