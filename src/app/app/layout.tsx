"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileText, CheckSquare, MessageSquare, Users, PenTool, CreditCard, LayoutDashboard, ClipboardList, Bell, ListTodo, BarChart3, Sparkles, BookOpenCheck, Library, Target, ShieldCheck, Activity, PlayCircle } from "lucide-react";
import { LogoutButton, MobileLogoutButton } from "@/components/auth/logout-button";

const navigation = [
  { name: "Inicio", href: "/app", icon: LayoutDashboard, exact: true },
  { name: "Informes", href: "/app/informes", icon: FileText },
  { name: "Evaluación asistida", href: "/app/evaluar", icon: CheckSquare },
  { name: "Evaluaciones", href: "/app/evaluaciones", icon: ClipboardList },
  { name: "Alertas", href: "/app/alertas", icon: Bell },
  { name: "Pendientes", href: "/app/pendientes", icon: ListTodo },
  { name: "Banco de preguntas", href: "/app/banco-preguntas", icon: BookOpenCheck },
  { name: "Recursos pedagógicos", href: "/app/recursos", icon: Library },
  { name: "Reforzamiento", href: "/app/reforzamiento", icon: Target },
  { name: "Revisión pedagógica", href: "/app/revision-pedagogica", icon: ShieldCheck },
  { name: "Resumen semanal", href: "/app/resumen-semanal", icon: BarChart3 },
  { name: "Documentos institucionales", href: "/app/documentos-institucionales", icon: FileText },
  { name: "Comunicaciones", href: "/app/comunicaciones", icon: MessageSquare },
  { name: "Cursos", href: "/app/cursos", icon: Users },
];

const mobileNav = [
  { name: "Inicio", href: "/app", icon: LayoutDashboard, exact: true },
  { name: "Informes", href: "/app/informes", icon: FileText },
  { name: "Evaluar", href: "/app/evaluar", icon: CheckSquare },
  { name: "Mensajes", href: "/app/comunicaciones", icon: MessageSquare },
  { name: "Cursos", href: "/app/cursos", icon: Users },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  function isActive(href: string, exact?: boolean) {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(href + "/");
  }

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-background">
      {/* Sidebar for Desktop */}
      <aside className="hidden md:flex flex-col w-64 bg-card border-r border-border">
        <div className="h-16 flex items-center px-6 border-b border-border">
          <Link href="/app" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <span className="text-primary-foreground font-bold text-sm">P</span>
            </div>
            <span className="text-xl font-bold text-foreground">PROFEA</span>
          </Link>
        </div>
        <nav className="flex-1 p-3 space-y-1 flex flex-col justify-between">
          <div className="space-y-1">
            {navigation.map((item) => {
              const active = isActive(item.href, item.exact);
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${
                    active
                      ? "bg-primary/10 text-primary font-semibold"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  }`}
                >
                  <item.icon className={`w-5 h-5 ${active ? "text-primary" : ""}`} />
                  <span>{item.name}</span>
                </Link>
              );
            })}

            {/* Mi Estilo — separated */}
            <div className="pt-2 mt-2 border-t border-border">
              <Link
                href="/app/estilo"
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${
                  isActive("/app/estilo")
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                }`}
              >
                <PenTool className={`w-5 h-5 ${isActive("/app/estilo") ? "text-primary" : ""}`} />
                <span>Mi Estilo</span>
              </Link>
            </div>
          </div>

          <div className="border-t border-border pt-3 space-y-1">
            <Link
              href="/app/demo-piloto"
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${
                isActive("/app/demo-piloto")
                  ? "bg-primary/10 text-primary font-semibold"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              }`}
            >
              <PlayCircle className={`w-5 h-5 ${isActive("/app/demo-piloto") ? "text-primary" : ""}`} />
              <span>Demo piloto</span>
            </Link>
            <Link
              href="/conoce-profea"
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            >
              <Sparkles className="w-5 h-5 text-primary/60" />
              <span className="text-primary/80 font-medium">Conoce PROFEA</span>
            </Link>
            <Link
              href="/app/diagnostico"
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${
                isActive("/app/diagnostico")
                  ? "bg-primary/10 text-primary font-semibold"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              }`}
            >
              <Activity className={`w-5 h-5 ${isActive("/app/diagnostico") ? "text-primary" : ""}`} />
              <span>Diagnóstico</span>
            </Link>
            <Link
              href="/app/billing"
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${
                isActive("/app/billing")
                  ? "bg-primary/10 text-primary font-semibold"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              }`}
            >
              <CreditCard className={`w-5 h-5 ${isActive("/app/billing") ? "text-primary" : ""}`} />
              <span>Plan y Uso</span>
            </Link>
            <LogoutButton />
          </div>
        </nav>
      </aside>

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

      {/* Bottom Nav for Mobile — 5 compact tabs */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-card border-t border-border flex items-center justify-around h-14 safe-area-bottom z-50">
        {mobileNav.map((item) => {
          const active = isActive(item.href, item.exact);
          return (
            <Link
              key={item.name}
              href={item.href}
              className={`flex flex-col items-center justify-center w-full h-full transition-colors ${
                active
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <item.icon className={`w-5 h-5 ${active ? "text-primary" : ""}`} />
              <span className={`text-[10px] mt-0.5 font-medium ${active ? "text-primary" : ""}`}>{item.name}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
