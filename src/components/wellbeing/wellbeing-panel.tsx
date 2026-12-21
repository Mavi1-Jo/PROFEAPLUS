"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  approveWellbeingReferral,
  closeWellbeingObservation,
  createWellbeingObservation,
  saveWellbeingReferralDraft,
} from "@/app/actions/wellbeing";

export interface StudentOption { id: string; name: string }
export interface ObservationRow {
  id: string;
  student_id: string;
  observation_type: string;
  severity: string;
  description: string;
  occurred_on: string;
  status: "registrada" | "derivacion_borrador" | "derivada" | "cerrada";
  referral_to: string | null;
  referral_draft: string | null;
}

const STATUS_LABEL: Record<ObservationRow["status"], string> = {
  registrada: "Registrada",
  derivacion_borrador: "Borrador de derivación",
  derivada: "Derivada (aprobada por docente)",
  cerrada: "Cerrada",
};
const TARGETS = [
  ["orientador", "Orientador/a"],
  ["psicologo", "Psicólogo/a"],
  ["inspectoria", "Inspectoría"],
  ["convivencia_escolar", "Encargado/a de convivencia"],
  ["direccion", "Dirección"],
] as const;

const selectCls = "w-full h-9 rounded-md border border-input bg-background px-2 text-sm";

export function WellbeingPanel({ students, observations }: { students: StudentOption[]; observations: ObservationRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [studentId, setStudentId] = useState("");
  const [type, setType] = useState("convivencia");
  const [severity, setSeverity] = useState("baja");
  const [description, setDescription] = useState("");
  const [drafts, setDrafts] = useState<Record<string, { to: string; text: string }>>({});
  const nameOf = (id: string) => students.find((s) => s.id === id)?.name ?? "Estudiante";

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
          <CardTitle>Nuevo registro</CardTitle>
          <CardDescription>
            Describe hechos observables. No incluyas diagnósticos clínicos ni sanciones: Profe A+ no los aplica ni los sugiere.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <Label htmlFor="wb-student">Estudiante</Label>
              <select id="wb-student" className={selectCls} value={studentId} onChange={(e) => setStudentId(e.target.value)}>
                <option value="">Selecciona…</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <Label htmlFor="wb-type">Tipo</Label>
              <select id="wb-type" className={selectCls} value={type} onChange={(e) => setType(e.target.value)}>
                <option value="convivencia">Convivencia</option>
                <option value="conducta">Conducta</option>
                <option value="socioemocional">Socioemocional</option>
                <option value="otro">Otro</option>
              </select>
            </div>
            <div>
              <Label htmlFor="wb-sev">Severidad</Label>
              <select id="wb-sev" className={selectCls} value={severity} onChange={(e) => setSeverity(e.target.value)}>
                <option value="baja">Baja</option>
                <option value="media">Media</option>
                <option value="alta">Alta</option>
              </select>
            </div>
          </div>
          <div>
            <Label htmlFor="wb-desc">Descripción</Label>
            <Textarea id="wb-desc" rows={3} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <Button
            disabled={busy || !studentId || !description.trim()}
            onClick={() => run(async () => { await createWellbeingObservation({ studentId, type, severity, description }); setDescription(""); }, "Registro guardado")}
          >
            Guardar registro
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {observations.length === 0 && <p className="text-sm text-muted-foreground">Aún no hay registros.</p>}
        {observations.map((o) => {
          const d = drafts[o.id] ?? { to: o.referral_to ?? "orientador", text: o.referral_draft ?? "" };
          return (
            <Card key={o.id}>
              <CardHeader>
                <CardTitle className="text-base">{nameOf(o.student_id)} · {o.observation_type} · {o.severity}</CardTitle>
                <CardDescription>{o.occurred_on} — {STATUS_LABEL[o.status]}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm whitespace-pre-wrap">{o.description}</p>
                {o.referral_draft && (o.status === "derivada" || o.status === "cerrada") && (
                  <div className="border-t pt-3 text-sm">
                    <p className="font-medium">
                      {o.status === "derivada" ? "Derivación aprobada" : "Derivación registrada"} · {TARGETS.find(([v]) => v === o.referral_to)?.[1] ?? o.referral_to}
                    </p>
                    <p className="whitespace-pre-wrap">{o.referral_draft}</p>
                  </div>
                )}
                {(o.status === "registrada" || o.status === "derivacion_borrador") && (
                  <div className="space-y-2 border-t pt-3">
                    <Label>Borrador de derivación (redáctalo tú; requiere tu aprobación)</Label>
                    <select className={selectCls} value={d.to} onChange={(e) => setDrafts({ ...drafts, [o.id]: { ...d, to: e.target.value } })}>
                      {TARGETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                    <Textarea rows={3} maxLength={2000} value={d.text} onChange={(e) => setDrafts({ ...drafts, [o.id]: { ...d, text: e.target.value } })} />
                    <div className="flex gap-2 flex-wrap">
                      <Button variant="outline" disabled={busy || !d.text.trim()} onClick={() => run(() => saveWellbeingReferralDraft({ id: o.id, referralTo: d.to, draft: d.text }), "Borrador guardado")}>
                        Guardar borrador
                      </Button>
                      {o.status === "derivacion_borrador" && (
                        <Button
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm("¿Apruebas esta derivación? Confirma que revisaste el contenido.")) {
                              void run(() => approveWellbeingReferral({ id: o.id, teacherApproved: true }), "Derivación aprobada");
                            }
                          }}
                        >
                          Aprobar derivación
                        </Button>
                      )}
                    </div>
                  </div>
                )}
                {o.status !== "cerrada" && (
                  <Button variant="ghost" size="sm" disabled={busy} onClick={() => run(() => closeWellbeingObservation(o.id), "Registro cerrado")}>
                    Cerrar registro
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
