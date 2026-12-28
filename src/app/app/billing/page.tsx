import { ProfeaPlusPlanCard } from "@/components/subscription/profea-plus-plan-card";
import { ProfeaPlusModuleFlow } from "@/components/subscription/profea-plus-module-flow";
import { ProfeaPlusBenefitsGrid } from "@/components/subscription/profea-plus-benefits-grid";
import { ProfeaPlusFAQ } from "@/components/subscription/profea-plus-faq";
import { Sparkles, FileStack, LayoutDashboard, Clock, Layers, Blocks, RefreshCw, Zap } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getUserPlan } from "@/lib/entitlement-service";
import { parseSupportedCountry } from "@/lib/auth/account-country";

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [currentPlan, profile] = await Promise.all([
    getUserPlan(user?.id ?? ""),
    user ? supabase.from("profiles").select("country_code").eq("user_id", user.id).maybeSingle() : null,
  ]);
  // El cobro actual es en pesos chilenos: solo una cuenta de otro país ve el precio en dólares.
  const showChilePrice = parseSupportedCountry(profile?.data?.country_code) !== "MX";

  return (
    <div className="space-y-24 max-w-[1200px] mx-auto pb-24">
      {/* 1. Hero Section */}
      <section className="text-center space-y-6 pt-12 pb-6 px-4">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 text-primary font-medium text-sm mb-4">
          <Sparkles className="w-4 h-4" />
          <span className="font-semibold">Nuevo</span>
        </div>
        
        <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight max-w-4xl mx-auto text-balance">
          Profe A+ <br className="hidden md:block" />
          <span className="text-muted-foreground font-semibold text-2xl md:text-4xl block mt-4">
            Un solo plan para organizar, crear y conectar tu trabajo docente.
          </span>
        </h1>
        
        <p className="text-lg md:text-xl text-muted-foreground max-w-3xl mx-auto text-balance mt-6">
          Planifica clases, prepara pruebas, crea evaluaciones, genera recursos y da seguimiento a tus estudiantes desde un mismo ecosistema conectado.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-6">
          <span className="px-4 py-2 bg-muted rounded-full text-sm font-medium border text-muted-foreground flex items-center gap-2">
            <Layers className="w-4 h-4" /> Acceso mensual simple
          </span>
          <span className="px-4 py-2 bg-muted rounded-full text-sm font-medium border text-muted-foreground flex items-center gap-2">
            <Zap className="w-4 h-4" /> IA con uso justo
          </span>
        </div>
      </section>

      {/* 2. Pricing Card (Central) */}
      <section className="px-4">
        <ProfeaPlusPlanCard showChilePrice={showChilePrice} currentPlan={currentPlan} />
        <div className="text-center mt-6 text-sm text-muted-foreground max-w-lg mx-auto">
          La IA apoya el trabajo docente. Cada resultado debe ser revisado y validado por el profesor antes de usarse en el aula.
        </div>
      </section>

      {/* 3. Interconexión entre módulos */}
      <section className="bg-card border rounded-3xl p-8 md:p-12 shadow-sm">
        <ProfeaPlusModuleFlow />
      </section>

      {/* 4. Beneficios Principales Grid */}
      <section className="px-4 space-y-10">
        <div className="text-center space-y-3">
          <h2 className="text-3xl font-bold tracking-tight">Todo lo que necesitas en un solo lugar</h2>
          <p className="text-muted-foreground max-w-2xl mx-auto text-balance">
            Deja de usar herramientas dispersas. Profe A+ consolida tu trabajo para que ahorres tiempo de verdad.
          </p>
        </div>
        <ProfeaPlusBenefitsGrid />
      </section>

      {/* 5. Antes vs Con Profe A+ */}
      <section className="px-4">
        <div className="max-w-4xl mx-auto bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/20 dark:to-indigo-950/20 rounded-3xl p-8 md:p-12 border shadow-sm">
          <h3 className="text-2xl font-bold text-center mb-10">La diferencia de un ecosistema conectado</h3>
          
          <div className="grid md:grid-cols-2 gap-8 md:gap-12">
            <div className="space-y-6">
              <h4 className="text-lg font-semibold flex items-center gap-2 text-muted-foreground">
                <FileStack className="w-5 h-5" /> Trabajo manual disperso
              </h4>
              <ul className="space-y-4">
                {[
                  "Documentos separados y desordenados",
                  "Repetir información una y otra vez",
                  "Pruebas redactadas desde cero",
                  "Seguimiento en hojas sueltas",
                  "Tiempo perdido formateando",
                  "IA aislada tipo chat"
                ].map((item, i) => (
                  <li key={i} className="flex items-start gap-3 text-muted-foreground">
                    <div className="w-1.5 h-1.5 rounded-full bg-red-400 mt-2 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-6">
              <h4 className="text-lg font-semibold flex items-center gap-2 text-primary">
                <LayoutDashboard className="w-5 h-5" /> Con Profe A+
              </h4>
              <ul className="space-y-4">
                {[
                  "Flujo conectado y ordenado",
                  "Reutilizar lo ya creado fácilmente",
                  "Evaluaciones desde planificación",
                  "Reportes organizados e inteligentes",
                  "Exportaciones listas en DOCX/PDF",
                  "IA dentro de un sistema docente"
                ].map((item, i) => (
                  <li key={i} className="flex items-start gap-3 font-medium">
                    <div className="w-1.5 h-1.5 rounded-full bg-green-500 mt-2 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Uso Justo de IA */}
      <section className="px-4">
        <div className="max-w-3xl mx-auto text-center space-y-6 bg-muted/30 p-8 rounded-3xl border">
          <RefreshCw className="w-10 h-10 mx-auto text-primary" />
          <h3 className="text-2xl font-bold">Uso justo de IA garantizado</h3>
          <p className="text-muted-foreground leading-relaxed">
            Profe A+ funciona con uso justo de IA para mantener una experiencia estable, rápida y sostenible para todos los docentes. 
            <br className="hidden md:block" />
            Cuando una función avanzada alcance su límite temporal, podrás seguir trabajando con funciones simples, editar materiales, revisar tus recursos y exportar documentos sin interrupciones.
          </p>
        </div>
      </section>

      {/* 7. FAQ */}
      <section className="px-4">
        <ProfeaPlusFAQ />
      </section>
    </div>
  );
}
