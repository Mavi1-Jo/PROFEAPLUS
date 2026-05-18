import { AppSidebar } from "@/components/app-sidebar";
import { BrandLogo } from "@/components/brand-logo";
import { MobileNavDrawer } from "@/components/mobile-nav-drawer";
import { getCurrentAdminAccess } from "@/lib/admin-access";
import { getNavigationPreferences } from "@/app/actions/navigation-preferences";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [adminAccess, savedPreferences] = await Promise.all([
    getCurrentAdminAccess(),
    getNavigationPreferences(),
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
        <header className="md:hidden h-14 flex items-center justify-between px-4 bg-card border-b border-border shrink-0">
          <BrandLogo imageClassName="max-h-10 max-w-[140px]" />
          <MobileNavDrawer
            isAdmin={adminAccess.isAdmin}
            isAuthenticated={!!adminAccess.email}
            initialExpandedGroups={savedPreferences}
          />
        </header>
        <div className="flex-1 p-4 md:p-6">
          {children}
        </div>
      </main>
    </div>
  );
}
