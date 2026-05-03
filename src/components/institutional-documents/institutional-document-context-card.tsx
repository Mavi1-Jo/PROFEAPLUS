"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, Users, AlertTriangle, CheckSquare, Presentation, Lightbulb, BookOpen } from "lucide-react";
import { InstitutionalDocumentContext } from "@/app/actions/institutional-documents";

interface InstitutionalDocumentContextCardProps {
  summary: InstitutionalDocumentContext["summary"];
}

export function InstitutionalDocumentContextCard({ summary }: InstitutionalDocumentContextCardProps) {
  return (
    <Card className="bg-muted/50 border-muted">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
          <FileText className="w-4 h-4" />
          Contexto Institucional Disponible para IA
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4 text-center">
          <div className="flex flex-col items-center p-2 rounded-md bg-background">
            <Users className="w-4 h-4 mb-1 text-blue-500" />
            <span className="text-xl font-bold">{summary.studentsCount}</span>
            <span className="text-xs text-muted-foreground">Alumnos</span>
          </div>
          <div className="flex flex-col items-center p-2 rounded-md bg-background">
            <FileText className="w-4 h-4 mb-1 text-indigo-500" />
            <span className="text-xl font-bold">{summary.evaluationsCount}</span>
            <span className="text-xs text-muted-foreground">Evaluaciones</span>
          </div>
          <div className="flex flex-col items-center p-2 rounded-md bg-background">
            <AlertTriangle className="w-4 h-4 mb-1 text-red-500" />
            <span className="text-xl font-bold">{summary.alertsCount}</span>
            <span className="text-xs text-muted-foreground">Alertas</span>
          </div>
          <div className="flex flex-col items-center p-2 rounded-md bg-background">
            <CheckSquare className="w-4 h-4 mb-1 text-amber-500" />
            <span className="text-xl font-bold">{summary.pendingTasksCount}</span>
            <span className="text-xs text-muted-foreground">Pendientes</span>
          </div>
          <div className="flex flex-col items-center p-2 rounded-md bg-background">
            <Lightbulb className="w-4 h-4 mb-1 text-green-500" />
            <span className="text-xl font-bold">{summary.reinforcementCount}</span>
            <span className="text-xs text-muted-foreground">Reforzamientos</span>
          </div>
          <div className="flex flex-col items-center p-2 rounded-md bg-background">
            <Presentation className="w-4 h-4 mb-1 text-purple-500" />
            <span className="text-xl font-bold">{summary.weeklySummariesCount}</span>
            <span className="text-xs text-muted-foreground">Resúmenes Semanales</span>
          </div>
          <div className="flex flex-col items-center p-2 rounded-md bg-background">
            <BookOpen className="w-4 h-4 mb-1 text-cyan-500" />
            <span className="text-xl font-bold">{summary.resourcesCount + summary.questionsCount}</span>
            <span className="text-xs text-muted-foreground">Material Pedagógico</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
