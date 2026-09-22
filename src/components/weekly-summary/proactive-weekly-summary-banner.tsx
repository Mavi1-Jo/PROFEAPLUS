"use client";

import { useState } from "react";
import Link from "next/link";
import { Sparkles, ArrowRight, X, CalendarCheck, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ProactiveWeeklySummaryPrompt } from "@/app/actions/weekly-summary";

interface ProactiveWeeklySummaryBannerProps {
  prompt: ProactiveWeeklySummaryPrompt;
  className?: string;
}

export function ProactiveWeeklySummaryBanner({
  prompt,
  className = "",
}: ProactiveWeeklySummaryBannerProps) {
  const [dismissed, setDismissed] = useState(false);

  if (!prompt.showPrompt || dismissed) {
    return null;
  }

  return (
    <div
      id="proactive-weekly-summary-banner"
      className={`relative overflow-hidden rounded-xl border border-indigo-200 dark:border-indigo-900/50 bg-gradient-to-r from-indigo-50/90 via-blue-50/70 to-indigo-50/90 dark:from-indigo-950/40 dark:via-blue-950/30 dark:to-indigo-950/40 p-4 sm:p-5 shadow-sm transition-all ${className}`}
    >
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 flex-1">
          <div className="w-10 h-10 rounded-xl bg-indigo-600/10 dark:bg-indigo-400/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 mt-0.5">
            <CalendarCheck className="w-5 h-5" />
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-foreground">
                Tu resumen pedagógico de la semana anterior está listo para revisar
              </h2>
              <Badge
                variant="secondary"
                className="text-[10px] font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800"
              >
                In-App
              </Badge>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
              {prompt.message}
            </p>

            <div className="flex items-center gap-1.5 pt-0.5 text-[11px] text-muted-foreground/80">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                Recordatorio in-app proactivo (PROACTIVE_IN_APP_PROMPT). Safe-off activo: sin envíos externos ni background daemons.
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
          <Link
            href={prompt.reviewUrl}
            className={cn(
              buttonVariants({ size: "sm" }),
              "h-8 gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium shadow-sm"
            )}
          >
            <span>Revisar Resumen</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>

          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
            onClick={() => setDismissed(true)}
            aria-label="Cerrar recordatorio"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
