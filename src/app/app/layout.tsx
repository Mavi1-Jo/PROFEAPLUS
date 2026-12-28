import { AppSidebar } from "@/components/app-sidebar";
import { BrandLogo } from "@/components/brand-logo";
import { MobileNavDrawer } from "@/components/mobile-nav-drawer";
import { UnauthenticatedSessionNotice } from "@/components/auth/unauthenticated-session-notice";
import { getCurrentAdminAccess } from "@/lib/admin-access";
import { getNavigationPreferences } from "@/app/actions/navigation-preferences";
import { createClient } from "@/lib/supabase/server";
import { getCanonicalLegalAcceptanceStatus } from "@/lib/legal/canonical-legal-writer";
import { redirect } from "next/navigation";
import { AccountCountryConfirm } from "@/components/account/account-country-confirm";
import { describeAccountCountry } from "@/lib/auth/account-country";

/**
 * R2 -- /app layout with server-side canonical legal gate.
 *
 * Gate logic:
 *   - Not authenticated -> no redirect (handled by middleware / page auth)
 *   - Authenticated + no canonical acceptance -> redirect /reaceptar-terminos
 *   - Authenticated + accepted -> render normally
 *   - Unexpected DB error -> fail closed (throw -- Next.js shows error boundary)
 *     Do NOT redirect unexpected infrastructure errors as "needs acceptance".
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [adminAccess, savedPreferences] = await Promise.all([
    getCurrentAdminAccess(),
    getNavigationPreferences(),
  ]);

  // R2: Server-side legal gate using canonical DB authority
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let countryStatus: ReturnType<typeof describeAccountCountry> | null = null;
  if (user) {
    // Canonical DB is the authority -- NOT user_metadata
    // Fail closed on unexpected DB error (throw, not redirect-as-acceptance)
    const status = await getCanonicalLegalAcceptanceStatus(user.id);
    // Note: getCanonicalLegalAcceptanceStatus throws on DB error (fail closed)

    if (!status.ok) {
      redirect("/reaceptar-terminos");
    }

    // PROFEA-717/718: the AI country control needs a confirmed country; show a banner until the user confirms it.
    // Fail soft: a lookup problem must never break the app shell (the banner just does not show).
    try {
      const { data: profileCountry } = await supabase
        .from("profiles")
        .select("country_code, country_source")
        .eq("user_id", user.id)
        .maybeSingle();
      countryStatus = describeAccountCountry(profileCountry);
    } catch {
      countryStatus = null;
    }
  }

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-background">
      <AppSidebar
        isAdmin={adminAccess.isAdmin}
        isAuthenticated={!!adminAccess.email}
        initialExpandedGroups={savedPreferences}
      />

      {/* Main Content */}
      <main className="flex-1 flex flex-col">
        {/* Mobile top header */}
        <header className="md:hidden h-14 flex items-center px-4 gap-2 bg-card border-b border-border shrink-0">
          <MobileNavDrawer
            isAdmin={adminAccess.isAdmin}
            isAuthenticated={!!adminAccess.email}
            initialExpandedGroups={savedPreferences}
          />
          <div className="flex-1 flex justify-center">
            <BrandLogo href={adminAccess.email ? "/app" : "/app/demo-piloto"} imageClassName="max-h-10 max-w-[130px]" />
          </div>
          <div className="w-10 shrink-0" />
        </header>

        <div className="flex-1 p-4 md:p-6">
          <UnauthenticatedSessionNotice isAuthenticated={!!adminAccess.email} />
          {countryStatus && !countryStatus.isUserConfirmed && (
            <AccountCountryConfirm
              compact
              initialCountry={countryStatus.countryCode}
              isUserConfirmed={false}
            />
          )}
          {children}
        </div>
      </main>
    </div>
  );
}