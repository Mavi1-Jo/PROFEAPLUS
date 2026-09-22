"use client";

import { useState } from "react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, AlertCircle, RefreshCw, Unplug, BookOpen, ShieldCheck, Laptop } from "lucide-react";
import {
  TeacherIntegrationStatus,
  connectGoogleClassroomSandboxAction,
  disconnectGoogleClassroomAction,
} from "@/app/actions/google-classroom";
import { useRouter } from "next/navigation";

interface GoogleClassroomCardProps {
  initialStatus: TeacherIntegrationStatus;
  onStatusChange?: (status: TeacherIntegrationStatus) => void;
}

export function GoogleClassroomCard({ initialStatus, onStatusChange }: GoogleClassroomCardProps) {
  const [status, setStatus] = useState<TeacherIntegrationStatus>(initialStatus);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const router = useRouter();

  async function handleConnectSandbox() {
    setLoading(true);
    setMessage(null);
    try {
      const res = await connectGoogleClassroomSandboxAction();
      if (res.success) {
        const nextStatus: TeacherIntegrationStatus = {
          ...status,
          status: "sandbox_mock",
          externalAccountEmail: "profesor.demo@google-classroom.sandbox",
          lastSyncedAt: new Date().toISOString(),
          scopes: [
            "https://www.googleapis.com/auth/classroom.courses.readonly",
            "https://www.googleapis.com/auth/classroom.rosters.readonly",
          ],
        };
        setStatus(nextStatus);
        onStatusChange?.(nextStatus);
        setMessage({ text: "Conexión en Modo Sandbox activada exitosamente.", type: "success" });
        router.refresh();
      } else {
        setMessage({ text: res.error || "Error al conectar.", type: "error" });
      }
    } catch {
      setMessage({ text: "Error de red al conectar.", type: "error" });
    } finally {
      setLoading(false);
    }
  }

  async function handleDisconnect() {
    setLoading(true);
    setMessage(null);
    try {
      const res = await disconnectGoogleClassroomAction();
      if (res.success) {
        const nextStatus: TeacherIntegrationStatus = {
          ...status,
          status: "disconnected",
          externalAccountEmail: null,
          lastSyncedAt: null,
          scopes: [],
        };
        setStatus(nextStatus);
        onStatusChange?.(nextStatus);
        setMessage({ text: "Integración desconectada.", type: "success" });
        router.refresh();
      } else {
        setMessage({ text: res.error || "Error al desconectar.", type: "error" });
      }
    } catch {
      setMessage({ text: "Error de red al desconectar.", type: "error" });
    } finally {
      setLoading(false);
    }
  }

  const isConnected = status.status === "connected" || status.status === "sandbox_mock";

  return (
    <Card className="border shadow-sm hover:border-primary/30 transition-all" data-testid="google-classroom-card">
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 font-bold text-xl">
              <Laptop className="w-6 h-6" />
            </div>
            <div>
              <CardTitle className="text-xl flex items-center gap-2">
                Google Classroom
                {status.status === "connected" && (
                  <Badge variant="default" className="bg-emerald-600 text-white gap-1 text-xs">
                    <CheckCircle2 className="w-3 h-3" /> Conectado Oficial
                  </Badge>
                )}
                {status.status === "sandbox_mock" && (
                  <Badge variant="secondary" className="bg-blue-500/10 text-blue-700 border-blue-500/20 gap-1 text-xs">
                    <CheckCircle2 className="w-3 h-3" /> Modo Sandbox / Prueba
                  </Badge>
                )}
                {status.status === "disconnected" && (
                  <Badge variant="outline" className="text-muted-foreground gap-1 text-xs">
                    <AlertCircle className="w-3 h-3" /> No Conectado
                  </Badge>
                )}
              </CardTitle>
              <CardDescription className="mt-1">
                Sincroniza tus cursos escolares, nóminas de alumnos y tareas directamente con tu cuenta docente.
              </CardDescription>
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {message && (
          <div
            className={`p-3 rounded-lg text-sm flex items-center gap-2 ${
              message.type === "success"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-red-50 text-red-800 border border-red-200"
            }`}
          >
            {message.type === "success" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{message.text}</span>
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4 text-sm bg-muted/40 p-4 rounded-lg border">
          <div>
            <span className="text-muted-foreground block text-xs font-semibold uppercase">Cuenta Vinculada</span>
            <span className="font-medium text-foreground">{status.externalAccountEmail || "Ninguna cuenta activa"}</span>
          </div>
          <div>
            <span className="text-muted-foreground block text-xs font-semibold uppercase">Última Sincronización</span>
            <span className="font-medium text-foreground">
              {status.lastSyncedAt
                ? new Date(status.lastSyncedAt).toLocaleString("es-CL", { dateStyle: "medium", timeStyle: "short" })
                : "Nunca"}
            </span>
          </div>
        </div>

        <div className="bg-blue-50/60 border border-blue-200 rounded-lg p-3 text-xs text-blue-900 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <div>
            <strong>Privacidad Docente Garantizada:</strong> Profe A+ sólo solicita permisos de lectura de tus cursos y
            alumnos autorizados (<code>classroom.courses.readonly</code> y <code>classroom.rosters.readonly</code>). Los
            datos permanecen aislados bajo tu cuenta y nunca se comparten con terceros.
          </div>
        </div>
      </CardContent>

      <CardFooter className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t">
        <div className="text-xs text-muted-foreground">
          {status.isConfiguredInEnv
            ? "Configuración de Google OAuth detectada en servidor."
            : "Modo Sandbox disponible para pruebas locales inmediatas."}
        </div>

        <div className="flex items-center gap-2">
          {isConnected ? (
            <Button
              variant="outline"
              size="sm"
              onClick={handleDisconnect}
              disabled={loading}
              className="text-red-600 hover:text-red-700 hover:bg-red-50 gap-1.5"
            >
              <Unplug className="w-4 h-4" /> Desconectar
            </Button>
          ) : (
            <Button
              variant="default"
              size="sm"
              onClick={handleConnectSandbox}
              disabled={loading}
              className="gap-1.5"
            >
              {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <BookOpen className="w-4 h-4" />}
              Conectar Modo Sandbox
            </Button>
          )}
        </div>
      </CardFooter>
    </Card>
  );
}
