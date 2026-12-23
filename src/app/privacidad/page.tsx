import Link from "next/link";

export default function PrivacidadPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50 dark:from-slate-950 dark:via-indigo-950/20 dark:to-slate-900 py-12 px-4">
      <div className="max-w-2xl mx-auto space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Política de Privacidad</h1>
          <p className="text-sm text-muted-foreground mt-1">Profe A+ — Versión piloto v0.1.x</p>
        </div>

        <div className="bg-white/80 dark:bg-card/80 backdrop-blur-sm rounded-xl p-6 shadow space-y-6 text-sm text-foreground leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-semibold text-base">1. Responsable del tratamiento</h2>
            <p>
              Profe A+ es operado por su equipo de desarrollo durante el período de piloto. Para consultas sobre
              privacidad, puedes escribirnos a{" "}
              <a href="mailto:maviinnovaition@gmail.com" className="text-primary underline">
                maviinnovaition@gmail.com
              </a>
              .
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">2. Datos que recopilamos</h2>
            <p>Recopilamos únicamente los datos necesarios para el funcionamiento de la plataforma:</p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>Correo electrónico del docente (autenticación y comunicaciones)</li>
              <li>Información de cursos y asignaturas ingresada por el docente</li>
              <li>Datos académicos de estudiantes ingresados por el docente (notas, asistencia, alertas)</li>
              <li>Registros de uso de la plataforma para mejora del servicio</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">3. Uso de los datos</h2>
            <p>Los datos recopilados se utilizan exclusivamente para:</p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>Proveer el servicio de apoyo pedagógico con IA</li>
              <li>Generar reportes, alertas y comunicaciones solicitadas por el docente</li>
              <li>Mejorar la plataforma durante el período de piloto</li>
            </ul>
            <p>
              <strong>No vendemos ni compartimos</strong> tus datos con terceros para fines comerciales.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">4. Datos de estudiantes</h2>
            <p>
              Los datos de estudiantes son ingresados directamente por el docente, quien es responsable de su
              tratamiento conforme a la normativa vigente. Profe A+ actúa como procesador de datos en nombre del docente.
            </p>
            <p>
              <strong>No ingreses datos sensibles innecesarios</strong> como diagnósticos médicos, información de salud
              mental o datos económicos detallados. Usa solo la información académica necesaria.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">5. Almacenamiento y seguridad</h2>
            <p>
              Los datos se almacenan en servidores seguros provistos por Supabase (infraestructura en la nube con
              cifrado en tránsito y en reposo). Durante el período de piloto, los datos pueden ser eliminados al
              finalizar el piloto con previo aviso.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-semibold text-base">6. Derechos del usuario (ARCOP — Ley 21.719)</h2>
            <p>
              En preparación y alineación con la Ley 21.719 sobre Protección de Datos Personales (cuya vigencia rige a contar del 1 de diciembre de 2026), puedes ejercer tus derechos de
              Acceso, Rectificación, Supresión, Oposición, Portabilidad y Bloqueo. Responderemos en el plazo legal de 30 días corridos (prorrogable por hasta 30 días adicionales según la normativa).
            </p>
            <div className="pt-1">
              <Link
                href="/privacidad/solicitud-arcop"
                className="inline-flex items-center text-sm font-semibold text-primary hover:underline bg-primary/10 px-3.5 py-2 rounded-lg"
              >
                Ingresar solicitud en el Portal de Autoservicio ARCOP →
              </Link>
            </div>
            <p className="text-xs text-muted-foreground">
              También puedes escribir directamente a{" "}
              <a href="mailto:maviinnovaition@gmail.com" className="text-primary underline">
                maviinnovaition@gmail.com
              </a>
              .
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">7. Cambios a esta política</h2>
            <p>
              Durante el piloto, esta política puede actualizarse. Los cambios relevantes serán comunicados por correo
              electrónico a los usuarios registrados.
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
