import { resolvePublicConsentLink } from "@/app/actions/consent";
import { PublicConsentForm } from "@/components/consent/public-consent-form";
import { ShieldCheck, HelpCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import Link from "next/link";

interface ConsentPageProps {
  params: Promise<{ token: string }>;
}

export const dynamic = "force-dynamic";

export default async function PublicConsentPage({ params }: ConsentPageProps) {
  const { token } = await params;
  const res = await resolvePublicConsentLink(token);

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900 flex flex-col justify-between p-4 sm:p-6 lg:p-8">
      {/* Top Brand Bar */}
      <header className="max-w-md mx-auto w-full flex items-center justify-between py-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-sm font-bold text-sm">
            A+
          </div>
          <span className="font-semibold text-sm tracking-tight text-foreground">
            PROFE A+
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Canal Seguro</span>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-md mx-auto w-full my-auto py-6">
        {!res.success || !res.data ? (
          <Card className="border-border shadow-md">
            <CardHeader className="text-center pb-2">
              <div className="w-12 h-12 rounded-full bg-muted mx-auto flex items-center justify-center mb-2 text-muted-foreground">
                <HelpCircle className="w-6 h-6" />
              </div>
              <CardTitle className="text-xl">Enlace no encontrado</CardTitle>
              <CardDescription>
                La dirección de confirmación no es válida o ha sido dada de baja.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-center text-sm text-muted-foreground py-4 space-y-3">
              <p>
                Por favor, verifique que copió el enlace completo o solicite al profesor/a del estudiante que le comparta un enlace nuevo.
              </p>
              <div className="pt-2">
                <Link
                  href="/"
                  className="text-xs text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 hover:underline"
                >
                  Ir al inicio de Profe A+
                </Link>
              </div>
            </CardContent>
          </Card>
        ) : (
          <PublicConsentForm token={token} data={res.data} />
        )}
      </main>

      {/* Footer */}
      <footer className="max-w-md mx-auto w-full text-center py-4 text-xs text-muted-foreground">
        <p>© {new Date().getFullYear()} PROFE A+ • Sistema Docente Protegido</p>
      </footer>
    </div>
  );
}
