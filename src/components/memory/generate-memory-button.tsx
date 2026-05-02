"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sparkles, Loader2, RefreshCw } from "lucide-react";
import { saveStudentMemory, generateStudentMemory } from "@/app/actions/memory";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";

export function GenerateMemoryButton({
  studentId,
  courseId,
  history,
  hasExistingMemory,
}: {
  studentId: string;
  courseId: string;
  history: Record<string, unknown>;
  hasExistingMemory: boolean;
}) {
  const { isAuthenticated } = useAuth();
  const [loading, setLoading] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);

  const handleGenerate = async () => {
    if (!isAuthenticated) {
      setAuthDialogOpen(true);
      return;
    }
    setLoading(true);
    try {
      const data = await generateStudentMemory(studentId, courseId, history);

      await saveStudentMemory(studentId, data);
      toast.success("Memoria Pedagógica guardada");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error desconocido al generar la memoria.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="Memoria Pedagógica con IA"
      />
      <Button
        onClick={handleGenerate}
        disabled={loading}
        variant={hasExistingMemory ? "outline" : "default"}
        className={hasExistingMemory ? "" : "bg-indigo-600 hover:bg-indigo-700 text-white"}
      >
        {loading ? (
          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
        ) : hasExistingMemory ? (
          <RefreshCw className="w-4 h-4 mr-2" />
        ) : (
          <Sparkles className="w-4 h-4 mr-2" />
        )}
        {hasExistingMemory ? "Actualizar con IA" : "Generar con IA"}
      </Button>
    </>
  );
}
