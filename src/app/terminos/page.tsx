import Link from "next/link";
import { LEGAL_TERMS_VERSION, LEGAL_BRAND_NAME } from "@/lib/legal/legal-versions";

export default function TerminosPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50 py-12 px-4">
      <div className="max-w-3xl mx-auto space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Términos y Condiciones de Uso — {LEGAL_BRAND_NAME}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Última actualización: 16 de junio de 2026<br />
            Versión: {LEGAL_TERMS_VERSION}
          </p>
        </div>

        <div className="bg-white/80 backdrop-blur-sm rounded-xl p-6 shadow space-y-6 text-sm text-foreground leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-semibold text-base">1. Aceptación de términos</h2>
            <p>Al acceder y utilizar {LEGAL_BRAND_NAME}, aceptas estar sujeto a estos Términos y Condiciones. Si no estás de acuerdo con alguna parte de los términos, no podrás acceder al servicio.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">2. Naturaleza del servicio</h2>
            <p>{LEGAL_BRAND_NAME} es una plataforma SaaS (Software as a Service) impulsada por Inteligencia Artificial diseñada para optimizar y asistir en tareas docentes y administrativas de educadores.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">3. Profe A+ como herramienta de apoyo docente</h2>
            <p>{LEGAL_BRAND_NAME} no reemplaza el criterio profesional, pedagógico o ético del docente. Es estrictamente una herramienta de apoyo para agilizar procesos.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">4. La IA entrega borradores/sugerencias, no decisiones finales</h2>
            <p>Todo el contenido generado por {LEGAL_BRAND_NAME} constituye únicamente sugerencias o borradores iniciales. La IA puede cometer errores (alucinaciones) o generar información imprecisa.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">5. Responsabilidad del usuario/docente/institución</h2>
            <p>El usuario es el único responsable de revisar, editar, aprobar y aplicar el contenido generado por la plataforma en su entorno educativo.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">6. Uso permitido</h2>
            <p>Se otorga una licencia limitada, no exclusiva e intransferible para usar {LEGAL_BRAND_NAME} exclusivamente para fines educativos y profesionales lícitos.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">7. Uso prohibido</h2>
            <p>Está prohibido utilizar la plataforma para generar contenido ilegal, discriminatorio, ofensivo, o para realizar ingeniería inversa, scraping de datos o revender el servicio sin autorización.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">8. Datos de estudiantes y menores</h2>
            <p>El usuario declara y garantiza que cuenta con la autorización y base legal necesaria para ingresar datos de estudiantes. Recomendamos anonimizar los datos usando solo iniciales cuando sea posible.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">9. Prohibición de diagnóstico clínico</h2>
            <p>{LEGAL_BRAND_NAME} NO realiza diagnósticos médicos, psicológicos, ni clínicos. Cualquier mención a necesidades educativas especiales es puramente pedagógica y no clínica.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">10. Revisión humana obligatoria</h2>
            <p>Es obligación absoluta del usuario realizar una revisión humana exhaustiva de cualquier evaluación, informe o planificación antes de su uso real.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">11. Documentos y contenido cargado por el usuario</h2>
            <p>Al cargar documentos en {LEGAL_BRAND_NAME}, el usuario retiene sus derechos de propiedad, pero nos otorga el derecho de procesarlos temporalmente para proveer el servicio.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">12. Propiedad intelectual</h2>
            <p>Todo el código, diseño y algoritmos de la plataforma son propiedad exclusiva de [Razón social]. El contenido generado resultante es propiedad del usuario.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">13. Proveedores externos</h2>
            <p>Utilizamos proveedores de IA de terceros (como OpenAI o Google). El usuario acepta que su información procesada puede interactuar con las APIs de estos proveedores bajo sus propios términos de servicio.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">14. Seguridad</h2>
            <p>Implementamos medidas técnicas razonables para proteger la información, sin embargo, ningún sistema es infalible y no podemos garantizar la seguridad absoluta de los datos transmitidos.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">15. Disponibilidad del servicio</h2>
            <p>{LEGAL_BRAND_NAME} se proporciona &quot;tal cual&quot; y &quot;según disponibilidad&quot;. Nos reservamos el derecho de interrumpir el servicio para mantenimiento con o sin previo aviso.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">16. Planes, pagos y facturación</h2>
            <p>Los servicios premium están sujetos a pago. Las tarifas, condiciones de suscripción y políticas de reembolso se especificarán al momento de la contratación.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">17. Suspensión o término</h2>
            <p>Podemos suspender o cancelar tu cuenta de forma inmediata si incumples estos Términos y Condiciones, sin que esto genere derecho a indemnización.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">18. Exclusión de garantías</h2>
            <p>No ofrecemos garantías explícitas o implícitas sobre la idoneidad, exactitud o fiabilidad de la plataforma para un propósito en particular.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">19. Limitación de responsabilidad</h2>
            <p>En la máxima medida permitida por ley, {LEGAL_BRAND_NAME} no será responsable por daños indirectos, incidentales o consecuentes. Esta limitación no excluye responsabilidad por dolo, culpa grave o derechos irrenunciables según la ley local.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">20. Indemnidad del usuario por uso indebido</h2>
            <p>El usuario acepta indemnizar y eximir de responsabilidad a {LEGAL_BRAND_NAME} frente a cualquier reclamo de terceros derivado de su uso indebido del servicio o violación de estos términos.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">21. Normativa local e internacional</h2>
            <p>El uso del servicio debe ajustarse a las leyes aplicables en la jurisdicción del usuario, especialmente aquellas relacionadas con privacidad en el entorno educativo.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">22. Cambios en los términos</h2>
            <p>Nos reservamos el derecho a modificar estos términos en cualquier momento. Notificaremos cambios sustanciales a través de la plataforma. El uso continuado del servicio constituirá la aceptación de los nuevos términos.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">23. Legislación aplicable</h2>
            <p>Estos Términos y Condiciones se rigen por las leyes de [Jurisdicción]. Cualquier disputa estará sujeta a los tribunales competentes de dicha jurisdicción.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">24. Contacto</h2>
            <p>Para dudas, reclamos o ejercicio de derechos ARCO, contáctanos a: [Correo legal] o en [Domicilio]. Razón Social: [Razón social] / RUT: [RUT/ID fiscal].</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">25. Aceptación expresa</h2>
            <p>Al marcar la casilla correspondiente durante el registro o al primer acceso de nuestra plataforma, declaras haber leído, comprendido y aceptado expresamente y en su totalidad estos Términos y Condiciones.</p>
          </section>
        </div>

        <Link href="/signup" className="text-sm text-primary hover:underline block text-center">
          ← Volver al registro
        </Link>
      </div>
    </div>
  );
}
