"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Plus, Trash2, Save, Loader2 } from "lucide-react";
import { createRubric } from "@/app/actions/rubrics";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

interface Criterion {
  name: string;
  description: string;
  maxPoints: number;
}

export function RubricBuilder() {
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [name, setName] = useState("");
  const [criteria, setCriteria] = useState<Criterion[]>([
    { name: "", description: "", maxPoints: 10 },
  ]);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);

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

  function addCriterion() {
    setCriteria([...criteria, { name: "", description: "", maxPoints: 10 }]);
  }

  function removeCriterion(index: number) {
    setCriteria(criteria.filter((_, i) => i !== index));
  }

  function updateCriterion(index: number, field: keyof Criterion, value: string | number) {
    const updated = [...criteria];
    updated[index] = { ...updated[index], [field]: value };
    setCriteria(updated);
  }

  async function handleSave() {
    if (!requireAuth()) return;
    if (!name.trim()) {
      toast.error("Ingresa un nombre para la rúbrica.");
      return;
    }
    const validCriteria = criteria.filter(c => c.name.trim());
    if (validCriteria.length === 0) {
      toast.error("Agrega al menos un criterio.");
      return;
    }

    setSaving(true);
    try {
      const res = await createRubric(name, validCriteria);
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success("Rúbrica guardada exitosamente.");
        setName("");
        setCriteria([{ name: "", description: "", maxPoints: 10 }]);
        setShowForm(false);
      }
    } catch (e) {
      if (isAuthError(e)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error("Error al guardar la rúbrica.");
    } finally {
      setSaving(false);
    }
  }

  if (!showForm) {
    return (
      <>
        <AuthRequiredDialog open={authDialogOpen} onOpenChange={setAuthDialogOpen} featureName="crear rúbricas" />
      <Button type="button" variant="outline" onClick={() => { if (!requireAuth()) return; setShowForm(true); }} className="gap-2">
        <Plus className="w-4 h-4" /> Crear Nueva Rúbrica
      </Button>
      </>
    );
  }

  return (
    <>
      <AuthRequiredDialog open={authDialogOpen} onOpenChange={setAuthDialogOpen} featureName="crear rúbricas" />
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Crear Nueva Rúbrica</CardTitle>
        <CardDescription>
          Define los criterios de evaluación con puntaje máximo. Puedes agregar tantos criterios como necesites.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="rubric-name">Nombre de la Rúbrica</Label>
          <Input
            id="rubric-name"
            placeholder="Ej: Rúbrica Ensayo Argumentativo"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="space-y-3">
          <Label>Criterios de Evaluación</Label>
          {criteria.map((c, i) => (
            <div key={i} className="flex items-start gap-3 p-3 border border-border rounded-lg bg-muted">
              <div className="flex-1 space-y-2">
                <Input
                  placeholder="Nombre del criterio (ej: Coherencia)"
                  value={c.name}
                  onChange={(e) => updateCriterion(i, "name", e.target.value)}
                />
                <Input
                  placeholder="Descripción (ej: Uso correcto de estructura argumentativa)"
                  value={c.description}
                  onChange={(e) => updateCriterion(i, "description", e.target.value)}
                />
              </div>
              <div className="w-20">
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={c.maxPoints}
                  onChange={(e) => updateCriterion(i, "maxPoints", parseInt(e.target.value) || 0)}
                  className="text-center"
                />
                <span className="text-xs text-muted-foreground text-center block mt-1">pts máx</span>
              </div>
              {criteria.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeCriterion(i)}
                  className="text-red-400 hover:text-red-600 shrink-0 mt-1"
                  aria-label="Eliminar criterio"
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              )}
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={addCriterion} className="gap-1">
            <Plus className="w-3 h-3" /> Agregar Criterio
          </Button>
        </div>
      </CardContent>
      <CardFooter className="flex justify-between border-t border-border bg-muted/50 pt-4">
        <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancelar</Button>
        <Button type="button" onClick={handleSave} disabled={saving} className="gap-2">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Guardar Rúbrica
        </Button>
      </CardFooter>
    </Card>
    </>
  );
}
