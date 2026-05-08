import Link from "next/link";
import { MobileLogoutButton } from "@/components/auth/logout-button";
import { AppSidebar } from "@/components/app-sidebar";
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
          <Link href="/app" className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center">
              <span className="text-primary-foreground font-bold text-xs">P</span>
            </div>
            <span className="text-lg font-bold text-foreground">PROFEA</span>
          </Link>
          <MobileLogoutButton />
        </header>
        <div className="flex-1 p-4 md:p-6">
          {children}
        </div>
      </main>
    </div>
  );
}
