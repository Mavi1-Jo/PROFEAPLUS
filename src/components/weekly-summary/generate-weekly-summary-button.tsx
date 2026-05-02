"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BarChart3, Loader2 } from "lucide-react";
import { generateWeeklySummary } from "@/app/actions/weekly-summary";

interface GenerateWeeklySummaryButtonProps {
  weekStart?: string;
  weekEnd?: string;
  label?: string;
}

export function GenerateWeeklySummaryButton({
  weekStart,
  weekEnd,
  label = "Generar resumen semanal",
}: GenerateWeeklySummaryButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleGenerate() {
    setLoading(true);
    try {
      await generateWeeklySummary(weekStart && weekEnd ? { weekStart, weekEnd } : undefined);
      toast.success("Resumen semanal generado");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al generar resumen");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleGenerate}
      disabled={loading}
      className="gap-2"
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : (
        <BarChart3 className="w-4 h-4" />
      )}
      {label}
    </Button>
  );
}
