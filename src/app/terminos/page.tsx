import Link from "next/link";
import { LEGAL_TERMS_VERSION, LEGAL_BRAND_NAME } from "@/lib/legal/legal-versions";

export default function TerminosPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50 dark:from-slate-950 dark:via-indigo-950/20 dark:to-slate-900 py-12 px-4">
      <div className="max-w-3xl mx-auto space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Términos y Condiciones de Uso — {LEGAL_BRAND_NAME}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Última actualización: 16 de junio de 2026<br />
            Versión: {LEGAL_TERMS_VERSION}
          </p>
        </div>

        <div className="bg-white/80 dark:bg-card/80 backdrop-blur-sm rounded-xl p-6 shadow space-y-6 text-sm text-foreground leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-semibold text-base">1. Aceptación de los términos</h2>
            <p>Al crear una cuenta, acceder, navegar, contratar, probar o utilizar {LEGAL_BRAND_NAME} o cualquiera de sus módulos, el usuario declara haber leído, entendido y aceptado estos Términos y Condiciones, la Política de Privacidad, la Política de Cookies cuando corresponda, y cualquier anexo, aviso o instrucción operativa publicada dentro de la plataforma.</p>
            <p>Si el usuario utiliza {LEGAL_BRAND_NAME} en representación de un establecimiento educacional, sostenedor, institución, empresa, fundación, organismo público, equipo docente u otra entidad, declara contar con facultades suficientes para aceptar estos términos en nombre de dicha entidad y para ingresar, cargar, tratar o administrar información en la plataforma.</p>
            <p>Si el usuario no está de acuerdo con estos términos, no debe utilizar {LEGAL_BRAND_NAME}.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">2. Naturaleza del servicio</h2>
            <p>{LEGAL_BRAND_NAME} es una plataforma digital de apoyo docente que utiliza tecnología, automatización e inteligencia artificial para ayudar a profesores, equipos pedagógicos e instituciones educacionales en tareas tales como planificación, generación de materiales, preparación de evaluaciones, organización pedagógica, reportes, comunicaciones, análisis de información y otras funciones relacionadas con la gestión educativa.</p>
            <p>{LEGAL_BRAND_NAME} es una herramienta de apoyo y no reemplaza el criterio profesional del docente, la normativa interna del establecimiento, las instrucciones de la autoridad educacional competente, los programas oficiales, la revisión humana, la autorización de apoderados o estudiantes cuando corresponda, ni las obligaciones legales del usuario o institución.</p>
            <p>Todo contenido generado por IA debe considerarse borrador, sugerencia o apoyo preliminar. El usuario es responsable de revisar, corregir, validar, adaptar y aprobar cualquier resultado antes de utilizarlo con estudiantes, apoderados, directivos, autoridades, terceros o en cualquier contexto formal.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">3. Definiciones</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Plataforma:</strong> el sitio web, aplicación, servicios, módulos, herramientas, APIs, formularios, paneles, bases de datos, interfaces y funcionalidades asociadas a {LEGAL_BRAND_NAME}.</li>
              <li><strong>Usuario:</strong> cualquier persona que accede o utiliza {LEGAL_BRAND_NAME}, incluyendo docentes, directivos, administrativos, coordinadores, sostenedores, instituciones, evaluadores, usuarios de prueba y usuarios pagados.</li>
              <li><strong>Docente:</strong> usuario que utiliza {LEGAL_BRAND_NAME} para fines pedagógicos, curriculares, evaluativos, administrativos o comunicacionales.</li>
              <li><strong>Institución:</strong> establecimiento educacional, sostenedor, empresa, fundación, entidad pública, privada o persona jurídica que habilita o autoriza el uso de {LEGAL_BRAND_NAME}.</li>
              <li><strong>Contenido del usuario:</strong> información, documentos, textos, imágenes, archivos, datos, instrucciones, prompts, listados, nombres, evaluaciones, planificaciones, respuestas, rúbricas, reportes u otros materiales cargados, escritos o enviados por el usuario.</li>
              <li><strong>Contenido generado:</strong> respuestas, textos, planificaciones, evaluaciones, guías, reportes, sugerencias, análisis, rúbricas, comunicaciones, materiales o documentos producidos por la plataforma o por modelos de inteligencia artificial.</li>
              <li><strong>Datos personales:</strong> cualquier información relativa a una persona natural identificada o identificable.</li>
              <li><strong>Datos de estudiantes:</strong> cualquier información referida directa o indirectamente a estudiantes, incluyendo nombres, curso, desempeño, calificaciones, observaciones, asistencia, conducta, necesidades pedagógicas, adecuaciones, comunicaciones, reportes o cualquier información escolar.</li>
              <li><strong>Datos sensibles:</strong> datos que por su naturaleza requieren mayor protección, incluyendo datos de salud, diagnósticos, neurodivergencias, discapacidad, situación socioeconómica, origen racial o étnico, religión, opiniones políticas, vida sexual, datos biométricos, datos de menores, antecedentes disciplinarios delicados u otros protegidos por la ley aplicable.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">4. Elegibilidad y cuentas</h2>
            <p>Para utilizar {LEGAL_BRAND_NAME}, el usuario debe tener capacidad legal suficiente o actuar autorizado por una institución competente.</p>
            <p>El usuario se compromete a entregar información verdadera, actual, completa y verificable al registrarse o contratar el servicio.</p>
            <p>El usuario es responsable de mantener la confidencialidad de sus credenciales, contraseñas, sesiones, correos de acceso y dispositivos. Toda actividad realizada desde su cuenta se presumirá efectuada por el usuario, salvo prueba en contrario.</p>
            <p>El usuario debe notificar inmediatamente a {LEGAL_BRAND_NAME} ante cualquier uso no autorizado, pérdida de acceso, sospecha de filtración, suplantación, vulneración de cuenta o incidente de seguridad.</p>
            <p>{LEGAL_BRAND_NAME} podrá suspender, bloquear o restringir cuentas cuando exista sospecha razonable de abuso, fraude, uso no autorizado, riesgo de seguridad, infracción legal, incumplimiento contractual o uso contrario a estos términos.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">5. Uso permitido</h2>
            <p>El usuario puede utilizar {LEGAL_BRAND_NAME} exclusivamente para fines lícitos, educativos, pedagógicos, administrativos, curriculares, evaluativos o de apoyo docente.</p>
            <p>El usuario se compromete a usar la plataforma de manera responsable, ética, segura y conforme a la legislación aplicable, políticas internas de su institución y buenas prácticas educativas.</p>
            <p>El usuario debe revisar y validar todos los materiales antes de aplicarlos o compartirlos.</p>
            <p>El usuario debe adaptar los contenidos a la realidad de su curso, país, currículum, edad de los estudiantes, nivel educativo, diversidad del aula, instrucciones institucionales y normativa local.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">6. Uso prohibido</h2>
            <p>El usuario no podrá utilizar {LEGAL_BRAND_NAME} para:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Cargar, tratar o compartir datos personales sin autorización, base legal o legitimación suficiente.</li>
              <li>Cargar datos sensibles de estudiantes salvo que exista autorización expresa, base legal suficiente, necesidad pedagógica real y medidas de minimización.</li>
              <li>Solicitar diagnósticos médicos, psicológicos, psiquiátricos, neurológicos, jurídicos o clínicos.</li>
              <li>Usar la plataforma para tomar decisiones automatizadas con efectos significativos sobre estudiantes sin revisión humana.</li>
              <li>Generar contenido discriminatorio, abusivo, sexual, violento, ilegal, engañoso, difamatorio o dañino.</li>
              <li>Reemplazar evaluaciones profesionales, diagnósticos especializados, decisiones disciplinarias, resoluciones institucionales o actos administrativos obligatorios.</li>
              <li>Suplantar identidad o acceder a cuentas ajenas.</li>
              <li>Intentar vulnerar la seguridad, disponibilidad, integridad o confidencialidad de la plataforma.</li>
              <li>Extraer, copiar, revender, sublicenciar, explotar o automatizar indebidamente el servicio.</li>
              <li>Usar la plataforma para entrenamiento de sistemas externos, scraping, minería no autorizada o ingeniería inversa.</li>
              <li>Subir malware, código malicioso, enlaces peligrosos o archivos que comprometan seguridad.</li>
              <li>Infringir derechos de propiedad intelectual de terceros.</li>
              <li>Publicar contenido generado sin revisión docente cuando ello pueda afectar derechos de estudiantes, apoderados, colegas o instituciones.</li>
              <li>Ingresar datos de menores sin contar con las autorizaciones, bases legales o instrucciones institucionales requeridas.</li>
              <li>Utilizar {LEGAL_BRAND_NAME} en países, contextos o actividades donde su uso esté prohibido por ley.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">7. Responsabilidad del docente y de la institución</h2>
            <p>El docente, institución o usuario que carga datos, documentos o información en {LEGAL_BRAND_NAME} declara y garantiza que:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>El docente/institución debe contar con autorización, base legal, mandato institucional o legitimación suficiente para tratar datos de estudiantes.</li>
              <li>La información ingresada es pertinente, necesaria, proporcional y adecuada para el fin pedagógico buscado.</li>
              <li>Evitará ingresar datos personales excesivos o innecesarios.</li>
              <li>El usuario debe evitar ingresar datos sensibles salvo autorización expresa, base legal suficiente y necesidad pedagógica real.</li>
              <li>Ha obtenido las autorizaciones de estudiantes, padres, madres, tutores, apoderados o institución cuando corresponda.</li>
              <li>Cumple con la legislación educacional, laboral, de protección de datos, propiedad intelectual, niñez, adolescencia, consumidores y demás normas aplicables en su país.</li>
              <li>Revisará todo resultado generado antes de utilizarlo.</li>
              <li>No usará contenidos generados como decisión automática final.</li>
              <li>Mantendrá criterio profesional, pedagógico y humano en todo momento.</li>
              <li>Será responsable por el uso que dé a los contenidos generados fuera de la plataforma.</li>
            </ul>
            <p>{LEGAL_BRAND_NAME} no será responsable por consecuencias derivadas de información incorrecta, incompleta, ilegal, no autorizada, sensible, excesiva o descontextualizada ingresada por el usuario.</p>
            <p>{LEGAL_BRAND_NAME} no será responsable por decisiones pedagógicas, evaluativas, disciplinarias, institucionales o administrativas adoptadas por el usuario con base en resultados que no hayan sido revisados, corregidos y validados profesionalmente.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">8. Inteligencia artificial y límites del contenido generado</h2>
            <p>El usuario entiende y acepta que los sistemas de inteligencia artificial pueden generar respuestas inexactas, incompletas, desactualizadas, sesgadas, ambiguas, no pertinentes o no ajustadas a su contexto específico.</p>
            <p>{LEGAL_BRAND_NAME} no garantiza que el contenido generado sea perfecto, completo, correcto, actualizado, libre de errores o adecuado para todos los fines.</p>
            <p>La plataforma puede producir sugerencias útiles, pero el usuario debe verificar: adecuación curricular, exactitud factual, pertinencia por edad y nivel, inclusión y lenguaje respetuoso, coherencia con la normativa local, ausencia de sesgos o discriminación, correspondencia con instrucciones institucionales, calidad pedagógica, legalidad y autorización de uso, protección de datos personales.</p>
            <p>El usuario no debe presentar contenido generado por IA como si fuera una decisión profesional definitiva sin revisión humana.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">9. Prohibición de diagnóstico clínico o tratamiento especializado</h2>
            <p>{LEGAL_BRAND_NAME} no realiza diagnósticos médicos, psicológicos, neurológicos, psiquiátricos ni psicopedagógicos clínicos.</p>
            <p>Los contenidos relacionados con inclusión, diversidad, apoyo pedagógico o necesidades educativas se entregan como orientaciones generales no clínicas.</p>
            <p>El usuario no debe usar {LEGAL_BRAND_NAME} para diagnosticar estudiantes, inferir enfermedades, etiquetar condiciones, determinar tratamientos, reemplazar especialistas, emitir informes clínicos, tomar decisiones de salud o definir intervenciones profesionales fuera del ámbito pedagógico general.</p>
            <p>Cualquier situación relacionada con salud, seguridad, riesgo, violencia, abuso, autolesión, vulneración de derechos o emergencia debe ser derivada a los canales institucionales y profesionales competentes.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">10. Datos de estudiantes y menores de edad</h2>
            <p>El usuario reconoce que los datos de estudiantes, especialmente menores de edad, requieren especial cuidado.</p>
            <p>El usuario debe minimizar la información ingresada. Siempre que sea posible, debe utilizar iniciales, códigos, seudónimos, grupos o descripciones generales en lugar de nombres completos u otros identificadores directos.</p>
            <p>El usuario debe evitar ingresar datos de salud, diagnósticos, antecedentes familiares, datos socioeconómicos, información disciplinaria delicada o cualquier dato sensible si no cuenta con autorización expresa, base legal suficiente y necesidad pedagógica real.</p>
            <p>Cuando la legislación aplicable exija consentimiento del padre, madre, tutor, apoderado o representante legal, el usuario o institución será responsable de obtenerlo, conservarlo y acreditarlo.</p>
            <p>{LEGAL_BRAND_NAME} podrá recomendar buenas prácticas de minimización, pero no puede verificar por sí sola si el usuario cuenta con todas las autorizaciones requeridas para cada dato ingresado.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">11. Roles en protección de datos</h2>
            <p>Según el caso, {LEGAL_BRAND_NAME} podrá actuar como: Responsable del tratamiento (respecto de datos de cuenta), Encargado o procesador (respecto de datos que el usuario carga), o Responsable independiente (seguridad y cumplimiento).</p>
            <p>El usuario o institución será responsable de determinar si actúa como responsable, corresponsable, encargado, representante o autorizado respecto de los datos que ingresa.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">12. Propiedad intelectual</h2>
            <p>{LEGAL_BRAND_NAME} y sus componentes son propiedad de su titular o licenciantes. El usuario conserva los derechos sobre el contenido que carga en la plataforma. El usuario otorga a {LEGAL_BRAND_NAME} una licencia limitada para procesar el contenido con el fin de prestar el servicio.</p>
            <p>El contenido generado por la plataforma podrá ser utilizado por el usuario para fines educativos internos, siempre que revise su exactitud, legalidad y adecuación, y siempre que no infrinja derechos de terceros.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">13. Contenido de terceros y documentos cargados</h2>
            <p>El usuario declara que cuenta con derechos, licencias, permisos o excepciones legales suficientes para subir documentos u otros materiales.</p>
            <p>{LEGAL_BRAND_NAME} no será responsable por infracciones de propiedad intelectual derivadas de documentos cargados por el usuario sin autorización.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">14. Planes, pagos y facturación</h2>
            <p>Los planes, precios, límites de uso, condiciones de contratación y medios de pago serán informados en la plataforma. {LEGAL_BRAND_NAME} podrá modificar precios o condiciones previas comunicaciones razonables.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">15. Uso razonable, límites técnicos y disponibilidad</h2>
            <p>{LEGAL_BRAND_NAME} podrá aplicar límites razonables de uso para proteger la estabilidad del servicio.</p>
            <p>La plataforma puede verse afectada por mantenimiento, errores, caídas o problemas de terceros. {LEGAL_BRAND_NAME} no garantiza disponibilidad ininterrumpida o permanente.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">16. Proveedores externos</h2>
            <p>{LEGAL_BRAND_NAME} puede utilizar proveedores tecnológicos externos (hosting, IA, pagos, etc.). El usuario entiende que algunos procesos dependen de estos proveedores.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">17. Seguridad</h2>
            <p>{LEGAL_BRAND_NAME} aplicará medidas técnicas razonables para proteger la información. Sin embargo, ningún sistema es completamente infalible. El usuario también debe aplicar medidas de seguridad propias.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">18. Incidentes de seguridad</h2>
            <p>En caso de incidente de seguridad, {LEGAL_BRAND_NAME} adoptará medidas razonables para investigarlo, mitigarlo y notificar a los usuarios o autoridades cuando corresponda legalmente.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">19. Suspensión o terminación</h2>
            <p>{LEGAL_BRAND_NAME} podrá suspender o terminar el acceso del usuario si incumple estos términos, usa indebidamente datos, infringe derechos, compromete la seguridad o entrega información falsa.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">20. Exclusión de garantías</h2>
            <p>{LEGAL_BRAND_NAME} se entrega &quot;tal como está&quot;. No garantizamos que el servicio sea ininterrumpido, libre de errores o que el contenido generado sea siempre correcto.</p>
            <p>Nada de estos términos limita responsabilidades legales propias de {LEGAL_BRAND_NAME} que no puedan excluirse por ley.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">21. Limitación de responsabilidad</h2>
            <p>En la máxima medida permitida por la ley, {LEGAL_BRAND_NAME} no será responsable por daños indirectos, incidentales o lucro cesante.</p>
            <p>Ningún contrato puede impedir completamente demandas ni eximir responsabilidad por dolo, culpa grave u obligaciones legales irrenunciables.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">22. Indemnidad</h2>
            <p>El usuario se obliga a mantener indemne a {LEGAL_BRAND_NAME} frente a reclamos derivados del uso indebido de la plataforma, carga de datos sin autorización, falta de revisión del contenido generado, o incumplimiento de estos términos.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">23. Normativa local e internacional</h2>
            <p>El usuario es responsable de verificar que su uso cumpla la legislación aplicable en su país, región y establecimiento.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">24. Cambios en los términos</h2>
            <p>{LEGAL_BRAND_NAME} podrá modificar estos términos. El uso continuado del servicio implica aceptación.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">25. Comunicaciones</h2>
            <p>{LEGAL_BRAND_NAME} podrá enviar comunicaciones operativas, legales o de soporte al correo registrado.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">26. Cesión</h2>
            <p>El usuario no podrá ceder su cuenta o derechos. {LEGAL_BRAND_NAME} podrá ceder sus derechos en caso de reorganización o venta.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">27. Legislación aplicable y resolución de conflictos</h2>
            <p>Estos términos se rigen por las leyes de Chile / jurisdicción aplicable, sin perjuicio de derechos irrenunciables de consumidores.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">28. Contacto</h2>
            <p>Para consultas, el usuario puede contactar a: desarrollo.profea@gmail.com.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">29. Aceptación expresa</h2>
            <p>Al marcar la casilla de aceptación, registrarse o utilizar {LEGAL_BRAND_NAME}, el usuario declara haber leído y comprendido estos Términos, entender que es una herramienta de apoyo y comprometerse a revisar todo contenido generado antes de usarlo.</p>
          </section>
        </div>

        <Link href="/signup" className="text-sm text-primary hover:underline block text-center">
          ← Volver al registro
        </Link>
      </div>
    </div>
  );
}
