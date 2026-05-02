import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getMonthlyUsage } from "@/lib/usage";
import { getPlanLimits, PlanType } from "@/lib/plans";
import Link from "next/link";
import { FileText, CheckSquare, MessageSquare, Users, PenTool, Sparkles } from "lucide-react";
import { PublicAppEmptyState } from "@/components/auth/public-app-empty-state";

export default async function AppDashboard() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return (
      <PublicAppEmptyState
        title="Bienvenido a PROFEA"
        description="Tu asistente pedagógico con IA. Crea una cuenta gratis para gestionar cursos, evaluaciones, alertas y generar informes con inteligencia artificial."
        featureList={[
          "Gestiona cursos y alumnos",
          "Genera informes con tu estilo personal",
          "Detecta alertas y genera pendientes",
          "Redacta mensajes a apoderados con IA",
          "Resumen semanal narrativo automático",
        ]}
      />
    );
  }

  // Fetch stats in parallel
  const [
    { count: coursesCount },
    { count: studentsCount },
    { count: documentsCount },
    { count: assessmentsCount },
    { count: messagesCount },
    { data: profile },
  ] = await Promise.all([
    supabase.from("courses").select("*", { count: "exact", head: true }),
    supabase.from("students").select("*", { count: "exact", head: true }),
    supabase.from("documents").select("*", { count: "exact", head: true }),
    supabase.from("assessments").select("*", { count: "exact", head: true }),
    supabase.from("messages").select("*", { count: "exact", head: true }),
    supabase.from("profiles").select("plan, display_name").eq("user_id", user.id).single(),
  ]);

  const plan = (profile?.plan || "free") as PlanType;
  const { limit, name: planName } = getPlanLimits(plan);
  const used = user ? await getMonthlyUsage(user.id) : 0;
  const usagePercent = Math.min((used / limit) * 100, 100);

  // Greeting based on time of day
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Buenos días" : hour < 18 ? "Buenas tardes" : "Buenas noches";
  const displayName = profile?.display_name || "Profe";

  const quickAccess = [
    {
      name: "Generar Informe",
      description: "Crea un informe con tu estilo personal",
      href: "/app/informes",
      icon: FileText,
      color: "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800",
      stat: `${documentsCount ?? 0} generados`,
    },
    {
      name: "Evaluar Trabajo",
      description: "Usa rúbricas y deja que la IA te sugiera",
      href: "/app/evaluar",
      icon: CheckSquare,
      color: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800",
      stat: `${assessmentsCount ?? 0} evaluaciones`,
    },
    {
      name: "Mensaje a Apoderado",
      description: "Redacta un mensaje con el tono adecuado",
      href: "/app/comunicaciones",
      icon: MessageSquare,
      color: "bg-violet-50 dark:bg-violet-950/40 text-violet-600 dark:text-violet-400 border-violet-200 dark:border-violet-800",
      stat: `${messagesCount ?? 0} enviados`,
    },
    {
      name: "Gestionar Cursos",
      description: "Administra tus cursos y alumnos",
      href: "/app/cursos",
      icon: Users,
      color: "bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800",
      stat: `${coursesCount ?? 0} cursos · ${studentsCount ?? 0} alumnos`,
    },
  ];

  return (
    <div className="space-y-8 max-w-5xl mx-auto animate-fade-in">
      {/* Greeting */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          {greeting}, {displayName} <span className="inline-block animate-wiggle">👋</span>
        </h1>
        <p className="text-muted-foreground mt-1 text-lg">
          ¿En qué te puedo ayudar hoy?
        </p>
      </div>

      {/* Usage bar */}
      <Card className="border-primary/20">
        <CardContent className="pt-5 pb-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              <span className="text-sm font-medium">
                Uso mensual — Plan {planName}
              </span>
            </div>
            <span className="text-sm text-muted-foreground">
              {used} / {limit} acciones
            </span>
          </div>
          <Progress value={usagePercent} className="h-2" />
          {usagePercent >= 80 && (
            <p className="text-xs text-amber-600 mt-2">
              ⚠️ Te queda poco uso este mes.{" "}
              <Link href="/app/billing" className="underline font-medium">
                Mejorar plan
              </Link>
            </p>
          )}
        </CardContent>
      </Card>

      {/* Quick Access */}
      <div>
        <h2 className="text-lg font-semibold text-foreground mb-4">Accesos Rápidos</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          {quickAccess.map((item) => (
            <Link key={item.name} href={item.href}>
              <Card className={`h-full border hover:shadow-md transition-all group cursor-pointer ${item.color.split(" ").slice(2).join(" ")}`}>
                <CardHeader className="pb-2">
                  <div className="flex items-center gap-3">
                    <div className={`p-2.5 rounded-xl ${item.color.split(" ").slice(0, 2).join(" ")}`}>
                      <item.icon className="w-5 h-5" />
                    </div>
                    <div>
                      <CardTitle className="text-base group-hover:text-primary transition-colors">
                        {item.name}
                      </CardTitle>
                      <p className="text-xs text-muted-foreground mt-0.5">{item.description}</p>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-xs font-medium text-muted-foreground">{item.stat}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </div>

      {/* Style Profile reminder */}
      <Card className="bg-gradient-to-r from-primary/5 to-primary/10 border-primary/20">
        <CardContent className="pt-5 pb-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-primary/10">
            <PenTool className="w-6 h-6 text-primary" />
          </div>
          <div className="flex-1">
            <h3 className="font-semibold text-sm">Tu Estilo de Redacción</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Configura tu perfil para que los informes y mensajes suenen como tú.
            </p>
          </div>
          <Link
            href="/app/estilo"
            className="text-sm font-medium text-primary hover:underline whitespace-nowrap"
          >
            Configurar →
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
