import { FileText, Target, ShieldCheck, BookOpen } from "lucide-react";
import {
  demoReport,
  demoReinforcement,
  demoQualityCheck,
  demoDocument,
} from "@/lib/demo/profea-demo-data";

function ScoreMeter({ score }: { score: number }) {
  const color =
    score >= 80
      ? "bg-green-500"
      : score >= 60
      ? "bg-amber-500"
      : "bg-red-500";
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-2 bg-border rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${score}%` }} />
      </div>
      <span className="text-xs font-bold text-foreground">{score}/100</span>
    </div>
  );
}

export function DemoOutputPreview() {
  return (
    <div className="space-y-4">
      {/* Informe */}
      <div className="rounded-xl border border-white/20 dark:border-white/10 bg-card/60 backdrop-blur-md p-4 space-y-3 hover:-translate-y-1 hover:shadow-lg transition-all duration-300">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-purple-600" />
          <p className="text-sm font-semibold text-foreground">Informe pedagógico — {demoReport.studentName}</p>
        </div>
        <p className="text-xs text-muted-foreground italic leading-relaxed">
          &ldquo;{demoReport.excerpt}&rdquo;
        </p>
        <div className="grid grid-cols-2 gap-2">
          {demoReport.sections.map((s) => (
            <div key={s.title} className="bg-muted/40 rounded-lg px-3 py-2">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                {s.title}
              </p>
              <p className="text-xs text-foreground mt-0.5">{s.content}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Reforzamiento */}
      <div className="rounded-xl border border-white/20 dark:border-white/10 bg-card/60 backdrop-blur-md p-4 space-y-3 hover:-translate-y-1 hover:shadow-lg transition-all duration-300">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-green-600" />
          <p className="text-sm font-semibold text-foreground">
            Plan de reforzamiento — {demoReinforcement.studentName}
          </p>
        </div>
        <p className="text-xs text-muted-foreground">Tema: {demoReinforcement.topic}</p>
        <div className="space-y-1">
          <p className="text-[11px] font-semibold text-foreground">Actividades:</p>
          {demoReinforcement.activities.map((a) => (
            <p key={a} className="text-xs text-muted-foreground">• {a}</p>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Sesiones estimadas: {demoReinforcement.estimatedSessions}
        </p>
      </div>

      {/* Quality check */}
      <div className="rounded-xl border border-white/20 dark:border-white/10 bg-card/60 backdrop-blur-md p-4 space-y-3 hover:-translate-y-1 hover:shadow-lg transition-all duration-300">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-teal-600" />
          <p className="text-sm font-semibold text-foreground">Revisión pedagógica</p>
        </div>
        <p className="text-xs text-muted-foreground">{demoQualityCheck.documentTitle}</p>
        <ScoreMeter score={demoQualityCheck.overallScore} />
        <div className="space-y-1.5">
          {demoQualityCheck.findings.map((f) => (
            <div key={f.category} className="flex items-start gap-2">
              <span
                className={`mt-0.5 w-2 h-2 rounded-full shrink-0 ${
                  f.status === "ok" ? "bg-green-500" : "bg-amber-500"
                }`}
              />
              <div>
                <span className="text-[11px] font-medium text-foreground">{f.category}: </span>
                <span className="text-[11px] text-muted-foreground">{f.note}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Documento institucional */}
      <div className="rounded-xl border border-white/20 dark:border-white/10 bg-card/60 backdrop-blur-md p-4 space-y-3 hover:-translate-y-1 hover:shadow-lg transition-all duration-300">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-slate-600" />
          <p className="text-sm font-semibold text-foreground">{demoDocument.title}</p>
          <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-400 dark:bg-amber-950/30 dark:border-amber-800">
            Borrador
          </span>
        </div>
        <p className="text-xs text-muted-foreground italic leading-relaxed">
          &ldquo;{demoDocument.excerpt}&rdquo;
        </p>
      </div>
    </div>
  );
}
