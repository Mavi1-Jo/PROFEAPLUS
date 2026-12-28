import { requireAdmin } from "@/lib/admin-access";
import { runAdminAiDiagnostics } from "@/app/actions/admin-ai-diagnostics";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertCircle, CheckCircle, Info, Server, Key, Brain, Cpu, Clock } from "lucide-react";

export default async function AdminAiDiagnosticsPage() {
  await requireAdmin();

  let diagnosticResult;
  let diagnosticError;

  try {
    diagnosticResult = await runAdminAiDiagnostics();
  } catch (err: unknown) {
    const error = err as Error;
    diagnosticError = error.message || "Error desconocido al ejecutar diagnóstico.";
  }

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Diagnóstico Gemini API</h1>
        <p className="text-muted-foreground mt-2">
          Verificación segura de conectividad, variables de entorno y estado de cuota.
        </p>
      </div>

      {diagnosticError && (
        <div className="bg-destructive/15 text-destructive p-4 rounded-md flex items-start gap-3">
          <AlertCircle className="h-5 w-5 mt-0.5" />
          <div>
            <h3 className="font-semibold">Error en ejecución</h3>
            <p className="text-sm">{diagnosticError}</p>
          </div>
        </div>
      )}

      {diagnosticResult && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Server className="h-5 w-5 text-muted-foreground" />
                Entorno Runtime
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-between items-center py-2 border-b">
                <span className="text-sm font-medium">Vercel Environment</span>
                <span className="text-sm px-2 py-1 bg-secondary rounded-md">{diagnosticResult.vercelEnv}</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b">
                <span className="text-sm font-medium">Variable leída</span>
                <span className="text-sm font-mono">{diagnosticResult.apiKeyVariableUsed}</span>
              </div>
              <div className="flex justify-between items-center py-2">
                <span className="text-sm font-medium">API Key detectada</span>
                {diagnosticResult.apiKeyPresent ? (
                  <span className="text-sm text-green-600 flex items-center gap-1"><CheckCircle className="w-4 h-4" /> Sí</span>
                ) : (
                  <span className="text-sm text-red-600 flex items-center gap-1"><AlertCircle className="w-4 h-4" /> No</span>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Brain className="h-5 w-5 text-muted-foreground" />
                Configuración IA
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-between items-center py-2 border-b">
                <span className="text-sm font-medium">Modelo Principal</span>
                <span className="text-sm font-mono">{diagnosticResult.configuredModel}</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b">
                <span className="text-sm font-medium">Test de Conectividad</span>
                {diagnosticResult.ok ? (
                  <span className="text-sm text-green-600 font-medium">Exitoso</span>
                ) : (
                  <span className="text-sm text-red-600 font-medium">Fallido</span>
                )}
              </div>
              <div className="flex justify-between items-center py-2">
                <span className="text-sm font-medium">Clasificación Error</span>
                <span className={`text-sm font-bold ${diagnosticResult.testStatus === "OK" ? "text-green-600" : "text-amber-600"}`}>
                  {diagnosticResult.testStatus}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {diagnosticResult && !diagnosticResult.ok && (
        <Card className="border-red-200 bg-red-50/30 dark:border-red-900/60 dark:bg-red-950/30">
          <CardHeader>
            <CardTitle className="text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="h-5 w-5" />
              Detalles del Fallo
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm font-mono bg-background p-4 rounded border text-red-800 dark:text-red-300 break-words">
              {diagnosticResult.errorMessage || "Sin detalles técnicos adicionales."}
            </p>
            
            <div className="mt-4 p-4 bg-white/60 dark:bg-white/5 rounded-md border text-sm text-muted-foreground">
              <h4 className="font-semibold text-foreground mb-2">Diagnóstico probable:</h4>
              {diagnosticResult.testStatus === "QUOTA_EXHAUSTED" && (
                <p>El proyecto asociado a la API Key consumió su cuota gratuita o alcanzó un límite temporal por minuto (429/RESOURCE_EXHAUSTED). Tener Gemini Pro en tu cuenta personal de Google no incrementa la cuota de la API gratuita. Solución: Configurar Billing en Google Cloud y usar una API Key de pago (Pay-as-you-go), o esperar al reinicio de la cuota.</p>
              )}
              {diagnosticResult.testStatus === "ENV_MISSING" && (
                <p>La variable de entorno no existe en este deployment. Si acabas de agregarla en Vercel, es obligatorio realizar un <strong>nuevo Deploy (Redeploy)</strong> para que el runtime la lea. Los cambios de env vars no afectan a los deployments ya creados.</p>
              )}
              {diagnosticResult.testStatus === "INVALID_KEY" && (
                <p>La API Key proporcionada es inválida, fue revocada, no tiene permisos para el modelo o está mal copiada (401/403/API_KEY_INVALID).</p>
              )}
              {diagnosticResult.testStatus === "MODEL_UNAVAILABLE" && (
                <p>El modelo configurado ({diagnosticResult.configuredModel}) no existe o no está habilitado para esta API Key (404/NOT_FOUND).</p>
              )}
              {diagnosticResult.testStatus === "PROVIDER_ERROR" && (
                <p>Los servidores de Google AI Studio están caídos o experimentando inestabilidad (500/503/Fetch Failed).</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Checklist Manual de Vercel & Google AI</CardTitle>
          <CardDescription>Pasos a seguir si el entorno reporta fallos a pesar de haber modificado las keys.</CardDescription>
        </CardHeader>
        <CardContent className="text-sm space-y-4">
          <ul className="list-disc pl-5 space-y-2 text-muted-foreground">
            <li><strong>Vercel Env Vars:</strong> Tras cambiar variables en Vercel, debes hacer un <code className="bg-secondary px-1 rounded">Redeploy</code>. Un deployment existente nunca lee las nuevas variables.</li>
            <li><strong>Vercel Preview vs Production:</strong> Verifica que guardaste la variable tanto para el entorno Preview como Production.</li>
            <li><strong>Google Cloud Billing:</strong> Para usar la API de forma sostenida, el proyecto de Google Cloud asociado a la key debe tener habilitada una cuenta de facturación.</li>
            <li><strong>Gemini Advanced/Pro:</strong> La suscripción a Gemini Advanced (App Web) <strong>no</strong> provee créditos ni incrementa la cuota para desarrolladores (Google AI Studio / API). Operan en sistemas de cuota separados.</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
