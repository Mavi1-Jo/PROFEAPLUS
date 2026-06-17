import { AppSidebar } from "@/components/app-sidebar";
import { AiCreditsBar } from "@/components/ai-credits/ai-credits-bar";
import { BrandLogo } from "@/components/brand-logo";
import { MobileNavDrawer } from "@/components/mobile-nav-drawer";
import { UnauthenticatedSessionNotice } from "@/components/auth/unauthenticated-session-notice";
import { TermsGate } from "@/components/auth/terms-gate";
import { getCurrentAdminAccess } from "@/lib/admin-access";
import { getNavigationPreferences } from "@/app/actions/navigation-preferences";
import { getAiCreditsUiState } from "@/app/actions/ai-credits-ui";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [adminAccess, savedPreferences, creditsState] = await Promise.all([
    getCurrentAdminAccess(),
    getNavigationPreferences(),
    getAiCreditsUiState(),
  ]);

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
          {/* Hamburger on the left — avoids overlap with the global absolute ModeToggle */}
          <MobileNavDrawer
            isAdmin={adminAccess.isAdmin}
            isAuthenticated={!!adminAccess.email}
            initialExpandedGroups={savedPreferences}
          />
          <div className="flex-1 flex justify-center">
            <BrandLogo imageClassName="max-h-10 max-w-[130px]" />
          </div>
          {/* Spacer matching the global ModeToggle width so logo stays visually centered */}
          <div className="w-10 shrink-0" />
        </header>
        <AiCreditsBar state={creditsState} />
        <div className="flex-1 p-4 md:p-6">
          <UnauthenticatedSessionNotice isAuthenticated={!!adminAccess.email} />
          <TermsGate />
          {children}
        </div>
      </main>
    </div>
  );
}
