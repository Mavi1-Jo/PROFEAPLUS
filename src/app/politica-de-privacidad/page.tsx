import Link from "next/link";
import { LEGAL_PRIVACY_VERSION, LEGAL_BRAND_NAME } from "@/lib/legal/legal-versions";

export default function PoliticaPrivacidadPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50 dark:from-slate-950 dark:via-indigo-950/20 dark:to-slate-900 py-12 px-4">
      <div className="max-w-3xl mx-auto space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Política de Privacidad — {LEGAL_BRAND_NAME}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Última actualización: 16 de junio de 2026<br />
            Versión: {LEGAL_PRIVACY_VERSION}
          </p>
        </div>

        <div className="bg-white/80 dark:bg-card/80 backdrop-blur-sm rounded-xl p-6 shadow space-y-6 text-sm text-foreground leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-semibold text-base">1. Objeto</h2>
            <p>Esta Política de Privacidad explica cómo {LEGAL_BRAND_NAME} recopila, utiliza, almacena, protege, comparte y elimina datos personales en el contexto de sus servicios digitales de apoyo docente. Se aplica al sitio web, aplicación, módulos, formularios, paneles, correos, servicios de soporte y funcionalidades de inteligencia artificial.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">2. Principios de tratamiento</h2>
            <p>{LEGAL_BRAND_NAME} busca tratar datos personales bajo principios de licitud, lealtad, transparencia, finalidad, proporcionalidad, minimización, calidad, seguridad, confidencialidad, responsabilidad y respeto de los derechos de los titulares. Cuando se traten datos de estudiantes o menores de edad, se aplicarán medidas adicionales de prudencia, minimización y protección.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">3. Datos que recopilamos</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Datos de cuenta:</strong> Nombre, correo, contraseña, rol, institución, preferencias.</li>
              <li><strong>Datos de uso:</strong> Módulos utilizados, fechas de acceso, eventos técnicos, datos de dispositivo.</li>
              <li><strong>Contenido cargado por el usuario:</strong> Planificaciones, documentos, evaluaciones, textos, instrucciones.</li>
              <li><strong>Datos de estudiantes:</strong> Nombre o identificador, curso, desempeño, observaciones, evaluaciones, si el usuario los ingresa.</li>
              <li><strong>Datos de facturación y pago:</strong> Nombre, dirección, plan, estado de pago.</li>
              <li><strong>Datos de soporte:</strong> Solicitudes, mensajes, historial.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">4. Datos que no deben ingresarse salvo autorización</h2>
            <p>El usuario no debe ingresar diagnósticos médicos, psicológicos, psiquiátricos, datos biométricos, situación socioeconómica, información familiar sensible, religión o vida sexual, salvo que cuente con autorización expresa, base legal y necesidad pedagógica real.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">5. Finalidades del tratamiento</h2>
            <p>Los datos se tratan para: crear cuentas, prestar el servicio, generar contenidos con IA, personalizar la experiencia, dar soporte, mantener la seguridad, gestionar pagos, cumplir obligaciones legales y realizar analítica operativa.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">6. Bases legales</h2>
            <p>Dependiendo del caso, el tratamiento se basa en la ejecución del contrato, el consentimiento del titular, el cumplimiento de obligaciones legales, o el interés legítimo / función educativa (para el docente que ingresa datos).</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">7. Datos de estudiantes y responsabilidad del usuario</h2>
            <p>El docente o institución que ingresa datos de estudiantes declara que cuenta con autorización, base legal o mandato institucional para hacerlo. {LEGAL_BRAND_NAME} no puede verificar si el usuario obtuvo permisos. El usuario es responsable de informar a estudiantes/apoderados y evitar datos excesivos.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">8. Menores de edad</h2>
            <p>{LEGAL_BRAND_NAME} está orientado a docentes y adultos. No está diseñado para que menores creen cuentas directamente. Si el servicio implica datos de menores, el usuario debe asegurarse de contar con base legal.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">9. Inteligencia artificial y proveedores de IA</h2>
            <p>Procuramos minimizar la información enviada a proveedores de IA y aplicar medidas de seguridad. El usuario debe evitar incluir datos personales identificables si no es estrictamente necesario. {LEGAL_BRAND_NAME} no usa contenido de estudiantes para crear perfiles médicos o decisiones automatizadas finales.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">10. Encargados, proveedores y terceros</h2>
            <p>{LEGAL_BRAND_NAME} puede compartir datos con proveedores de infraestructura, IA, correo, soporte o pagos. Estos proveedores tratan los datos conforme a instrucciones y contratos. {LEGAL_BRAND_NAME} no vende datos personales de estudiantes.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">11. Transferencias internacionales</h2>
            <p>Los datos pueden ser transferidos o tratados fuera del país del usuario, utilizando proveedores cloud e infraestructura global con medidas razonables de resguardo y protección.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">12. Conservación de datos</h2>
            <p>Conservaremos los datos mientras la cuenta esté activa o durante el tiempo necesario para cumplir las finalidades. El usuario puede solicitar la eliminación de datos conforme a la ley.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">13. Seguridad y confidencialidad</h2>
            <p>Aplicamos medidas técnicas y organizativas razonables, pero ningún sistema es completamente seguro. El usuario también debe proteger sus credenciales y dispositivos.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">14. Derechos de los titulares</h2>
            <p>Los titulares tienen derecho de acceso, rectificación, supresión, oposición, portabilidad, entre otros. Pueden ejercerlos contactando a {LEGAL_BRAND_NAME}.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">15. Solicitudes relacionadas con estudiantes</h2>
            <p>Si una solicitud involucra datos de estudiantes ingresados por el docente, {LEGAL_BRAND_NAME} actuando como encargado podrá remitir la solicitud a la institución responsable.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">16. Cookies y analítica</h2>
            <p>Podemos utilizar cookies para mantener sesión, preferencias y analizar rendimiento. También utilizamos datos agregados o anonimizados para métricas y mejoras.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">17. Decisiones automatizadas</h2>
            <p>{LEGAL_BRAND_NAME} no debe utilizarse para tomar decisiones automatizadas finales con efectos jurídicos o significativos sobre estudiantes. Entrega sugerencias que deben ser revisadas por un humano.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">18. Incidentes de seguridad</h2>
            <p>Si ocurre un incidente que afecte datos personales y requiera notificación, {LEGAL_BRAND_NAME} adoptará medidas razonables para evaluar, mitigar, documentar y notificar según corresponda.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">19. Contacto y cambios</h2>
            <p>Para consultas, puede contactar a [Correo de privacidad]. Podremos actualizar esta política e informaremos cambios relevantes.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">20. Recomendación de minimización docente</h2>
            <p>Recomendamos a los docentes ingresar solo datos mínimos, usar seudónimos, evitar información sensible innecesaria y revisar siempre los resultados generados.</p>
          </section>
        </div>

        <Link href="/signup" className="text-sm text-primary hover:underline block text-center">
          ← Volver al registro
        </Link>
      </div>
    </div>
  );
}
