import Link from "next/link";
import { ArrowRight, BrainCircuit, Clock, Zap, Shield } from "lucide-react";
import { TypewriterDemo } from "@/components/landing/typewriter-demo";
import { FeatureShowcase } from "@/components/landing/feature-showcase";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 overflow-x-hidden">

      {/* ═══ NAVBAR ═══ */}
      <nav className="fixed top-0 w-full z-50 bg-white/80 dark:bg-slate-950/80 backdrop-blur-lg border-b border-slate-100 dark:border-slate-900">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BrainCircuit className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
            <span className="font-bold text-lg text-slate-900 dark:text-white tracking-tight">PROFEA</span>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/login" className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors">
              Iniciar Sesión
            </Link>
            <Link href="/signup" className="text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 px-4 py-2 rounded-lg transition-all hover:shadow-lg hover:shadow-indigo-500/25">
              Probar Gratis
            </Link>
          </div>
        </div>
      </nav>

      {/* ═══ HERO: EMOTIONAL HOOK ═══ */}
      <section className="pt-32 pb-8 md:pt-44 md:pb-16 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <p className="text-sm font-semibold text-indigo-600 dark:text-indigo-400 tracking-widest uppercase mb-6 animate-in fade-in duration-700">
            Para profesores que ya no dan más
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
            PROFEA escribe como tú. Aprende tu estilo, conoce a tus alumnos, y genera los informes, rúbricas y comunicaciones que te roban el fin de semana.
          </p>
          <div className="mt-10 animate-in fade-in slide-in-from-bottom-8 duration-1000 delay-400">
            <Link
              href="/app"
              className="group inline-flex items-center gap-3 px-8 py-4 text-base font-bold text-white bg-slate-900 dark:bg-white dark:text-slate-900 rounded-full hover:scale-105 transition-all duration-200 shadow-xl shadow-slate-900/10 dark:shadow-white/10"
            >
              Empezar — es gratis
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>
        </div>
      </section>

      {/* ═══ LIVE DEMO: Typewriter ═══ */}
      <section className="py-12 md:py-20 px-6">
        <div className="max-w-4xl mx-auto">
          <TypewriterDemo />
        </div>
      </section>

      {/* ═══ PAIN POINTS: 3 pillars ═══ */}
      <section className="py-16 md:py-24 px-6 bg-slate-50 dark:bg-slate-900/50">
        <div className="max-w-5xl mx-auto">
          <div className="grid md:grid-cols-3 gap-8 md:gap-12">
            <div className="text-center md:text-left">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-indigo-100 dark:bg-indigo-900/50 mb-4">
                <Clock className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                8 horas al mes
              </h3>
              <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                Es lo que un profesor promedio gasta solo en informes de notas. PROFEA lo reduce a minutos.
              </p>
            </div>
            <div className="text-center md:text-left">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-violet-100 dark:bg-violet-900/50 mb-4">
                <Zap className="w-6 h-6 text-violet-600 dark:text-violet-400" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                No suena a robot
              </h3>
              <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                La IA aprende tus muletillas, tu tono y tu nivel de formalidad. Los textos suenan a ti, no a ChatGPT.
              </p>
            </div>
            <div className="text-center md:text-left">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-emerald-100 dark:bg-emerald-900/50 mb-4">
                <Shield className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                Tú tienes el control
              </h3>
              <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                Nada se envía sin tu aprobación. Revisa, edita y corrige antes de entregar. La IA propone, tú decides.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ FEATURE SHOWCASE (Interactive tabs) ═══ */}
      <section className="py-16 md:py-24 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold text-slate-900 dark:text-white">
              Todo lo que haces a mano,<br className="hidden sm:block" />
              <span className="text-indigo-600 dark:text-indigo-400"> automatizado.</span>
            </h2>
          </div>
          <FeatureShowcase />
        </div>
      </section>

      {/* ═══ FINAL CTA ═══ */}
      <section className="py-20 md:py-28 px-6 bg-slate-900 dark:bg-slate-950 relative overflow-hidden">
        {/* Subtle gradient orbs */}
        <div className="absolute top-[-50%] left-[-20%] w-[600px] h-[600px] bg-indigo-600/10 rounded-full blur-[100px] pointer-events-none" />
        <div className="absolute bottom-[-50%] right-[-20%] w-[500px] h-[500px] bg-violet-600/10 rounded-full blur-[100px] pointer-events-none" />

        <div className="max-w-3xl mx-auto text-center relative z-10">
          <h2 className="text-3xl md:text-5xl font-black text-white leading-tight">
            Tu próximo fin de semana<br />
            puede ser diferente.
          </h2>
          <p className="mt-6 text-lg text-slate-400 max-w-xl mx-auto">
            Deja que PROFEA se encargue de la carga administrativa. Tú enfócate en lo que importa: tus alumnos.
          </p>
          <div className="mt-10">
            <Link
              href="/app"
              className="group inline-flex items-center gap-3 px-10 py-5 text-lg font-bold text-slate-900 bg-white rounded-full hover:scale-105 transition-all duration-200 shadow-2xl shadow-white/10"
            >
              Crear mi cuenta gratis
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>
          <p className="mt-4 text-sm text-slate-500">
            Sin tarjeta de crédito · Configuración en 2 minutos
          </p>
        </div>
      </section>

      {/* ═══ FOOTER ═══ */}
      <footer className="py-8 bg-white dark:bg-slate-950 border-t border-slate-100 dark:border-slate-900">
        <div className="max-w-6xl mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-2">
            <BrainCircuit className="w-5 h-5 text-slate-400" />
            <span className="font-semibold text-slate-700 dark:text-slate-300">PROFEA</span>
          </div>
          <p className="text-sm text-slate-400">
            © {new Date().getFullYear()} PROFEA · Hecho en Chile para profesores de Chile.
          </p>
        </div>
      </footer>
    </div>
  );
}
