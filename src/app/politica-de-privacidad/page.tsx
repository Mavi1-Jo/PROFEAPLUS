import Link from "next/link";
import { LEGAL_PRIVACY_VERSION, LEGAL_BRAND_NAME } from "@/lib/legal/legal-versions";

export default function PoliticaPrivacidadPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50 py-12 px-4">
      <div className="max-w-3xl mx-auto space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Política de Privacidad — {LEGAL_BRAND_NAME}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Última actualización: 16 de junio de 2026<br />
            Versión: {LEGAL_PRIVACY_VERSION}
          </p>
        </div>

        <div className="bg-white/80 backdrop-blur-sm rounded-xl p-6 shadow space-y-6 text-sm text-foreground leading-relaxed">
          
          <section className="space-y-2">
            <h2 className="font-semibold text-base">1. Objeto</h2>
            <p>La presente Política de Privacidad describe cómo {LEGAL_BRAND_NAME} recopila, utiliza, protege y comparte la información personal de sus usuarios (docentes, profesionales de la educación e instituciones), estableciendo un estándar de cumplimiento con la normativa chilena (incluida la Ley 21.719) e integrando principios internacionales responsables.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">2. Identidad del responsable</h2>
            <p>El responsable del tratamiento de los datos del usuario es [Razón social], con [RUT/ID fiscal] y domicilio en [Domicilio]. Puede ser contactado a través del [Correo de privacidad].</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">3. Datos que recopilamos</h2>
            <p>Recopilamos información proporcionada directamente por el usuario, aquella recolectada de forma automática durante el uso de la plataforma, y datos generados a partir de las integraciones tecnológicas necesarias para el servicio.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">4. Datos de cuenta</h2>
            <p>Al crear una cuenta, solicitamos información como nombre, correo electrónico y contraseña encriptada. Estos datos se utilizan para la autenticación y comunicación de servicio.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">5. Datos de uso</h2>
            <p>Recopilamos información técnica sobre cómo interactúa el usuario con la plataforma (ej. frecuencia de uso de herramientas, tipos de reportes generados), así como datos del dispositivo (dirección IP, tipo de navegador) para mejorar la seguridad y la experiencia del usuario.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">6. Documentos y contenido del usuario</h2>
            <p>Los archivos, planificaciones, evaluaciones y materiales que el usuario sube a {LEGAL_BRAND_NAME} son procesados para brindar el servicio, no se utilizan para perfilar usuarios de manera no autorizada y permanecen bajo control del usuario.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">7. Datos de estudiantes</h2>
            <p>{LEGAL_BRAND_NAME} no está diseñado para que niños creen cuentas ni interactúen con la plataforma directamente. Procesamos datos de estudiantes únicamente cuando el docente los ingresa en su labor pedagógica. No vendemos ni compartimos datos de estudiantes a terceros para fines de marketing o publicidad.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">8. Datos sensibles y menores de edad</h2>
            <p>Tratamos información de menores estrictamente como datos de terceros ingresados por el usuario. No se deben ingresar datos de carácter clínico, psicológico o médico. Si es necesario procesar datos sobre necesidades educativas, deberá contar con las bases legales, y ser de uso puramente pedagógico.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">9. Datos de facturación y pagos</h2>
            <p>Los datos de tarjetas de crédito o débito son procesados directamente por pasarelas de pago seguras (como MercadoPago). {LEGAL_BRAND_NAME} no almacena los números completos de sus tarjetas.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">10. Datos de soporte</h2>
            <p>Cuando nos contacta por soporte técnico, almacenamos la correspondencia, correos electrónicos y la información compartida para resolver el problema.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">11. Finalidades del tratamiento</h2>
            <p>El tratamiento tiene como fin principal proveer los servicios SaaS descritos, personalizar la experiencia del docente, garantizar la seguridad, procesar pagos y mejorar continuamente los algoritmos y la plataforma.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">12. Bases legales</h2>
            <p>El tratamiento de los datos del usuario se basa principalmente en la ejecución del contrato (Términos y Condiciones). Para envíos de boletines y marketing, se requiere consentimiento explícito. Para seguridad, el interés legítimo.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">13. Roles: responsable, encargado y responsable independiente</h2>
            <p>Respecto a los datos de la cuenta del docente, somos el Responsable del tratamiento. Respecto a los datos de estudiantes ingresados, el docente/institución es el Responsable y {LEGAL_BRAND_NAME} actúa como Encargado (o Procesador) del tratamiento bajo las instrucciones del usuario.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">14. Responsabilidad del docente/institución al ingresar datos</h2>
            <p>El docente o institución declara poseer la autorización legal, consentimiento informado o mandato institucional necesario para ingresar y procesar datos de sus alumnos en la plataforma.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">15. Inteligencia artificial y proveedores de IA</h2>
            <p>{LEGAL_BRAND_NAME} utiliza APIs de Inteligencia Artificial (ej. Google Gemini, OpenAI) para procesar contenidos. Los datos necesarios se transmiten cifrados para generar las sugerencias. Estas empresas operan como sub-encargados y están sujetas a estrictas obligaciones de confidencialidad.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">16. Proveedores externos</h2>
            <p>Empleamos servicios de infraestructura en la nube, bases de datos (ej. Supabase) y analítica (sub-encargados). Compartimos los datos estrictamente necesarios bajo acuerdos de confidencialidad y procesamiento de datos vigentes.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">17. Transferencias internacionales</h2>
            <p>Al ser una plataforma digital, la información puede ser almacenada o procesada en servidores ubicados fuera de su país de residencia. El usuario acepta esta transferencia internacional con fines operativos, garantizando estándares adecuados de protección.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">18. Conservación y eliminación</h2>
            <p>Mantenemos la información mientras la cuenta esté activa. Los usuarios pueden solicitar la eliminación de su cuenta y datos asociados en cualquier momento. Tras la solicitud, los datos serán eliminados o anonimizados, salvo aquellos exigidos por ley (ej. registros de facturación).</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">19. Seguridad</h2>
            <p>Aplicamos medidas técnicas y organizativas (encriptación en reposo y en tránsito, control de accesos, RLS) para prevenir pérdida o acceso no autorizado. Sin embargo, no se garantiza la invulnerabilidad total de ningún sistema de internet.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">20. Incidentes</h2>
            <p>En caso de confirmarse una brecha de seguridad que ponga en riesgo los datos personales, notificaremos a los usuarios afectados y a las autoridades competentes en los plazos legales establecidos.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">21. Derechos de los titulares</h2>
            <p>Los titulares tienen derecho de Acceso, Rectificación, Cancelación y Oposición (ARCO), entre otros, sujetos a las limitaciones de la ley aplicable en su jurisdicción. Pueden ejercerlos contactándonos.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">22. Solicitudes relacionadas con estudiantes</h2>
            <p>Si recibimos solicitudes de apoderados o alumnos respecto a datos donde actuamos como encargados (procesadores), derivaremos la solicitud a la institución o docente responsable para que ellos decidan y gestionen conforme a derecho.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">23. Cookies</h2>
            <p>Utilizamos cookies de sesión y técnicas indispensables para la autenticación y funcionamiento del servicio, y cookies analíticas para entender el uso general de la plataforma.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">24. Analítica agregada</h2>
            <p>Podremos desvincular o anonimizar datos para generar métricas estadísticas generales, las cuales no identifican a ninguna persona y pueden ser utilizadas libremente para mejorar nuestro producto.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">25. Decisiones automatizadas</h2>
            <p>{LEGAL_BRAND_NAME} asiste al docente generando borradores. No tomamos decisiones íntegramente automatizadas que produzcan efectos jurídicos significativos sobre los estudiantes, ya que la revisión y decisión final corresponde al docente humano.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">26. Contacto de privacidad</h2>
            <p>Puede dirigir cualquier consulta relativa a la privacidad o la gestión de sus datos enviando un mensaje al [Correo de privacidad]. Si corresponde, la solicitud será gestionada por nuestro [Delegado/encargado de privacidad, si aplica].</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">27. Cambios de política</h2>
            <p>Nos reservamos el derecho a modificar esta Política en función de actualizaciones legales o del servicio. Notificaremos los cambios sustanciales de manera destacada dentro de la plataforma.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">28. Recomendación de minimización para docentes</h2>
            <p>Recomendamos firmemente a los docentes ingresar solo los datos mínimos indispensables. Sugerimos usar identificadores, seudónimos, o las iniciales en lugar de nombres completos, y abstenerse de agregar historiales sensibles al contexto de la IA cuando no sea estrictamente necesario para la evaluación.</p>
          </section>

        </div>

        <Link href="/signup" className="text-sm text-primary hover:underline block text-center">
          ← Volver al registro
        </Link>
      </div>
    </div>
  );
}
