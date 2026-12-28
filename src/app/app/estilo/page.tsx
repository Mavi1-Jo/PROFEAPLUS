import { getActiveStyleProfile } from "@/app/actions/style";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StyleProfileWizard } from "@/components/style/style-profile-wizard";
import { Info, PenTool, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";

export default async function EstiloPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const profile = user ? await getActiveStyleProfile() : null;

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
          <PenTool className="w-8 h-8" /> Mi estilo de redacción
        </h1>
        <p className="text-muted-foreground mt-2">
          Enseña a Profe A+ cómo escribes para que tus informes y comunicaciones suenen como tú.
        </p>
      </div>

      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Vista previa.</strong> Aquí configurarás tu perfil de estilo para que la IA redacte con tu voz.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">Crea tu cuenta gratis</AuthModalTrigger>
            {" "}para analizar tus textos y personalizar Profe A+.
          </p>
        </div>
      )}

      {profile ? (
        <div className="space-y-6">
          <Card className="border-blue-200 shadow-sm">
            <CardHeader className="bg-blue-50/50 rounded-t-xl border-b border-blue-100 dark:border-blue-900/60 dark:bg-blue-950/30">
              <div className="flex items-center gap-2 text-blue-700 dark:text-blue-300">
                <Sparkles className="w-5 h-5" />
                <CardTitle>Tu Perfil de Estilo Actual</CardTitle>
              </div>
              <CardDescription className="text-blue-600/80 dark:text-blue-300/80">
                Este es el resumen que la IA usa para redactar con tu voz.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
              <div className="grid md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div>
                    <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-1">Tono General</h4>
                    <p className="font-medium text-foreground border-l-2 border-blue-500 pl-3">{profile.style_summary.tone}</p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-1">Nivel de Formalidad</h4>
                    <p className="font-medium text-foreground border-l-2 border-blue-500 pl-3 capitalize">{profile.style_summary.formality}</p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-1">Frases Comunes</h4>
                    <ul className="list-disc list-inside text-foreground space-y-1">
                      {profile.style_summary.common_phrases?.map((p: string, i: number) => (
                        <li key={i}>{p}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div className="space-y-4 bg-muted p-4 rounded-lg border">
                  <div>
                    <h4 className="font-semibold text-sm text-green-600 uppercase tracking-wider mb-2">🟢 Qué Hacer</h4>
                    <ul className="list-disc list-inside text-foreground space-y-1 text-sm">
                      {profile.style_summary.dos?.map((d: string, i: number) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="pt-2 border-t">
                    <h4 className="font-semibold text-sm text-red-600 uppercase tracking-wider mb-2">🔴 Qué Evitar</h4>
                    <ul className="list-disc list-inside text-foreground space-y-1 text-sm">
                      {profile.style_summary.donts?.map((d: string, i: number) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="border-t pt-6">
            <h3 className="text-lg font-semibold mb-2 text-gray-700">¿Quieres actualizar tu estilo?</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Puedes volver a analizar tus textos si sientes que tu forma de redactar ha cambiado.
            </p>
            <StyleProfileWizard />
          </div>
        </div>
      ) : (
        <StyleProfileWizard />
      )}
    </div>
  );
}
