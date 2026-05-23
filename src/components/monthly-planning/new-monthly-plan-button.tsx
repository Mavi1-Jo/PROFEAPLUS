"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Plus } from "lucide-react";
import { MonthlyPlanForm } from "./monthly-plan-form";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { toast } from "sonner";

interface NewMonthlyPlanButtonProps {
  courses: { id: string; name: string }[];
  variant?: "default" | "empty-state";
}

export function NewMonthlyPlanButton({ courses, variant = "default" }: NewMonthlyPlanButtonProps) {
  const { isAuthenticated, isLoading } = useAuth();
  const [open, setOpen] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);

  function handleOpen() {
    if (isLoading) {
      toast.info("Verificando sesión. Intenta nuevamente en un momento.");
      return;
    }
    if (!isAuthenticated) {
      setAuthDialogOpen(true);
      return;
    }
    setOpen(true);
  }

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="crear planificaciones mensuales"
      />

      {variant === "empty-state" ? (
        <Button onClick={handleOpen} size="lg" className="gap-2">
          <Plus className="w-4 h-4" />
          Crear planificación mensual
        </Button>
      ) : (
        <Button onClick={handleOpen} className="gap-2">
          <Plus className="w-4 h-4" />
          Nueva planificación
        </Button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nueva planificación mensual</DialogTitle>
            <DialogDescription>
              Completa los datos del mes. Luego podrás agregar documentos y generar el mapa semanal con IA.
            </DialogDescription>
          </DialogHeader>
          <MonthlyPlanForm
            courses={courses}
            onSuccess={() => setOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
