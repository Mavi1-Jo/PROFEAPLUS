"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { approveParentMeetingMinutes, recordParentMeetingResponse, saveParentMeetingMinutes } from "@/app/actions/parent-meetings";

type Resp = "asistira" | "no_asistira" | "sin_respuesta";
interface Agreement { text: string; responsible?: string; dueDate?: string }

export function MeetingDetail(props: {
  meetingId: string;
  status: "convocada" | "realizada" | "cancelada";
  students: Array<{ id: string; name: string; response: Resp }>;
  summary: string;
  agreements: Agreement[];
  approved: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState(props.summary);
  const [agreements, setAgreements] = useState<Agreement[]>(props.agreements);
  const locked = props.approved || props.status === "cancelada";

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo completar la acción.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Respuestas de apoderados</CardTitle>
          <CardDescription>Registra manualmente lo que cada apoderado confirmó. No se envían mensajes desde aquí.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {props.students.length === 0 && <p className="text-sm text-muted-foreground">El curso no tiene estudiantes.</p>}
          {props.students.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-2 text-sm">
              <span>{s.name}</span>
              <select
                aria-label={`Respuesta de ${s.name}`}
                className="h-8 rounded-md border border-input bg-background px-2 text-sm"
                defaultValue={s.response}
                disabled={busy || props.status !== "convocada"}
                onChange={(e) => run(() => recordParentMeetingResponse({ meetingId: props.meetingId, studentId: s.id, response: e.target.value as Resp }), "Respuesta registrada")}
              >
                <option value="sin_respuesta">Sin respuesta</option>
                <option value="asistira">Asistirá</option>
                <option value="no_asistira">No asistirá</option>
              </select>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Minuta y acuerdos</CardTitle>
          <CardDescription>
            {props.approved ? "Minuta aprobada por el docente (no editable)." : "La minuta la redactas tú con lo que ocurrió realmente. Debes aprobarla para cerrar la reunión."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label htmlFor="mm-summary">Resumen</Label>
            <Textarea id="mm-summary" rows={5} maxLength={4000} disabled={locked} value={summary} onChange={(e) => setSummary(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Acuerdos</Label>
            {agreements.map((a, i) => (
              <div key={i} className="grid sm:grid-cols-[1fr_140px_150px_auto] gap-2">
                <Input aria-label={`Acuerdo ${i + 1}`} maxLength={300} disabled={locked} value={a.text} onChange={(e) => setAgreements(agreements.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
                <Input aria-label={`Responsable ${i + 1}`} maxLength={100} placeholder="Responsable" disabled={locked} value={a.responsible ?? ""} onChange={(e) => setAgreements(agreements.map((x, j) => (j === i ? { ...x, responsible: e.target.value } : x)))} />
                <Input aria-label={`Plazo ${i + 1}`} type="date" disabled={locked} value={a.dueDate ?? ""} onChange={(e) => setAgreements(agreements.map((x, j) => (j === i ? { ...x, dueDate: e.target.value } : x)))} />
                {!locked && <Button variant="ghost" size="sm" onClick={() => setAgreements(agreements.filter((_, j) => j !== i))}>Quitar</Button>}
              </div>
            ))}
            {!locked && agreements.length < 20 && (
              <Button variant="outline" size="sm" onClick={() => setAgreements([...agreements, { text: "" }])}>Agregar acuerdo</Button>
            )}
          </div>
          {!locked && (
            <div className="flex gap-2 flex-wrap">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => run(() => saveParentMeetingMinutes({ meetingId: props.meetingId, summary, agreements: agreements.filter((a) => a.text.trim()) }), "Borrador de minuta guardado")}
              >
                Guardar borrador
              </Button>
              <Button
                disabled={busy}
                onClick={() => {
                  if (window.confirm("¿Apruebas la minuta? Después no podrá editarse.")) {
                    void run(async () => {
                      await saveParentMeetingMinutes({ meetingId: props.meetingId, summary, agreements: agreements.filter((a) => a.text.trim()) });
                      await approveParentMeetingMinutes({ meetingId: props.meetingId, teacherApproved: true });
                    }, "Minuta aprobada");
                  }
                }}
              >
                Aprobar minuta
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
