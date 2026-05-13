import { MobileLogoutButton } from "@/components/auth/logout-button";
import { AppSidebar } from "@/components/app-sidebar";
import { BrandLogo } from "@/components/brand-logo";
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
      <main className="flex-1 flex flex-col mb-16 md:mb-0">
        <header className="md:hidden h-14 flex items-center justify-between px-4 bg-card border-b border-border">
          <BrandLogo imageClassName="max-h-12 max-w-[160px]" />
          <MobileLogoutButton />
        </header>
        <div className="flex-1 p-4 md:p-6">
          {children}
        </div>
      </main>
    </div>
  );
}
