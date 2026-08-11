"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Trash2, Plus, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { createRubric, updateRubric, type RubricCriterion } from "@/app/actions/rubrics";
import { useRouter } from "next/navigation";

export interface RubricEditorProps {
  mode?: "create" | "edit";
  rubricId?: string;
  initialName?: string;
  initialCriteria?: RubricCriterion[];
}

function useSafeRouter() {
  try {
    return useRouter();
  } catch {
    return {
      push: () => {},
      replace: () => {},
      refresh: () => {},
      back: () => {},
      forward: () => {},
      prefetch: () => {},
    };
  }
}

export function RubricEditor({
  mode = "create",
  rubricId,
  initialName = "",
  initialCriteria,
}: RubricEditorProps) {
  const router = useSafeRouter();
  const [name, setName] = useState(initialName);
  const [criteria, setCriteria] = useState<RubricCriterion[]>(() => {
    if (initialCriteria && Array.isArray(initialCriteria)) {
      return JSON.parse(JSON.stringify(initialCriteria));
    }
    return [{ name: "", description: "", maxPoints: 0 }];
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleAddCriterion = () => {
    setCriteria([...criteria, { name: "", description: "", maxPoints: 0 }]);
  };

  const handleRemoveCriterion = (index: number) => {
    setCriteria(criteria.filter((_, i) => i !== index));
  };

  const handleCriterionChange = (
    index: number,
    field: "name" | "description" | "maxPoints",
    value: string | number
  ) => {
    const newCriteria = [...criteria];
    newCriteria[index] = { ...newCriteria[index], [field]: value };
    setCriteria(newCriteria);
  };

  const validate = () => {
    const trimmedName = name.trim();
    if (!trimmedName) return "El nombre de la rúbrica es obligatorio.";
    if (criteria.length === 0) return "Debes agregar al menos un criterio.";

    for (let i = 0; i < criteria.length; i++) {
      const c = criteria[i];
      if (!c.name.trim() || !c.description.trim() || c.maxPoints < 0) {
        return "Todos los criterios deben tener nombre, descripción y puntaje válido.";
      }
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const vErr = validate();
    if (vErr) {
      setValidationError(vErr);
      return;
    }

    setValidationError(null);
    setError(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    try {
      if (mode === "edit") {
        if (!rubricId) {
          setError("Error de conexión");
          setIsSubmitting(false);
          return;
        }

        const result = await updateRubric(rubricId, name.trim(), criteria);
        if (result && result.success) {
          setSuccessMessage("Rúbrica guardada exitosamente");
          setIsSubmitting(false);
          router.refresh();
        } else {
          setError("No pudimos guardar la rúbrica. Intenta nuevamente.");
          setIsSubmitting(false);
        }
      } else {
        const result = await createRubric(name.trim(), criteria);

        if (result.error) {
          setError(result.error);
          setIsSubmitting(false);
          return;
        }

        if (!result.id) {
          setError("Error inesperado: no se recibió el ID de la rúbrica");
          setIsSubmitting(false);
          return;
        }

        router.push(`/app/evaluaciones/rubricas?created=${result.id}`);
        router.refresh();
      }
    } catch (err: unknown) {
      if (mode === "edit") {
        setError("No pudimos guardar la rúbrica. Intenta nuevamente.");
      } else {
        setError(err instanceof Error ? err.message : "Error de conexión");
      }
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8 max-w-3xl">
      {validationError && (
        <div className="bg-yellow-50 text-yellow-800 p-4 rounded-lg text-sm flex items-start gap-3">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <p>{validationError}</p>
        </div>
      )}

      {error && (
        <div className="bg-red-50 text-red-800 p-4 rounded-lg text-sm flex items-start gap-3">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {successMessage && (
        <div className="bg-green-50 text-green-800 p-4 rounded-lg text-sm flex items-start gap-3">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <p>{successMessage}</p>
        </div>
      )}

      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="rubric-name">Nombre de la rúbrica</Label>
          <Input
            id="rubric-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej: Ensayo argumentativo"
            disabled={isSubmitting}
          />
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium">Criterios</h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleAddCriterion}
            disabled={isSubmitting}
          >
            <Plus className="w-4 h-4 mr-2" />
            Agregar criterio
          </Button>
        </div>

        {criteria.length === 0 ? (
          <div className="bg-accent/40 border border-border p-8 rounded-lg text-center text-muted-foreground">
            <p>Sin criterios definidos</p>
          </div>
        ) : (
          criteria.map((c, index) => (
            <div key={index} className="p-4 border rounded-lg space-y-4 bg-card">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <Label htmlFor={`c-name-${index}`}>Nombre del criterio</Label>
                  <Input
                    id={`c-name-${index}`}
                    value={c.name}
                    onChange={(e) => handleCriterionChange(index, "name", e.target.value)}
                    placeholder="Ej: Ortografía"
                    disabled={isSubmitting}
                  />
                </div>
                <div className="space-y-2 w-24">
                  <Label htmlFor={`c-pts-${index}`}>Puntos</Label>
                  <Input
                    id={`c-pts-${index}`}
                    type="number"
                    min="0"
                    value={c.maxPoints}
                    onChange={(e) => handleCriterionChange(index, "maxPoints", Number(e.target.value))}
                    disabled={isSubmitting}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mt-6 text-muted-foreground hover:text-red-600"
                  onClick={() => handleRemoveCriterion(index)}
                  disabled={isSubmitting}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
              <div className="space-y-2">
                <Label htmlFor={`c-desc-${index}`}>Descripción</Label>
                <Input
                  id={`c-desc-${index}`}
                  value={c.description}
                  onChange={(e) => handleCriterionChange(index, "description", e.target.value)}
                  placeholder="Describe qué se evalúa..."
                  disabled={isSubmitting}
                />
              </div>
            </div>
          ))
        )}
      </div>

      <div className="pt-4 flex justify-end">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Guardando...
            </>
          ) : mode === "edit" ? (
            "Guardar cambios"
          ) : (
            "Guardar rúbrica"
          )}
        </Button>
      </div>
    </form>
  );
}

