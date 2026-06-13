import type { Metadata } from "next";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import {
  ArrowRight,
  Clock,
  Shield,
  GraduationCap,
  Sparkles,
  Bell,
  FileText,
  Target,
  ShieldCheck,
  Building2,
  PlayCircle,
  CheckCircle2,
  BookOpenCheck,
  Library,
  Users,
  MessageSquare,
  ClipboardList,
  CheckSquare,
  BarChart3,
} from "lucide-react";
import { TypewriterDemo } from "@/components/landing/typewriter-demo";
import { FeatureShowcase } from "@/components/landing/feature-showcase";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";
import { AnimatedBackground } from "@/components/landing/animated-background";

export const metadata: Metadata = {
  title: "Profe A+ | Ecosistema educativo potenciado por IA",
  description:
    "Profe A+ ayuda a docentes a planificar, evaluar, generar informes, reforzamientos y documentos institucionales con IA revisable y aprobación docente.",
};

// ─── Data ──────────────────────────────────────────────────────────────────

const MODULES = [
  {
    icon: Users,
    name: "Cursos y estudiantes",
    what: "Registra cursos, asigna alumnos y centraliza información.",
    connects: "Base para evaluaciones, alertas e informes.",
    color: "text-blue-600",
    bg: "bg-blue-50 dark:bg-blue-950/30",
  },
  {
    icon: ClipboardList,
    name: "Evaluaciones",
    what: "Crea evaluaciones grupales con roster automático y gradebook.",
    connects: "Activa el motor de alertas con datos reales.",
    color: "text-indigo-600",
    bg: "bg-indigo-50 dark:bg-indigo-950/30",
  },
  {
    icon: Bell,
    name: "Alertas",
    what: "Detecta ausencias, notas bajas y entregas pendientes automáticamente.",
    connects: "Se convierten en tareas y comunicaciones.",
    color: "text-amber-600",
    bg: "bg-amber-50 dark:bg-amber-950/30",
  },
  {
    icon: CheckSquare,
    name: "Evaluación asistida",
    what: "Evalúa trabajos con rúbricas. La IA sugiere notas y feedback.",
    connects: "Conecta con historial del alumno.",
    color: "text-emerald-600",
    bg: "bg-emerald-50 dark:bg-emerald-950/30",
  },
  {
    icon: FileText,
    name: "Informes",
    what: "Genera informes pedagógicos personalizados en segundos.",
    connects: "Usa notas, alertas y estilo docente configurado.",
    color: "text-purple-600",
    bg: "bg-purple-50 dark:bg-purple-950/30",
  },
  {
    icon: MessageSquare,
    name: "Comunicaciones",
    what: "Redacta mensajes a apoderados con tu propio estilo.",
    connects: "Generados desde alertas y tareas reales.",
    color: "text-pink-600",
    bg: "bg-pink-50 dark:bg-pink-950/30",
  },
  {
    icon: BookOpenCheck,
    name: "Banco de preguntas",
    what: "Crea y organiza preguntas de evaluación reutilizables.",
    connects: "Se usa en planes de reforzamiento.",
    color: "text-cyan-600",
    bg: "bg-cyan-50 dark:bg-cyan-950/30",
  },
  {
    icon: Library,
    name: "Recursos pedagógicos",
    what: "Biblioteca de guías, actividades y estrategias.",
    connects: "Se integra con reforzamiento y revisión.",
    color: "text-teal-600",
    bg: "bg-teal-50 dark:bg-teal-950/30",
  },
  {
    icon: Target,
    name: "Reforzamiento",
    what: "Planes de apoyo individualizados basados en evidencia real.",
    connects: "Usa alertas, notas y banco de preguntas.",
    color: "text-orange-600",
    bg: "bg-orange-50 dark:bg-orange-950/30",
  },
  {
    icon: ShieldCheck,
    name: "Revisión pedagógica",
    what: "Evalúa calidad de materiales: claridad, privacidad, inclusión.",
    connects: "Aplica a informes, recursos y comunicaciones.",
    color: "text-slate-600",
    bg: "bg-slate-50 dark:bg-slate-900/30",
  },
  {
    icon: BarChart3,
    name: "Resumen semanal",
    what: "Visión consolidada del curso con narrativa IA opcional.",
    connects: "Alimentado por evaluaciones y alertas.",
    color: "text-violet-600",
    bg: "bg-violet-50 dark:bg-violet-950/30",
  },
  {
    icon: Building2,
    name: "Documentos institucionales",
    what: "Informes UTP, actas, planes de apoyo y reportes formales.",
    connects: "Conecta con contexto real: cursos, alertas y evaluaciones.",
    color: "text-rose-600",
    bg: "bg-rose-50 dark:bg-rose-950/30",
  },
];

const FLOW_STEPS = [
  { label: "Datos del curso", sub: "Cursos, alumnos, evaluaciones" },
  { label: "Alertas automáticas", sub: "Ausencias, notas, pendientes" },
  { label: "Acciones pedagógicas", sub: "Tareas y seguimiento" },
  { label: "Informes IA", sub: "Borradores personalizados" },
  { label: "Reforzamiento", sub: "Planes y actividades" },
  { label: "Revisión pedagógica", sub: "Calidad y coherencia" },
  { label: "Documentos", sub: "Actas e informes institucionales" },
];

const FAQ = [
  {
    q: "¿Profe A+ reemplaza al profesor?",
    a: "No. Profe A+ es una herramienta de apoyo. La IA genera borradores y sugerencias, pero el docente siempre revisa, edita y aprueba antes de usar cualquier contenido.",
  },
  {
    q: "¿Los documentos quedan listos automáticamente?",
    a: "No. Todos los textos son borradores editables. El docente es responsable de revisar y aprobar cada documento antes de entregarlo o usarlo con estudiantes o apoderados.",
  },
  {
    q: "¿La demo usa datos reales de estudiantes?",
    a: "No. La demo piloto usa datos completamente ficticios y de ejemplo. Ningún dato real se almacena ni asocia a ninguna cuenta.",
  },
  {
    q: "¿Puedo usarlo gratis?",
    a: "Sí. Profe A+ tiene un plan gratuito con acceso a los módulos principales. Para mayor uso de IA o funciones avanzadas, existen planes de pago.",
  },
  {
    q: "¿Sirve para equipos UTP o colegios completos?",
    a: "Sí. Profe A+ fue diseñado pensando también en coordinaciones académicas y equipos directivos. Los módulos de documentos institucionales y resumen semanal son especialmente útiles para UTP.",
  },
];

// ─── Page ──────────────────────────────────────────────────────────────────

export default function ConocePROFEAPage() {
  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 overflow-x-hidden">

      {/* ═══ NAVBAR ═══ */}
      <nav className="fixed top-0 w-full z-50 bg-white/80 dark:bg-slate-950/80 backdrop-blur-lg border-b border-slate-100 dark:border-slate-900">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center min-w-0 shrink">
            <BrandLogo
              href="/app"
              imageClassName="max-h-10 max-w-[120px] sm:max-h-20 sm:max-w-[200px] sm:-my-4 sm:scale-110 sm:origin-left"
              priority
            />
          </div>
          {/* pr-12 on mobile reserves space for the global absolute ModeToggle (top-4 right-4) */}
          <div className="flex items-center gap-2 sm:gap-3 pr-12 sm:pr-0 shrink-0">
            <Link
              href="/app/demo-piloto"
              className="hidden sm:flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
            >
              <PlayCircle className="w-4 h-4" /> Ver demo
            </Link>
            <AuthModalTrigger mode="login" className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap">
              Iniciar sesión
            </AuthModalTrigger>
            <AuthModalTrigger mode="signup" className="text-xs sm:text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg transition-all hover:shadow-lg hover:shadow-indigo-500/25 whitespace-nowrap">
              Probar gratis
            </AuthModalTrigger>
          </div>
        </div>
      </nav>

      {/* ═══ HERO ═══ */}
      <section className="pt-24 pb-8 sm:pt-32 md:pt-44 md:pb-16 px-5 sm:px-6 relative">
        <AnimatedBackground />
        <div className="max-w-4xl mx-auto text-center relative z-10">
          <p className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 text-xs font-semibold text-indigo-600 dark:text-indigo-400 tracking-wide uppercase mb-6 animate-in fade-in slide-in-from-bottom-2 duration-700">
            <Sparkles className="w-3.5 h-3.5" /> Ecosistema educativo potenciado por IA
          </p>
          <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-black text-slate-900 dark:text-white leading-[1.1] tracking-tight animate-in fade-in slide-in-from-bottom-4 duration-1000">
            Son las 11 de la noche<br />
            <span className="relative">
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 dark:from-indigo-400 dark:via-violet-400 dark:to-purple-400">
                y sigues redactando informes.
              </span>
            </span>
          </h1>
          <p className="mt-8 text-lg md:text-xl text-slate-500 dark:text-slate-400 max-w-2xl mx-auto leading-relaxed animate-in fade-in slide-in-from-bottom-6 duration-1000 delay-200">
            Profe A+ transforma los datos de tu curso en acciones pedagógicas concretas: seguimiento, alertas, informes, reforzamiento, revisión y documentos institucionales. Siempre con tu aprobación.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4 animate-in fade-in slide-in-from-bottom-8 duration-1000 delay-400">
            <Link
              href="/app/demo-piloto"
              className="group relative inline-flex items-center justify-center gap-3 px-8 py-4 text-base font-bold text-white bg-indigo-600 rounded-full overflow-hidden transition-all duration-300 hover:scale-105 hover:shadow-[0_0_40px_-10px_rgba(79,70,229,0.7)]"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-600 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
              <div className="absolute inset-0 opacity-0 group-hover:opacity-20 bg-[linear-gradient(45deg,transparent_25%,rgba(255,255,255,0.3)_50%,transparent_75%,transparent_100%)] bg-[length:250%_250%,100%_100%] animate-[shimmer_2s_infinite]" />
              <span className="relative flex items-center gap-2">
                <PlayCircle className="w-5 h-5" />
                Ver demo piloto
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </span>
            </Link>
            <AuthModalTrigger
              mode="signup"
              className="group inline-flex items-center justify-center gap-3 px-8 py-4 text-base font-bold text-slate-900 dark:text-white bg-white/50 dark:bg-slate-800/50 backdrop-blur-md border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 hover:scale-105 rounded-full transition-all duration-300 hover:shadow-xl"
            >
              Crear cuenta gratis
            </AuthModalTrigger>
          </div>
          <p className="mt-4 text-xs text-slate-400">
            La demo usa datos ficticios. Para guardar tu trabajo necesitas una cuenta.
          </p>
        </div>
      </section>

      {/* ═══ LIVE DEMO: Typewriter ═══ */}
      <section className="py-12 md:py-20 px-6">
        <div className="max-w-4xl mx-auto">
          <TypewriterDemo />
        </div>
      </section>

      {/* ═══ PAIN POINTS ═══ */}
      <section className="py-16 md:py-24 px-6 bg-slate-50 dark:bg-slate-900/50">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white text-center mb-12">
            El trabajo docente va más allá del aula
          </h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                icon: Clock,
                color: "text-indigo-600",
                bg: "bg-indigo-50 dark:bg-indigo-950/30",
                title: "Carga administrativa",
                desc: "Informes, actas y comunicaciones consumen horas que podrías dedicar a tus alumnos.",
              },
              {
                icon: Users,
                color: "text-amber-600",
                bg: "bg-amber-50 dark:bg-amber-950/30",
                title: "Seguimiento disperso",
                desc: "Notas en papel, planillas separadas, alertas que se pierden. Los alumnos que más necesitan apoyo quedan sin seguimiento.",
              },
              {
                icon: Sparkles,
                color: "text-violet-600",
                bg: "bg-violet-50 dark:bg-violet-950/30",
                title: "IA genérica",
                desc: "Las herramientas de IA generales no conocen tu curso, tu estilo ni el contexto pedagógico profesional.",
              },
              {
                icon: Shield,
                color: "text-emerald-600",
                bg: "bg-emerald-50 dark:bg-emerald-950/30",
                title: "Sin trazabilidad",
                desc: "Difícil mostrar evidencia pedagógica a equipos UTP o directivos de forma organizada.",
              },
            ].map((p) => (
              <div key={p.title} className="group flex flex-col gap-3 p-6 rounded-3xl bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/60 dark:border-slate-800/60 hover:-translate-y-2 hover:shadow-2xl hover:shadow-indigo-500/10 hover:border-indigo-500/30 dark:hover:border-indigo-500/30 transition-all duration-500">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${p.bg} transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-6`}>
                  <p.icon className={`w-6 h-6 ${p.color}`} />
                </div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white mt-2">{p.title}</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ CONNECTED FLOW ═══ */}
      <section className="py-16 md:py-24 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
              Un flujo pedagógico conectado de punta a punta
            </h2>
            <p className="mt-3 text-slate-500 dark:text-slate-400 text-sm max-w-xl mx-auto">
              Cada módulo alimenta al siguiente. Los datos de hoy se convierten en acciones de mañana.
            </p>
          </div>
          <div className="flex flex-col md:flex-row items-stretch gap-0 relative">
            {/* Animated connection line for desktop */}
            <div className="hidden md:block absolute top-1/2 left-0 right-0 h-1 bg-gradient-to-r from-indigo-500/10 via-violet-500/30 to-purple-500/10 -translate-y-1/2 rounded-full -z-10" />
            
            {FLOW_STEPS.map((step, i) => (
              <div key={step.label} className="group flex flex-col md:flex-row items-center flex-1 z-10">
                <div className="flex-1 w-full flex flex-col items-center text-center p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-xl hover:shadow-indigo-500/10 hover:border-indigo-400 dark:hover:border-indigo-500 hover:-translate-y-1 transition-all duration-300 cursor-default">
                  <span className="flex items-center justify-center w-7 h-7 rounded-full bg-indigo-50 dark:bg-indigo-900/50 text-xs font-black text-indigo-600 dark:text-indigo-400 mb-3 group-hover:bg-indigo-600 group-hover:text-white transition-colors duration-300">
                    {i + 1}
                  </span>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{step.label}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">{step.sub}</p>
                </div>
                {i < FLOW_STEPS.length - 1 && (
                  <ArrowRight className="w-5 h-5 text-indigo-300 dark:text-indigo-600/50 shrink-0 mx-2 rotate-90 md:rotate-0 my-3 md:my-0 group-hover:translate-x-1 md:group-hover:translate-x-1 group-hover:translate-y-1 md:group-hover:translate-y-0 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-all duration-300" />
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ FEATURE SHOWCASE ═══ */}
      <section className="py-16 md:py-24 px-6 bg-slate-50 dark:bg-slate-900/50">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold text-slate-900 dark:text-white">
              Todo lo que haces a mano,<br className="hidden sm:block" />
              <span className="text-indigo-600 dark:text-indigo-400"> con apoyo de IA.</span>
            </h2>
          </div>
          <FeatureShowcase />
        </div>
      </section>

      {/* ═══ MODULE CARDS ═══ */}
      <section className="py-16 md:py-24 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
              12 módulos. Un ecosistema pedagógico.
            </h2>
            <p className="mt-3 text-slate-500 dark:text-slate-400 text-sm max-w-xl mx-auto">
              Cada módulo funciona solo o en conjunto con los demás. Comienza con lo que necesitas hoy.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {MODULES.map((m) => (
              <div key={m.name} className="group rounded-3xl border border-slate-200 dark:border-slate-800 p-6 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm flex flex-col gap-3 hover:-translate-y-1 hover:shadow-2xl hover:shadow-indigo-500/10 hover:border-indigo-300 dark:hover:border-indigo-700 transition-all duration-500 relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-white/40 to-transparent dark:from-white/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
                <div className="flex items-center gap-3 relative z-10">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${m.bg} group-hover:scale-110 group-hover:rotate-6 transition-transform duration-500`}>
                    <m.icon className={`w-5 h-5 ${m.color}`} />
                  </div>
                  <p className="text-base font-bold text-slate-900 dark:text-white">{m.name}</p>
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed relative z-10">{m.what}</p>
                <div className="mt-auto pt-4 border-t border-slate-100 dark:border-slate-800/60 relative z-10">
                  <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5 group-hover:translate-x-1 transition-transform duration-300">
                    <ArrowRight className="w-3.5 h-3.5" /> {m.connects}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ PARA QUIÉN ═══ */}
      <section className="py-16 md:py-24 px-6 bg-slate-50 dark:bg-slate-900/50">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
              Diseñado para el ecosistema educativo
            </h2>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                icon: GraduationCap,
                color: "text-indigo-600",
                bg: "bg-indigo-50 dark:bg-indigo-950/30",
                role: "Docentes",
                benefits: [
                  "Menos tiempo en informes y comunicaciones",
                  "Seguimiento centralizado de estudiantes",
                  "Reforzamiento planificado con evidencia real",
                  "Recursos y banco de preguntas reutilizables",
                ],
              },
              {
                icon: ClipboardList,
                color: "text-emerald-600",
                bg: "bg-emerald-50 dark:bg-emerald-950/30",
                role: "UTP / Coordinación académica",
                benefits: [
                  "Documentos institucionales consistentes",
                  "Trazabilidad de alertas y acciones pedagógicas",
                  "Evidencia organizada para decisiones técnicas",
                  "Resúmenes semanales por curso",
                ],
              },
              {
                icon: Building2,
                color: "text-violet-600",
                bg: "bg-violet-50 dark:bg-violet-950/30",
                role: "Colegios y sostenedores",
                benefits: [
                  "Apoyo a estudiantes con necesidades especiales",
                  "Mejora de procesos sin reemplazar docentes",
                  "Piloto gradual: un curso, un profesor",
                  "Datos seguros y privacidad Ley 21.719",
                ],
              },
            ].map((profile) => (
              <div key={profile.role} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${profile.bg}`}>
                  <profile.icon className={`w-5 h-5 ${profile.color}`} />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{profile.role}</h3>
                <ul className="space-y-2">
                  {profile.benefits.map((b) => (
                    <li key={b} className="flex items-start gap-2 text-sm text-slate-500 dark:text-slate-400">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      {b}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ IA RESPONSABLE ═══ */}
      <section className="py-16 md:py-24 px-6">
        <div className="max-w-3xl mx-auto">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 md:p-10 space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 flex items-center justify-center">
                <Shield className="w-5 h-5 text-emerald-600" />
              </div>
              <h2 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white">
                IA como apoyo, no como reemplazo
              </h2>
            </div>
            <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
              Todos los textos, informes y documentos que genera Profe A+ son <strong className="text-slate-700 dark:text-slate-300">borradores editables</strong>. El docente revisa, ajusta y aprueba antes de usar cualquier contenido con estudiantes o apoderados.
            </p>
            <ul className="space-y-3">
              {[
                "Los resultados son borradores. Nunca se publican automáticamente.",
                "El docente revisa y aprueba cada documento antes de entregarlo.",
                "Profe A+ no diagnostica estudiantes ni reemplaza evaluaciones clínicas.",
                "No reemplaza el criterio pedagógico ni las decisiones del profesor.",
                "Ayuda a ordenar información y acelerar tareas administrativas repetitivas.",
              ].map((point) => (
                <li key={point} className="flex items-start gap-3 text-sm text-slate-600 dark:text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  {point}
                </li>
              ))}
            </ul>
            <p className="text-xs text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-4">
              Los datos de estudiantes se almacenan bajo pseudonimización conforme a la normativas internacionales de privacidad de datos.
            </p>
          </div>
        </div>
      </section>

      {/* ═══ DEMO PILOTO ═══ */}
      <section className="py-16 md:py-24 px-6 bg-slate-50 dark:bg-slate-900/50">
        <div className="max-w-4xl mx-auto">
          <div className="grid md:grid-cols-2 gap-8 items-center">
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/30 px-3 py-1.5 rounded-full">
                <PlayCircle className="w-4 h-4" />
                Demo piloto disponible ahora
              </div>
              <h2 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
                Explora Profe A+ antes de registrarte
              </h2>
              <p className="text-slate-500 dark:text-slate-400 leading-relaxed text-sm">
                El demo piloto muestra el flujo completo con datos ficticios de ejemplo. No necesitas cuenta para explorarlo. Para guardar tu propio trabajo, crea una cuenta gratis.
              </p>
              <div className="space-y-2">
                {[
                  "KPIs del curso: alumnos, alertas, promedio, informes",
                  "Análisis por estudiante: fortalezas, necesidades y acción sugerida",
                  "Ejemplos de informe, reforzamiento, revisión pedagógica y documento institucional",
                  "Flujo completo A→K navegable con links a cada módulo",
                ].map((item) => (
                  <div key={item} className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400">
                    <CheckCircle2 className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                    {item}
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-400">
                Datos ficticios · Sin cuenta requerida · Sin instalación
              </p>
            </div>
            <div className="rounded-2xl border-2 border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/30 p-8 flex flex-col items-center text-center gap-5">
              <div className="w-16 h-16 rounded-2xl bg-indigo-600 flex items-center justify-center">
                <PlayCircle className="w-8 h-8 text-white" />
              </div>
              <div>
                <p className="text-lg font-bold text-slate-900 dark:text-white">Demo piloto Profe A+</p>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Curso 4° Básico B — datos de ejemplo
                </p>
              </div>
              <Link
                href="/app/demo-piloto"
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 text-white font-semibold text-sm hover:bg-indigo-700 transition-colors"
              >
                <PlayCircle className="w-4 h-4" />
                Ver demo piloto
              </Link>
              <AuthModalTrigger
                mode="signup"
                className="text-sm text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                O crear cuenta gratis →
              </AuthModalTrigger>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ CAPTACIÓN PILOTO ═══ */}
      <section className="py-16 md:py-24 px-6">
        <div className="max-w-3xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 px-3 py-1.5 rounded-full">
            <Sparkles className="w-4 h-4" />
            Convocatoria abierta — Pilotos 2026
          </div>
          <h2 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
            ¿Quieres ser parte del piloto?
          </h2>
          <p className="text-slate-500 dark:text-slate-400 leading-relaxed max-w-xl mx-auto">
            Estamos preparando pilotos acotados con docentes y equipos educativos. Si te interesa probar Profe A+ en tu curso o establecimiento, escríbenos para evaluar juntos cómo comenzar.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href="mailto:contacto@profea.cl?subject=Inter%C3%A9s%20en%20piloto%20PROFEA&body=Hola%2C%20me%20interesa%20participar%20en%20el%20piloto%20de%20PROFEA.%0A%0ANombre%3A%0ACargo%3A%0AEstablecimiento%3A%0ACurso%2Fs%20a%20pilotear%3A"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-sm transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              Quiero participar en el piloto
            </a>
            <AuthModalTrigger
              mode="signup"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Crear cuenta gratis
            </AuthModalTrigger>
          </div>
          <p className="text-xs text-slate-400">
            Sin compromisos. Sin tarjeta de crédito. Piloto acotado y acompañado.
          </p>
        </div>
      </section>

      {/* ═══ FAQ ═══ */}
      <section className="py-16 md:py-24 px-6 bg-slate-50 dark:bg-slate-900/50">
        <div className="max-w-2xl mx-auto">
          <h2 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white text-center mb-10">
            Preguntas frecuentes
          </h2>
          <div className="space-y-4">
            {FAQ.map((item) => (
              <div key={item.q} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{item.q}</p>
                <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ FINAL CTA ═══ */}
      <section className="py-20 md:py-28 px-6 bg-slate-900 dark:bg-slate-950 relative overflow-hidden">
        <div className="absolute top-[-50%] left-[-20%] w-[600px] h-[600px] bg-indigo-600/10 rounded-full blur-[100px] pointer-events-none" />
        <div className="absolute bottom-[-50%] right-[-20%] w-[500px] h-[500px] bg-violet-600/10 rounded-full blur-[100px] pointer-events-none" />

        <div className="max-w-3xl mx-auto text-center relative z-10 space-y-6">
          <h2 className="text-3xl md:text-5xl font-black text-white leading-tight">
            Tu próximo fin de semana<br />
            puede ser diferente.
          </h2>
          <p className="text-lg text-slate-400 max-w-xl mx-auto">
            Deja que Profe A+ se encargue de la carga administrativa. Tú enfócate en lo que importa: tus alumnos.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/app/demo-piloto"
              className="group inline-flex items-center gap-3 px-8 py-4 text-base font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-full transition-all duration-200 shadow-xl"
            >
              <PlayCircle className="w-5 h-5" />
              Ver demo piloto
            </Link>
            <Link
              href="/signup"
              className="group inline-flex items-center gap-3 px-8 py-4 text-base font-bold text-slate-900 bg-white rounded-full hover:scale-105 transition-all duration-200 shadow-2xl shadow-white/10"
            >
              Crear cuenta gratis
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>
          <div className="flex items-center justify-center gap-6 pt-2">
            <a
              href="mailto:contacto@profea.cl?subject=Inter%C3%A9s%20en%20piloto%20PROFEA"
              className="text-sm text-slate-400 hover:text-white transition-colors"
            >
              Solicitar piloto →
            </a>
            <Link href="/login" className="text-sm text-slate-400 hover:text-white transition-colors">
              Ya tengo cuenta →
            </Link>
          </div>
          <p className="text-sm text-slate-500">
            Sin tarjeta de crédito · Demo con datos ficticios disponible
          </p>
        </div>
      </section>

      {/* ═══ FOOTER ═══ */}
      <footer className="py-8 bg-white dark:bg-slate-950 border-t border-slate-100 dark:border-slate-900">
        <div className="max-w-6xl mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-2 grayscale opacity-70 hover:grayscale-0 hover:opacity-100 transition-all">
            <BrandLogo
              href="/app"
              imageClassName="max-h-16 max-w-[180px]"
            />
          </div>
          <div className="flex items-center gap-6 text-sm text-slate-400">
            <Link href="/privacidad" className="hover:text-slate-600 dark:hover:text-slate-200 transition-colors">
              Privacidad
            </Link>
            <Link href="/terminos" className="hover:text-slate-600 dark:hover:text-slate-200 transition-colors">
              Términos
            </Link>
            <Link href="/app/demo-piloto" className="hover:text-slate-600 dark:hover:text-slate-200 transition-colors">
              Demo piloto
            </Link>
          </div>
          <p className="text-sm text-slate-400">
            © {new Date().getFullYear()} Profe A+ · Ecosistema global para potenciar a los docentes.
          </p>
        </div>
      </footer>
    </div>
  );
}
