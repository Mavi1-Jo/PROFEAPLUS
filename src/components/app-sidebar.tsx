"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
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
  CalendarDays,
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
  Settings2,
  ChevronDown,
  FileQuestion,
  LogIn,
  Brain,
  Cpu,
  PanelLeftClose,
  PanelLeft,
  Zap,
  Globe,
  Calendar,
  Share2,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeMenuItem } from "@/components/theme-menu-item";
import { LogoutButton } from "@/components/auth/logout-button";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { updateNavigationGroupPreference } from "@/app/actions/navigation-preferences";
import type { NavigationGroupId } from "@/lib/navigation";
import { mergeWithDefaults } from "@/lib/navigation";

const LOCAL_STORAGE_KEY = "profea.sidebar.expandedGroups.v1";

function getInitialExpandedGroups(
  isAuthenticated: boolean,
  initialExpandedGroups: Partial<Record<NavigationGroupId, boolean>> | null
): Record<NavigationGroupId, boolean> {
  // Siempre usamos los valores del servidor/por defecto para el primer render
  // y así evitar errores de hidratación. El useEffect se encargará de
  // sobreescribirlos con el localStorage si es necesario.
  return mergeWithDefaults(initialExpandedGroups);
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
      { name: "Corregir", href: "/app/evaluar", icon: CheckSquare },
      { name: "Notas y resultados", href: "/app/evaluaciones/resultados", icon: BarChart2 },
      { name: "Rúbricas", href: "/app/evaluaciones/rubricas", icon: Library },
      { name: "Banco de preguntas", href: "/app/banco-preguntas", icon: BookOpenCheck },
    ],
  },
  {
    id: "seguimiento",
    title: "Seguimiento",
    items: [
      { name: "Alertas", href: "/app/alertas", icon: Bell },
      { name: "Automatizaciones", href: "/app/automatizaciones", icon: Zap },
      { name: "Tareas pendientes", href: "/app/pendientes", icon: ListTodo },
      { name: "Apoyo a estudiantes", href: "/app/reforzamiento", icon: HeartHandshake },
      { name: "Convivencia escolar", href: "/app/convivencia", icon: HeartHandshake },
      { name: "Resumen semanal", href: "/app/resumen-semanal", icon: CalendarCheck },
    ],
  },
  {
    id: "planificacion",
    title: "Planificación",
    items: [
      { name: "Planificación mensual", href: "/app/planificacion-mensual", icon: CalendarDays },
      { name: "Calendario escolar", href: "/app/calendario", icon: Calendar },
    ],
  },
  {
    id: "materiales",
    title: "Materiales",
    items: [
      { name: "Recursos pedagógicos", href: "/app/recursos", icon: Library },
      { name: "Documentos escolares", href: "/app/documentos-institucionales", icon: FileStack },
      { name: "Preparación de pruebas", href: "/app/preparacion-pruebas", icon: FileQuestion },
    ],
  },
  {
    id: "comunicaciones",
    title: "Comunicaciones",
    items: [
      { name: "Mensajes a apoderados", href: "/app/comunicaciones", icon: MessageSquare },
      { name: "Reuniones de apoderados", href: "/app/reuniones", icon: Users },
      { name: "Informes de estudiantes", href: "/app/informes", icon: FileText },
      { name: "Asistente de redacción docente", href: "/app/revision-pedagogica", icon: ShieldCheck },
    ],
  },
  {
    id: "configuracion",
    title: "Configuración",
    items: [
      { name: "Mi estilo de redacción", href: "/app/estilo", icon: PenTool },
      { name: "País y localización", href: "/app/configuracion/pais", icon: Globe },
      { name: "Integraciones (LMS)", href: "/app/configuracion/integraciones", icon: Share2 },
      { name: "Plan y facturación", href: "/app/billing", icon: CreditCard },
    ],
  },
];

const adminGroup: NavGroup = {
  id: "administracion",
  title: "Administración",
  items: [
    { name: "Orquestación IA", href: "/app/admin/aiorch", icon: Cpu },
    { name: "Diagnóstico IA", href: "/app/admin/ai-diagnostics", icon: Brain },
    { name: "Configuración interna", href: "/app/admin/configuracion", icon: Settings2 },
    { name: "Uso y métricas", href: "/app/admin/usage", icon: BarChart2 },
  ],
};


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
  // PROFEA-945: guests get the access notice (with cancel) instead of a direct redirect to /login.
  const [gatedFeature, setGatedFeature] = useState<string | null>(null);

  const [expandedGroups, setExpandedGroups] = useState<
    Record<NavigationGroupId, boolean>
  >(() => getInitialExpandedGroups(isAuthenticated, initialExpandedGroups));

  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      // Hydrate isCollapsed
      if (window.localStorage.getItem("profea.sidebar.collapsed") === "true") {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setIsCollapsed(true);
      }
      
      // Hydrate expandedGroups for unauthenticated users
      if (!isAuthenticated) {
        try {
          const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
              setExpandedGroups(mergeWithDefaults(parsed as Partial<Record<NavigationGroupId, boolean>>));
            }
          }
        } catch {
          // ignore
        }
      }
    }
  }, [isAuthenticated]);

  function toggleSidebar() {
    const newState = !isCollapsed;
    setIsCollapsed(newState);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("profea.sidebar.collapsed", String(newState));
    }
  }

  const allGroups = isAdmin ? [...mainGroups, adminGroup] : mainGroups;

  // Determine exactly ONE active leaf destination across the entire navigation tree
  const singleActiveHref = (() => {
    if (pathname === "/app") return "/app";

    const allItems: NavItem[] = [
      { name: "Inicio", href: "/app", icon: LayoutDashboard, exact: true },
      ...allGroups.flatMap((g) => g.items),
      { name: "Demo", href: "/app/demo-piloto", icon: PlayCircle },
    ];

    let bestMatch: NavItem | null = null;
    for (const item of allItems) {
      const isMatch = item.exact
        ? pathname === item.href
        : pathname === item.href || pathname.startsWith(item.href + "/");
      if (isMatch) {
        if (!bestMatch || item.href.length > bestMatch.href.length) {
          bestMatch = item;
        }
      }
    }
    return bestMatch?.href ?? null;
  })();

  function isActive(href: string) {
    return singleActiveHref === href;
  }

  function isGroupActive(group: NavGroup) {
    return group.items.some((item) => item.href === singleActiveHref);
  }

  // Scoped manual toggles on current route
  const [manualToggles, setManualToggles] = useState<{
    pathname: string | null;
    toggles: Partial<Record<NavigationGroupId, boolean>>;
  }>({
    pathname: null,
    toggles: {},
  });

  const currentRouteToggles = manualToggles.pathname === pathname ? manualToggles.toggles : {};

  function isGroupExpanded(group: NavGroup): boolean {
    if (typeof currentRouteToggles[group.id] === "boolean") {
      return currentRouteToggles[group.id]!;
    }
    if (isGroupActive(group)) {
      return true;
    }
    return expandedGroups[group.id] ?? true;
  }

  function handleGroupToggle(groupId: NavigationGroupId) {
    const group = allGroups.find((g) => g.id === groupId);
    const currentlyExpanded = group ? isGroupExpanded(group) : (expandedGroups[groupId] ?? true);
    const newValue = !currentlyExpanded;

    setManualToggles({
      pathname,
      toggles: { ...currentRouteToggles, [groupId]: newValue },
    });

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

  return (
    <>
      {/* ── Desktop Sidebar ── */}
      <aside 
        className={`hidden md:flex flex-col bg-card transition-all duration-300 ease-in-out shrink-0 relative ${isCollapsed ? "w-0 overflow-hidden border-r-0" : "w-64 border-r border-border"}`}
      >
        <div className="w-64 flex flex-col h-full absolute inset-y-0 left-0">
          <div className="h-16 flex items-center justify-between px-6 border-b border-border shrink-0">
            <BrandLogo priority href={isAuthenticated ? "/app" : "/app/demo-piloto"} imageClassName="max-h-16 max-w-[150px] scale-125 origin-left -ml-2" />
            <button 
              onClick={toggleSidebar}
              className="p-1.5 rounded-md hover:bg-accent text-muted-foreground transition-colors mr-2"
              title="Ocultar barra lateral"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto py-3 flex flex-col">
            {/* Inicio — siempre visible, no colapsable */}
            <div className="px-3 mb-2">
              <Link
                href="/app"
                onClick={(event) => {
                  if (!isAuthenticated) {
                    event.preventDefault();
                    setGatedFeature("Inicio");
                  }
                }}
                className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                  pathname === "/app"
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                }`}
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                <span>Inicio</span>
              </Link>
              <ThemeMenuItem className="py-1.5 mt-0.5" />
            </div>

            {/* Grupos colapsables */}
            <div className="flex-1 px-3 space-y-0.5">
              {allGroups.map((group) => {
                const isExpanded = isGroupExpanded(group);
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
                            ? "text-muted-foreground/80 font-medium"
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
                            const active = isActive(item.href);
                            return (
                              <Link
                                key={`${group.id}-${item.name}`}
                                href={item.href}
                                onClick={(event) => {
                                  if (!isAuthenticated) {
                                    event.preventDefault();
                                    setGatedFeature(item.name);
                                  }
                                }}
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
                <span>Demo</span>
              </Link>
              <Link
                href="/conoce-profea"
                className="flex items-center gap-2.5 px-3 py-1.5 rounded-md text-sm text-primary/70 hover:bg-accent transition-all"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="font-medium">Conoce Profe A+</span>
              </Link>
              <div className="pt-1">
                {isAuthenticated ? (
                  <LogoutButton />
                ) : (
                  <Link
                    href="/login"
                    className="flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium text-primary border border-primary/20 hover:bg-primary/5 transition-colors w-full"
                  >
                    <LogIn className="w-3.5 h-3.5 shrink-0" />
                    <span>Iniciar sesión</span>
                  </Link>
                )}
              </div>
            </div>
          </nav>
        </div>
      </aside>

      {gatedFeature && (
        <AuthRequiredDialog
          open
          onOpenChange={(next) => {
            if (!next) setGatedFeature(null);
          }}
          featureName={gatedFeature}
        />
      )}

      {/* ── Floating Toggle Button (visible when sidebar is collapsed) ── */}
      {isCollapsed && (
        <button
          onClick={toggleSidebar}
          className="hidden md:flex absolute top-3.5 left-4 z-50 p-2 rounded-md hover:bg-accent/80 text-muted-foreground bg-background/50 backdrop-blur-md border border-border/50 shadow-sm transition-all"
          title="Mostrar barra lateral"
        >
          <PanelLeft className="w-4 h-4" />
        </button>
      )}

    </>
  );
}
