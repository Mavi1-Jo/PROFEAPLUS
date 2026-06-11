import { CalendarCheck, FileQuestion, GraduationCap, LineChart, ArchiveRestore, DownloadCloud } from "lucide-react";

const BENEFITS = [
  {
    title: "Planificación conectada",
    description: "Crea una base mensual o semanal y úsala directamente para generar materiales para tus clases.",
    icon: CalendarCheck,
  },
  {
    title: "Preparación de pruebas",
    description: "Transforma contenidos trabajados y objetivos de aprendizaje en estructuras de evaluación listas para usar.",
    icon: FileQuestion,
  },
  {
    title: "Evaluaciones y rúbricas",
    description: "Organiza preguntas, criterios de desempeño y pautas de corrección con alto rigor pedagógico.",
    icon: GraduationCap,
  },
  {
    title: "Reportes y seguimiento",
    description: "Convierte resultados y observaciones continuas en información útil para decidir y comunicar.",
    icon: LineChart,
  },
  {
    title: "Biblioteca reutilizable",
    description: "Guarda, adapta y vuelve a usar materiales creados en semestres o años anteriores.",
    icon: ArchiveRestore,
  },
  {
    title: "Exportaciones simples",
    description: "Descarga documentos y recursos a DOCX o PDF para usarlos fácilmente fuera de la plataforma.",
    icon: DownloadCloud,
  },
];

export function ProfeaPlusBenefitsGrid() {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
      {BENEFITS.map((b) => (
        <div key={b.title} className="p-5 rounded-2xl bg-card border shadow-sm hover:shadow-md transition-shadow">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center mb-4">
            <b.icon className="w-5 h-5 text-primary" />
          </div>
          <h4 className="font-semibold text-foreground mb-1.5">{b.title}</h4>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {b.description}
          </p>
        </div>
      ))}
    </div>
  );
}
