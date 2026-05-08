"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  ClipboardList,
  CheckSquare,
  BarChart2,
  BookOpenCheck,
  Bell,
  ListTodo,
  HeartHandshake,
  CalendarCheck,
  Library,
  FileStack,
  MessageSquare,
  FileText,
  ShieldCheck,
  PenTool,
  CreditCard,
  Shield,
  PlayCircle,
  Sparkles,
  FlaskConical,
  ServerCog,
  UserCog,
  MessageCircleMore,
  FileWarning,
  Database,
  Rocket,
  Settings2,
  ChevronDown,
} from "lucide-react";
import { LogoutButton } from "@/components/auth/logout-button";
import { updateNavigationGroupPreference } from "@/app/actions/navigation-preferences";
import type { NavigationGroupId } from "@/lib/navigation";
import { mergeWithDefaults } from "@/lib/navigation";

const LOCAL_STORAGE_KEY = "profea.sidebar.expandedGroups.v1";

function getInitialExpandedGroups(
  isAuthenticated: boolean,
  initialExpandedGroups: Partial<Record<NavigationGroupId, boolean>> | null
): Record<NavigationGroupId, boolean> {
  // Authenticated users: use server-provided preferences
  if (isAuthenticated) return mergeWithDefaults(initialExpandedGroups);
  // Server-side (no window): return defaults to match SSR output
  if (typeof window === "undefined") return mergeWithDefaults(initialExpandedGroups);
  // Unauthenticated client: restore from localStorage
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return mergeWithDefaults(initialExpandedGroups);
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return mergeWithDefaults(initialExpandedGroups);
    }
    return mergeWithDefaults(parsed as Partial<Record<NavigationGroupId, boolean>>);
  } catch {
    return mergeWithDefaults(initialExpandedGroups);
  }
}

function writeLocalPrefs(groups: Record<NavigationGroupId, boolean>) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(groups));
  } catch {
    // ignore
  }
}

type NavItem = {
  name: string;
  href: string;
  icon: React.ElementType;
  exact?: boolean;
};

type NavGroup = {
  id: NavigationGroupId;
  title: string;
  items: NavItem[];
};

const mainGroups: NavGroup[] = [
  {
    id: "cursos_estudiantes",
    title: "Cursos y estudiantes",
    items: [
      { name: "Mis cursos", href: "/app/cursos", icon: Users },
      { name: "Estudiantes", href: "/app/estudiantes", icon: GraduationCap },
    ],
  },
  {
    id: "evaluaciones",
    title: "Evaluaciones",
    items: [
      { name: "Crear evaluaciones", href: "/app/evaluaciones", icon: ClipboardList, exact: true },
      { name: "Corregir con IA", href: "/app/evaluar", icon: CheckSquare },
      { name: "Notas y resultados", href: "/app/evaluaciones/resultados", icon: BarChart2 },
      { name: "Banco de preguntas", href: "/app/banco-preguntas", icon: BookOpenCheck },
    ],
  },
  {
    id: "seguimiento",
    title: "Seguimiento",
    items: [
      { name: "Alertas", href: "/app/alertas", icon: Bell },
      { name: "Tareas pendientes", href: "/app/pendientes", icon: ListTodo },
      { name: "Apoyo a estudiantes", href: "/app/reforzamiento", icon: HeartHandshake },
      { name: "Resumen semanal", href: "/app/resumen-semanal", icon: CalendarCheck },
    ],
  },
  {
    id: "materiales",
    title: "Materiales",
    items: [
      { name: "Recursos pedagógicos", href: "/app/recursos", icon: Library },
      { name: "Documentos escolares", href: "/app/documentos-institucionales", icon: FileStack },
    ],
  },
  {
    id: "comunicaciones",
    title: "Comunicaciones",
    items: [
      { name: "Mensajes a apoderados", href: "/app/comunicaciones", icon: MessageSquare },
      { name: "Informes de estudiantes", href: "/app/informes", icon: FileText },
      { name: "Revisor pedagógico", href: "/app/revision-pedagogica", icon: ShieldCheck },
    ],
  },
  {
    id: "configuracion",
    title: "Configuración",
    items: [
      { name: "Mi estilo de redacción", href: "/app/estilo", icon: PenTool },
      { name: "Plan y facturación", href: "/app/billing", icon: CreditCard },
    ],
  },
];

const adminGroup: NavGroup = {
  id: "administracion",
  title: "Administración",
  items: [
    { name: "Piloto docente", href: "/app/admin/piloto-docente", icon: FlaskConical },
    { name: "Diagnóstico del sistema", href: "/app/admin/diagnostico", icon: ServerCog },
    { name: "Cuentas piloto", href: "/app/admin/cuentas-piloto", icon: UserCog },
    { name: "Feedback de docentes", href: "/app/admin/feedback", icon: MessageCircleMore },
    { name: "Logs y errores", href: "/app/admin/logs", icon: FileWarning },
    { name: "Migraciones", href: "/app/admin/migraciones", icon: Database },
    { name: "Checklist deploy", href: "/app/admin/checklist-deploy", icon: Rocket },
    { name: "Configuración interna", href: "/app/admin/configuracion", icon: Settings2 },
  ],
};

const mobileNav: NavItem[] = [
  { name: "Inicio", href: "/app", icon: LayoutDashboard, exact: true },
  { name: "Cursos", href: "/app/cursos", icon: Users },
  { name: "Alertas", href: "/app/alertas", icon: Bell },
  { name: "Informes", href: "/app/informes", icon: FileText },
  { name: "Mensajes", href: "/app/comunicaciones", icon: MessageSquare },
];

interface AppSidebarProps {
  isAdmin: boolean;
  isAuthenticated: boolean;
  initialExpandedGroups: Partial<Record<NavigationGroupId, boolean>> | null;
}

export function AppSidebar({
  isAdmin,
  isAuthenticated,
  initialExpandedGroups,
}: AppSidebarProps) {
  const pathname = usePathname();

  const [expandedGroups, setExpandedGroups] = useState<
    Record<NavigationGroupId, boolean>
  >(() => getInitialExpandedGroups(isAuthenticated, initialExpandedGroups));

  function isActive(href: string, exact?: boolean) {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(href + "/");
  }

  function isGroupActive(group: NavGroup) {
    return group.items.some((item) => isActive(item.href, item.exact));
  }

  function handleGroupToggle(groupId: NavigationGroupId) {
    const newValue = !expandedGroups[groupId];
    const newGroups = { ...expandedGroups, [groupId]: newValue };
    setExpandedGroups(newGroups);

    if (isAuthenticated) {
      updateNavigationGroupPreference(groupId, newValue).catch(() => {
        writeLocalPrefs(newGroups);
      });
    } else {
      writeLocalPrefs(newGroups);
    }
  }

  const allGroups = isAdmin ? [...mainGroups, adminGroup] : mainGroups;

  return (
    <>
      {/* ── Desktop Sidebar ── */}
      <aside className="hidden md:flex flex-col w-64 bg-card border-r border-border">
        {/* Logo */}
        <div className="h-16 flex items-center px-6 border-b border-border shrink-0">
          <Link href="/app" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <span className="text-primary-foreground font-bold text-sm">P</span>
            </div>
            <span className="text-xl font-bold text-foreground">PROFEA</span>
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 flex flex-col">
          {/* Inicio — siempre visible, no colapsable */}
          <div className="px-3 mb-2">
            <Link
              href="/app"
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                pathname === "/app"
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              }`}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span>Inicio</span>
            </Link>
          </div>

          {/* Grupos colapsables */}
          <div className="flex-1 px-3 space-y-0.5">
            {allGroups.map((group) => {
              const isExpanded = expandedGroups[group.id] ?? true;
              const groupActive = isGroupActive(group);
              const isAdminSection = group.id === "administracion";

              return (
                <div key={group.id}>
                  {/* Header del grupo — botón accesible */}
                  <button
                    onClick={() => handleGroupToggle(group.id)}
                    aria-expanded={isExpanded}
                    aria-controls={`nav-group-${group.id}`}
                    className={`w-full flex items-center justify-between px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                      isAdminSection
                        ? "hover:bg-amber-50 dark:hover:bg-amber-950/30"
                        : "hover:bg-accent/40"
                    }`}
                  >
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-wider ${
                        isAdminSection
                          ? "text-amber-600 dark:text-amber-400"
                          : groupActive
                          ? "text-primary/70"
                          : "text-muted-foreground/60"
                      }`}
                    >
                      {isAdminSection && (
                        <Shield className="inline w-3 h-3 mr-1 mb-0.5" />
                      )}
                      {group.title}
                    </span>
                    <ChevronDown
                      className={`w-3 h-3 shrink-0 transition-transform duration-200 ${
                        isAdminSection
                          ? "text-amber-500/60"
                          : "text-muted-foreground/30"
                      } ${isExpanded ? "rotate-0" : "-rotate-90"}`}
                    />
                  </button>

                  {/* Ítems del grupo — animación CSS grid */}
                  <div
                    id={`nav-group-${group.id}`}
                    style={{
                      gridTemplateRows: isExpanded ? "1fr" : "0fr",
                      transition: "grid-template-rows 200ms ease",
                    }}
                    className="grid"
                  >
                    <div className="overflow-hidden">
                      <div className="space-y-0.5 pt-0.5 pb-1">
                        {group.items.map((item) => {
                          const active = isActive(item.href, item.exact);
                          return (
                            <Link
                              key={`${group.id}-${item.name}`}
                              href={item.href}
                              className={`flex items-center gap-2.5 pl-6 pr-3 py-1.5 rounded-md text-sm transition-all ${
                                active
                                  ? "bg-primary/10 text-primary font-medium"
                                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                              }`}
                            >
                              <item.icon className="w-3.5 h-3.5 shrink-0" />
                              <span>{item.name}</span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer links */}
          <div className="px-3 pt-3 mt-3 border-t border-border space-y-0.5">
            <Link
              href="/app/demo-piloto"
              className={`flex items-center gap-2.5 px-3 py-1.5 rounded-md text-sm transition-all ${
                isActive("/app/demo-piloto")
                  ? "bg-primary/10 text-primary font-medium"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              }`}
            >
              <PlayCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Demo piloto</span>
            </Link>
            <Link
              href="/conoce-profea"
              className="flex items-center gap-2.5 px-3 py-1.5 rounded-md text-sm text-primary/70 hover:bg-accent transition-all"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="font-medium">Conoce PROFEA</span>
            </Link>
            <div className="pt-1">
              <LogoutButton />
            </div>
          </div>
        </nav>
      </aside>

      {/* ── Mobile Bottom Nav — sin cambios ── */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-card border-t border-border flex items-center justify-around h-14 z-50">
        {mobileNav.map((item) => {
          const active = isActive(item.href, item.exact);
          return (
            <Link
              key={item.name}
              href={item.href}
              className={`flex flex-col items-center justify-center w-full h-full transition-colors ${
                active ? "text-primary" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <item.icon className="w-5 h-5" />
              <span className="text-[10px] mt-0.5 font-medium">{item.name}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
