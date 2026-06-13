import {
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
  FlaskConical,
  ServerCog,
  UserCog,
  MessageCircleMore,
  FileWarning,
  Database,
  Rocket,
  Settings2,
} from "lucide-react";
import type { NavigationGroupId } from "@/lib/navigation";

export type NavItem = {
  name: string;
  href: string;
  icon: React.ElementType;
  exact?: boolean;
};

export type NavGroup = {
  id: NavigationGroupId;
  title: string;
  items: NavItem[];
  adminOnly?: boolean;
};

export const mainGroups: NavGroup[] = [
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

export const adminGroup: NavGroup = {
  id: "administracion",
  title: "Administración",
  adminOnly: true,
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
