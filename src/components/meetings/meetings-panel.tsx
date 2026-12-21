"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cancelParentMeeting, createParentMeeting } from "@/app/actions/parent-meetings";

export interface MeetingRow { id: string; course_id: string; title: string; scheduled_at: string; status: "convocada" | "realizada" | "cancelada" }
export interface CourseOption { id: string; name: string }

const STATUS: Record<MeetingRow["status"], string> = { convocada: "Convocada", realizada: "Realizada", cancelada: "Cancelada" };

export function MeetingsPanel({ courses, meetings }: { courses: CourseOption[]; meetings: MeetingRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [courseId, setCourseId] = useState("");
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");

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
          <CardTitle>Convocar reunión</CardTitle>
          <CardDescription>El mensaje a los apoderados se redacta en “Mensajes a apoderados”; aquí llevas el control de respuestas, minuta y acuerdos.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <Label htmlFor="mt-course">Curso</Label>
              <select id="mt-course" className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                <option value="">Selecciona…</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <Label htmlFor="mt-title">Título</Label>
              <Input id="mt-title" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Reunión de apoderados — marzo" />
            </div>
            <div>
              <Label htmlFor="mt-when">Fecha y hora</Label>
              <Input id="mt-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
            </div>
          </div>
          <Button
            disabled={busy || !courseId || !title.trim() || !when}
            onClick={() => run(async () => { await createParentMeeting({ courseId, title, scheduledAt: new Date(when).toISOString() }); setTitle(""); setWhen(""); }, "Reunión convocada")}
          >
            Convocar
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {meetings.length === 0 && <p className="text-sm text-muted-foreground">Aún no hay reuniones.</p>}
        {meetings.map((m) => (
          <Card key={m.id}>
            <CardHeader>
              <CardTitle className="text-base">{m.title}</CardTitle>
              <CardDescription>{new Date(m.scheduled_at).toLocaleString("es-CL")} — {STATUS[m.status]}</CardDescription>
            </CardHeader>
            <CardContent className="flex gap-2">
              <Link href={`/app/reuniones/${m.id}`} className="text-sm text-primary underline">Respuestas y minuta</Link>
              {m.status === "convocada" && (
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => run(() => cancelParentMeeting(m.id), "Reunión cancelada")}>Cancelar</Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
