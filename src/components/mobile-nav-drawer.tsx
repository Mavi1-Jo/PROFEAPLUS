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
  ServerCog,
  Cpu,
  Settings2,
  ChevronDown,
  Menu,
  X,
  FileQuestion,
  LogIn,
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
  adminOnly?: boolean;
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
  adminOnly: true,
  items: [
    { name: "Orquestación IA", href: "/app/admin/aiorch", icon: Cpu },
    { name: "Diagnóstico IA", href: "/app/admin/ai-diagnostics", icon: ServerCog },
    { name: "Configuración interna", href: "/app/admin/configuracion", icon: Settings2 },
    { name: "Uso y métricas", href: "/app/admin/usage", icon: BarChart2 },
  ],
};

interface MobileNavDrawerProps {
  isAdmin: boolean;
  isAuthenticated: boolean;
  initialExpandedGroups: Partial<Record<NavigationGroupId, boolean>> | null;
}

export function MobileNavDrawer({
  isAdmin,
  isAuthenticated,
  initialExpandedGroups,
}: MobileNavDrawerProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // PROFEA-945: guests get the access notice (with cancel) instead of a direct redirect to /login.
  const [gatedFeature, setGatedFeature] = useState<string | null>(null);

  const [expandedGroups, setExpandedGroups] = useState<Record<NavigationGroupId, boolean>>(() => {
    if (!isAuthenticated && typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (raw) {
          const parsed: unknown = JSON.parse(raw);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            return mergeWithDefaults(parsed as Partial<Record<NavigationGroupId, boolean>>);
          }
        }
      } catch {
        // ignore
      }
    }
    return mergeWithDefaults(initialExpandedGroups);
  });


  // Prevent body scroll when open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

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
        try { localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(newGroups)); } catch { /* ignore */ }
      });
    } else {
      try { localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(newGroups)); } catch { /* ignore */ }
    }
  }

  return (
    <>
      {/* Hamburger trigger */}
      <button
        onClick={() => setOpen(true)}
        aria-label="Abrir menú"
        className="flex items-center justify-center h-10 w-10 rounded-lg border border-border text-foreground hover:bg-accent transition-colors shrink-0"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Drawer overlay */}
      {open && (
        <div
          className="fixed inset-0 z-50 md:hidden"
          aria-modal="true"
          role="dialog"
          aria-label="Menú de navegación"
        >
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />

          {/* Drawer panel */}
          <nav className="absolute left-0 top-0 bottom-0 w-72 bg-card border-r border-border flex flex-col overflow-hidden">
            {/* Drawer header */}
            <div className="h-14 flex items-center justify-between px-4 border-b border-border shrink-0">
              <BrandLogo href={isAuthenticated ? "/app" : "/app/demo-piloto"} imageClassName="max-h-10 max-w-[140px]" />
              <button
                onClick={() => setOpen(false)}
                aria-label="Cerrar menú"
                className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Nav content */}
            <div className="flex-1 overflow-y-auto py-3 flex flex-col">
              {/* Inicio */}
              <div className="px-3 mb-2">
                <Link
                  href="/app"
                  onClick={(event) => {
                    setOpen(false);
                    if (!isAuthenticated) {
                      event.preventDefault();
                      setGatedFeature("Inicio");
                    }
                  }}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                    pathname === "/app"
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4 shrink-0" />
                  <span>Inicio</span>
                </Link>
                <ThemeMenuItem className="py-2 mt-0.5" />
              </div>

              {/* Groups */}
              <div className="flex-1 px-3 space-y-0.5">
                {allGroups.map((group) => {
                  const isExpanded = isGroupExpanded(group);
                  const groupActive = isGroupActive(group);
                  const isAdminSection = group.id === "administracion";

                  return (
                    <div key={group.id}>
                      <button
                        onClick={() => handleGroupToggle(group.id)}
                        aria-expanded={isExpanded}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-md transition-all cursor-pointer ${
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

                      <div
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
                                  key={`mobile-${group.id}-${item.name}`}
                                  href={item.href}
                                  onClick={(event) => {
                                    setOpen(false);
                                    if (!isAuthenticated) {
                                      event.preventDefault();
                                      setGatedFeature(item.name);
                                    }
                                  }}
                                  className={`flex items-center gap-2.5 pl-7 pr-3 py-2 rounded-md text-sm transition-all min-h-10 ${
                                    active
                                      ? "bg-primary/10 text-primary font-medium"
                                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                                  }`}
                                >
                                  <item.icon className="w-4 h-4 shrink-0" />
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

              {/* Footer */}
              <div className="px-3 pt-3 mt-2 border-t border-border space-y-0.5">
                <Link
                  href="/app/demo-piloto"
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-all ${
                    isActive("/app/demo-piloto")
                      ? "bg-primary/10 text-primary font-medium"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  }`}
                >
                  <PlayCircle className="w-4 h-4 shrink-0" />
                  <span>Demo</span>
                </Link>
                <Link
                  href="/conoce-profea"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-md text-sm text-primary/70 hover:bg-accent transition-all"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span className="font-medium">Conoce Profe A+</span>
                </Link>
                <div className="pt-1">
                  {isAuthenticated ? (
                    <LogoutButton />
                  ) : (
                    <Link
                      href="/login"
                      onClick={() => setOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium text-primary border border-primary/20 hover:bg-primary/5 transition-colors w-full"
                    >
                      <LogIn className="w-4 h-4 shrink-0" />
                      <span>Iniciar sesión</span>
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </nav>
        </div>
      )}
      {gatedFeature && (
        <AuthRequiredDialog
          open
          onOpenChange={(next) => {
            if (!next) setGatedFeature(null);
          }}
          featureName={gatedFeature}
        />
      )}
    </>
  );
}
