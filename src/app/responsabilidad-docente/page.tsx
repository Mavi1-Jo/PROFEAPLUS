import Link from "next/link";
import { LEGAL_TEACHER_RESPONSIBILITY_VERSION, LEGAL_BRAND_NAME } from "@/lib/legal/legal-versions";

export default function ResponsabilidadDocentePage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50 py-12 px-4">
      <div className="max-w-3xl mx-auto space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Declaración de Responsabilidad Docente y Uso de Datos de Estudiantes — {LEGAL_BRAND_NAME}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Última actualización: 16 de junio de 2026<br />
            Versión: {LEGAL_TEACHER_RESPONSIBILITY_VERSION}
          </p>
        </div>

        <div className="bg-white/80 backdrop-blur-sm rounded-xl p-6 shadow space-y-6 text-sm text-foreground leading-relaxed">
          
          <div className="bg-primary/5 border border-primary/20 rounded-lg p-4 font-medium text-primary">
            Declaro que soy responsable de los datos que ingreso a Profe A+; que cuento con autorización, base legal o mandato institucional suficiente para tratarlos; que evitaré ingresar datos sensibles o innecesarios; que revisaré todo contenido generado por IA antes de utilizarlo; y que entiendo que Profe A+ entrega borradores y sugerencias, no decisiones profesionales automáticas.
          </div>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">1. Objeto del anexo</h2>
            <p>El presente documento establece las condiciones, límites y responsabilidades exclusivas del usuario (docente o institución) al emplear {LEGAL_BRAND_NAME} para procesar datos de sus alumnos o generar contenido pedagógico, complementando nuestros Términos y Condiciones y Política de Privacidad.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">2. Naturaleza de {LEGAL_BRAND_NAME} como herramienta de apoyo</h2>
            <p>{LEGAL_BRAND_NAME} es un asistente tecnológico diseñado para apoyar y optimizar el flujo de trabajo del profesional de la educación. En ningún caso reemplaza el criterio pedagógico, psicológico ni la labor humana del docente.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">3. Responsabilidad del docente/institución</h2>
            <p>El docente y/o la institución que contrata o usa el servicio asume la total responsabilidad sobre el uso que haga de la plataforma, de los datos que ingrese a la misma y de los resultados o materiales generados por la Inteligencia Artificial.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">4. Autorización y base legal para ingresar datos</h2>
            <p>Para ingresar cualquier información de terceros, en especial datos de estudiantes, el usuario declara contar con la base legal pertinente, el consentimiento informado, o el mandato institucional requerido por la legislación de protección de datos aplicable en su jurisdicción.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">5. Datos de estudiantes</h2>
            <p>El usuario comprende que actúa como el Responsable del tratamiento de los datos de sus estudiantes, y que {LEGAL_BRAND_NAME} actúa estrictamente como Encargado o Procesador, procesando dichos datos únicamente bajo las instrucciones del usuario (prompts y configuraciones).</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">6. Datos de menores de edad</h2>
            <p>La carga de datos de personas menores de edad es un acto de exclusiva responsabilidad del educador o institución. El usuario debe asegurarse de cumplir con la normativa local sobre protección al menor al utilizar esta plataforma.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">7. Datos sensibles</h2>
            <p>El usuario se compromete a no ingresar datos calificados como sensibles (estado de salud físico o mental, filiación política, origen racial, entre otros) a menos que cuente con el consentimiento explícito y la autorización legal para hacerlo en un contexto estrictamente pedagógico.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">8. Obligación de minimización</h2>
            <p>El usuario se obliga a aplicar el principio de minimización de datos: debe ingresar a {LEGAL_BRAND_NAME} únicamente la cantidad de información estrictamente necesaria para generar el material requerido, absteniéndose de proporcionar historiales completos o datos superfluos.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">9. Uso de iniciales, códigos o seudónimos</h2>
            <p>Recomendamos enfáticamente que el usuario utilice iniciales, números de lista o seudónimos en lugar del nombre completo de los alumnos al interactuar con las herramientas de inteligencia artificial de la plataforma.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">10. Contenido generado por IA como borrador</h2>
            <p>El usuario entiende y acepta que todo material, evaluación, sugerencia o planificación generada por la plataforma constituye exclusivamente un &quot;borrador&quot; inicial sujeto a revisión.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">11. Obligación de revisión humana</h2>
            <p>Es obligación indelegable del profesional educativo revisar exhaustivamente, verificar, corregir y validar todo el contenido entregado por {LEGAL_BRAND_NAME} antes de aplicarlo en el aula, entregarlo a estudiantes o enviarlo a apoderados.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">12. Prohibición de decisiones automatizadas finales</h2>
            <p>El usuario tiene prohibido utilizar la plataforma para que esta tome decisiones definitivas que produzcan efectos jurídicos o impacten significativamente la trayectoria escolar del estudiante (ej. repitencia, expulsión, derivación clínica). La IA proporciona insumos; el docente toma las decisiones.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">13. Prohibición de diagnóstico clínico</h2>
            <p>{LEGAL_BRAND_NAME} no es una herramienta médica, psicológica, fonoaudiológica ni clínica de ningún tipo. Los reportes generados no constituyen un diagnóstico profesional. El usuario tiene prohibido usar la herramienta para emitir, simular o respaldar diagnósticos médicos.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">14. Responsabilidad por documentos cargados</h2>
            <p>El usuario es responsable de contar con los derechos de autor y propiedad intelectual pertinentes de los textos, bases curriculares o PDFs que cargue en la plataforma como insumo para la Inteligencia Artificial.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">15. Responsabilidad por instrucciones/prompts</h2>
            <p>El docente se hace responsable de las instrucciones o &quot;prompts&quot; enviados a la plataforma. Queda prohibido generar material discriminatorio, sesgado, inapropiado, ilegal o que vulnere la integridad de terceros.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">16. Responsabilidad por uso externo</h2>
            <p>Una vez que el usuario exporta (PDF, DOCX, copiar texto) el contenido generado por {LEGAL_BRAND_NAME}, el uso, distribución o modificación posterior de ese contenido es de su entera responsabilidad.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">17. Indemnidad en la máxima medida permitida por ley</h2>
            <p>En la máxima medida permitida por la ley aplicable, el usuario mantendrá indemne a [Razón social] y sus representantes por cualquier reclamo, demanda o sanción administrativa derivada del incumplimiento del usuario a la presente declaración o al mal manejo de los datos de sus estudiantes.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">18. Casos en que {LEGAL_BRAND_NAME} no será responsable por uso indebido del usuario</h2>
            <p>Nos eximimos de toda responsabilidad si el usuario ignora la obligación de revisar el contenido, si la plataforma comete una &quot;alucinación&quot; (error de IA) y el docente no la corrige, o si el usuario ingresa datos sensibles sin autorización legal y se produce un perjuicio derivado exclusivamente de su accionar negligente.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">19. Casos en que {LEGAL_BRAND_NAME} no puede excluir responsabilidad propia irrenunciable</h2>
            <p>La presente declaración no excluye ni limita la responsabilidad de [Razón social] por actos de dolo, culpa grave, o por aquellas obligaciones legales irrenunciables fijadas por la normativa de protección de datos en lo que respecta a nuestro rol como encargado de tratamiento y de la seguridad de la infraestructura SaaS.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">20. Checklist obligatorio antes de usar IA</h2>
            <p>Al utilizar nuestra plataforma, usted confirma mental y jurídicamente que: a) No ingresará datos clínicos que no debe, b) Ha seudonimizado cuando sea posible, c) Leerá el borrador generado antes de imprimirlo, enviarlo o presentarlo.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">21. Registro de aceptación</h2>
            <p>El sistema de {LEGAL_BRAND_NAME} registrará la fecha y la versión de este documento al momento en que usted haga clic en el botón de aceptación durante su registro o acceso.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">22. Reaceptación por cambios</h2>
            <p>Si modificamos sustancialmente esta Declaración para adaptarla a nuevas tecnologías o normativas educativas, se le solicitará que la lea y la vuelva a aceptar obligatoriamente para continuar usando el servicio.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">23. Vigencia</h2>
            <p>Esta declaración se mantiene vigente durante toda la vida de la cuenta del usuario y sus efectos sobre la indemnidad y responsabilidad sobrevivirán a la cancelación de la misma.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">24. Aceptación electrónica</h2>
            <p>Marcar la casilla correspondiente en la interfaz web de {LEGAL_BRAND_NAME} tiene la misma validez legal que una firma expresa respecto a las condiciones aquí planteadas.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">25. Contacto legal</h2>
            <p>Cualquier consulta sobre esta declaración o sobre el tratamiento de datos de estudiantes puede ser dirigida al [Correo legal] o al [Correo de privacidad] correspondientes.</p>
          </section>

        </div>

        <Link href="/signup" className="text-sm text-primary hover:underline block text-center">
          ← Volver al registro
        </Link>
      </div>
    </div>
  );
}
