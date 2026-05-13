import Link from "next/link";

export default function TerminosPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50 py-12 px-4">
      <div className="max-w-2xl mx-auto space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Términos de Uso</h1>
          <p className="text-sm text-muted-foreground mt-1">Profe A+ — Versión piloto v0.1.x</p>
        </div>

        <div className="bg-white/80 backdrop-blur-sm rounded-xl p-6 shadow space-y-6 text-sm text-foreground leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-semibold text-base">1. Propósito de Profe A+</h2>
            <p>
              Profe A+ es una herramienta de apoyo pedagógico con inteligencia artificial diseñada para asistir a docentes en
              la gestión de evaluaciones, alertas, comunicaciones y reportes semanales. <strong>No reemplaza</strong> el
              juicio profesional del docente.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">2. Período de piloto</h2>
            <p>
              Esta versión corresponde a un piloto de prueba. El servicio puede estar sujeto a interrupciones, cambios o
              discontinuación sin previo aviso. No se garantiza disponibilidad continua durante este período.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">3. Uso de datos</h2>
            <p>
              Los datos ingresados en la plataforma (cursos, alumnos, evaluaciones) son propiedad del docente y se usan
              únicamente para generar el apoyo pedagógico dentro de la aplicación. No se venden ni comparten con terceros.
            </p>
            <p>
              <strong>No ingreses datos personales sensibles innecesarios</strong> de estudiantes (diagnósticos médicos,
              información de salud, datos económicos detallados). Usa solo la información necesaria para el seguimiento
              académico.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">4. Responsabilidad del docente</h2>
            <p>
              Toda comunicación generada por IA debe ser revisada y aprobada por el docente antes de ser enviada o utilizada.
              Profe A+ genera sugerencias; el docente decide qué usar y cómo.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">5. Contacto</h2>
            <p>
              Para consultas o reportes durante el piloto:{" "}
              <a href="mailto:maviinnovaition@gmail.com" className="text-primary underline">
                maviinnovaition@gmail.com
              </a>
            </p>
          </section>
        </div>

        <Link href="/signup" className="text-sm text-primary hover:underline block text-center">
          ← Volver al registro
        </Link>
      </div>
    </div>
  );
}
