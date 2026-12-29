"use client";

import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Loader2, Sparkles, AlertCircle, CheckCircle } from "lucide-react";
import { saveStyleProfile, generateStyleProfile } from "@/app/actions/style";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

// En producción Next reemplaza el mensaje de un error del servidor por un texto técnico en inglés.
function isHiddenServerError(message: string) {
  return /Server Components render|Minified React error/.test(message);
}

interface StyleProfileWizardProps {
  onPlanLimitReached?: () => void;
}

export function StyleProfileWizard({ onPlanLimitReached }: StyleProfileWizardProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [samples, setSamples] = useState("");
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [analyzedProfile, setAnalyzedProfile] = useState<any>(null);
  const idempotencyKeyRef = useRef<string | null>(null);
  const lastPayloadRef = useRef<string | null>(null);

  function requireAuth(): boolean {
    if (isLoading) {
      toast.info("Verificando sesión. Intenta nuevamente en un momento.");
      return false;
    }
    if (!isAuthenticated) {
      setAuthDialogOpen(true);
      return false;
    }
    return true;
  }

  async function handleAnalyze() {
    if (!requireAuth()) return;
    if (samples.length < 100) {
      toast.error("Por favor ingresa más texto para poder analizar tu estilo correctamente (mínimo recomendado: 1 párrafo).");
      return;
    }

    setAnalyzing(true);

    const currentPayload = JSON.stringify({ samples });
    if (!idempotencyKeyRef.current || lastPayloadRef.current !== currentPayload) {
      idempotencyKeyRef.current = crypto.randomUUID();
      lastPayloadRef.current = currentPayload;
    }
    const currentKey = idempotencyKeyRef.current;

    try {
      const data = await generateStyleProfile(samples, { idempotencyKey: currentKey });
      
      setAnalyzedProfile(data);
      toast.success("¡Estilo analizado exitosamente!");
      idempotencyKeyRef.current = null;
      lastPayloadRef.current = null;
    } catch (e) {
      if (isAuthError(e)) {
        setAuthDialogOpen(true);
        return;
      }
      const eMsg = e instanceof Error ? e.message : "";
      if (eMsg.includes("límite de tu plan") && onPlanLimitReached) {
        onPlanLimitReached();
      } else if (isHiddenServerError(eMsg)) {
        toast.error(
          "No pudimos analizar tu estilo. Revisa que el texto no tenga nombres ni RUT e inténtalo de nuevo; si vuelve a fallar, vuelve a iniciar sesión.",
        );
      } else {
        toast.error(eMsg || "Ocurrió un error inesperado al analizar el estilo.");
      }
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleSave() {
    if (!requireAuth()) return;
    if (!analyzedProfile) return;

    setLoading(true);
    try {
      await saveStyleProfile(analyzedProfile);
      toast.success("Perfil de estilo guardado. ¡Ya puedes generar informes con tu toque!");
      router.refresh();
    } catch (err: unknown) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      const error = err as Error;
      toast.error(error.message || "Error al guardar el perfil en la base de datos.");
    } finally {
      setLoading(false);
    }
  }

  const authDialog = (
    <AuthRequiredDialog open={authDialogOpen} onOpenChange={setAuthDialogOpen} featureName="perfil de estilo docente con IA" />
  );

  if (analyzedProfile) {
    return (
      <>
        {authDialog}
      <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300">
        <Card className="border-green-200 shadow-sm">
          <CardHeader className="bg-green-50/50 dark:bg-green-950/30 rounded-t-xl border-b border-green-100 dark:border-green-900 pb-4">
            <div className="flex items-center gap-2 text-green-700">
              <Sparkles className="w-5 h-5" />
              <CardTitle>¡Este es tu Perfil de Estilo!</CardTitle>
            </div>
            <CardDescription className="text-green-600/80">
              La IA ha analizado tus textos. Si estás de acuerdo con este resumen, guárdalo para usarlo en el futuro.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div>
                  <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-1">Tono General</h4>
                  <p className="font-medium text-foreground border-l-2 border-blue-500 pl-3">{analyzedProfile.tone}</p>
                </div>
                <div>
                  <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-1">Nivel de Formalidad</h4>
                  <p className="font-medium text-foreground border-l-2 border-blue-500 pl-3 capitalize">{analyzedProfile.formality}</p>
                </div>
                <div>
                  <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-1">Frases Comunes</h4>
                  <ul className="list-disc list-inside text-foreground space-y-1">
                    {analyzedProfile.common_phrases?.map((p: string, i: number) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="space-y-4 bg-muted p-4 rounded-lg border border-border">
                <div>
                  <h4 className="font-semibold text-sm text-green-600 uppercase tracking-wider mb-2 flex items-center gap-1">
                    🟢 Qué Hacer (Do&apos;s)
                  </h4>
                  <ul className="list-disc list-inside text-foreground space-y-1 text-sm">
                    {analyzedProfile.dos?.map((d: string, i: number) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
                <div className="pt-2 border-t">
                  <h4 className="font-semibold text-sm text-red-600 uppercase tracking-wider mb-2 flex items-center gap-1">
                    🔴 Qué Evitar (Dont&apos;s)
                  </h4>
                  <ul className="list-disc list-inside text-foreground space-y-1 text-sm">
                    {analyzedProfile.donts?.map((d: string, i: number) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex justify-between border-t border-border bg-muted/50 pt-6">
            <Button type="button" variant="outline" onClick={() => setAnalyzedProfile(null)}>
              Volver Atrás e Intentar de Nuevo
            </Button>
            <Button type="button" onClick={handleSave} disabled={loading} className="gap-2">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
              Guardar este Estilo
            </Button>
          </CardFooter>
        </Card>
      </div>
      </>
    );
  }

  return (
    <>
      {authDialog}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Aprende mi estilo de redacción</CardTitle>
        <CardDescription>
          Pega aquí fragmentos de informes, correos o retroalimentaciones que hayas escrito antes a tus alumnos o apoderados. Cuanto más texto pegues, mejor entenderá la IA cómo te expresas.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <Textarea 
            placeholder="Ejemplo: Estimado apoderado, el alumno ha demostrado un gran avance en matemáticas este semestre. Sin embargo, sugiero reforzar la lectura comprensiva en casa... (pega varios textos si es posible)"
            className="min-h-[250px] resize-none text-base"
            value={samples}
            onChange={(e) => setSamples(e.target.value)}
          />
          <div className="flex items-start gap-2 text-sm text-amber-600 bg-amber-50 p-3 rounded-md border border-amber-200/50">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <p>
              <strong>Privacidad:</strong> Estos textos solo se usan para extraer un perfil lingüístico anónimo (tono, formalidad). No ingreses datos personales sensibles de tus alumnos reales.
            </p>
          </div>
        </div>
      </CardContent>
      <CardFooter className="flex justify-end">
        <Button
          type="button"
          onClick={handleAnalyze}
          disabled={analyzing || samples.length < 50}
          className="w-full sm:w-auto gap-2"
        >
          {analyzing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Analizando Textos...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Analizar mi Estilo de Redacción
            </>
          )}
        </Button>
        </CardFooter>
      </Card>
    </>
  );
}
