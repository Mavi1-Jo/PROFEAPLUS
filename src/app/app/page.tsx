import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getMonthlyUsage } from "@/lib/usage";
import { getPlanLimits, PlanType } from "@/lib/plans";
import Link from "next/link";
import { FileText, CheckSquare, MessageSquare, Users, PenTool, Sparkles, Info, PlayCircle, ArrowRight, CheckCircle2 } from "lucide-react";

export default async function AppDashboard() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  let coursesCount = 0;
  let studentsCount = 0;
  let documentsCount = 0;
  let assessmentsCount = 0;
  let messagesCount = 0;
  let plan: PlanType = "free";
  let planName = "Free";
  let used = 0;
  let usagePercent = 0;
  let displayName = "Profe";

  if (user) {
    const [
      { count: cc },
      { count: sc },
      { count: dc },
      { count: ac },
      { count: mc },
      { data: profile },
    ] = await Promise.all([
      supabase.from("courses").select("*", { count: "exact", head: true }),
      supabase.from("students").select("*", { count: "exact", head: true }),
      supabase.from("documents").select("*", { count: "exact", head: true }),
      supabase.from("assessments").select("*", { count: "exact", head: true }),
      supabase.from("messages").select("*", { count: "exact", head: true }),
      supabase.from("profiles").select("plan, display_name").eq("user_id", user.id).single(),
    ]);

    coursesCount = cc ?? 0;
    studentsCount = sc ?? 0;
    documentsCount = dc ?? 0;
    assessmentsCount = ac ?? 0;
    messagesCount = mc ?? 0;
    plan = (profile?.plan || "free") as PlanType;
    const limits = getPlanLimits(plan);
    planName = limits.name;
    used = await getMonthlyUsage(user.id);
    usagePercent = Math.min((used / limits.limit) * 100, 100);
    displayName = profile?.display_name || "Profe";
  }

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Buenos días" : hour < 18 ? "Buenas tardes" : "Buenas noches";

  const quickAccess = [
    {
      name: "Generar Informe",
      description: "Crea un informe con tu estilo personal",
      href: "/app/informes",
      icon: FileText,
      color: "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800",
      stat: `${documentsCount} generados`,
    },
    {
      name: "Evaluar Trabajo",
      description: "Usa rúbricas y deja que la IA te sugiera",
      href: "/app/evaluar",
      icon: CheckSquare,
      color: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800",
      stat: `${assessmentsCount} evaluaciones`,
    },
    {
      name: "Mensaje a Apoderado",
      description: "Redacta un mensaje con el tono adecuado",
      href: "/app/comunicaciones",
      icon: MessageSquare,
      color: "bg-violet-50 dark:bg-violet-950/40 text-violet-600 dark:text-violet-400 border-violet-200 dark:border-violet-800",
      stat: `${messagesCount} enviados`,
    },
    {
      name: "Gestionar Cursos",
      description: "Administra tus cursos y alumnos",
      href: "/app/cursos",
      icon: Users,
      color: "bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800",
      stat: `${coursesCount} cursos · ${studentsCount} alumnos`,
    },
  ];

  return (
    <div className="space-y-8 max-w-5xl mx-auto animate-fade-in">
      {/* Demo banner for unauthenticated users */}
      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Vista previa.</strong> Explora PROFEA sin necesidad de cuenta. Al usar cualquier función, te pediremos que{" "}
            <Link href="/signup" className="text-primary underline font-medium">crees tu cuenta gratis</Link>.
          </p>
        </div>
      )}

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
      {user && (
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
                {used} / {getPlanLimits(plan).limit} acciones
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
      )}

      {/* Onboarding for new authenticated users with no courses */}
      {user && coursesCount === 0 && (
        <Card className="border-2 border-primary/30 bg-primary/5">
          <CardContent className="pt-6 pb-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="text-base font-semibold text-foreground">
                  ¡Bienvenido a PROFEA! Configura tu espacio en 5 pasos.
                </p>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Aún no tienes cursos. Sigue estos pasos para comenzar a trabajar.
                </p>
              </div>
            </div>
            <div className="space-y-2">
              {[
                { label: "Crea tu primer curso", href: "/app/cursos" },
                { label: "Agrega estudiantes al curso", href: "/app/cursos" },
                { label: "Crea una evaluación", href: "/app/evaluaciones" },
                { label: "Genera tu primer informe pedagógico", href: "/app/informes" },
                { label: "Revisa la calidad antes de usar el contenido", href: "/app/revision-pedagogica" },
              ].map((step) => (
                <Link
                  key={step.label}
                  href={step.href}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-4 py-2.5 hover:bg-accent transition-colors group"
                >
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="w-4 h-4 text-muted-foreground/40 group-hover:text-primary transition-colors" />
                    <span className="text-sm font-medium text-foreground">{step.label}</span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                </Link>
              ))}
            </div>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 pt-1">
              <Link
                href="/app/demo-piloto"
                className="flex items-center gap-1.5 text-sm text-primary font-medium hover:underline"
              >
                <PlayCircle className="w-4 h-4" />
                Ver demo piloto
              </Link>
              <Link
                href="/app/cursos"
                className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
              >
                <ArrowRight className="w-4 h-4" />
                Ir a Cursos
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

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

      {/* Subtle demo link for users with courses */}
      {user && coursesCount > 0 && (
        <p className="text-xs text-muted-foreground text-right -mt-4">
          ¿Quieres mostrar PROFEA a alguien?{" "}
          <Link href="/app/demo-piloto" className="text-primary hover:underline inline-flex items-center gap-1">
            <PlayCircle className="w-3 h-3" /> Ver demo piloto
          </Link>
        </p>
      )}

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
