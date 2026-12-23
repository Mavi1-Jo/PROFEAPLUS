import Link from "next/link";
import { LEGAL_TEACHER_RESPONSIBILITY_VERSION, LEGAL_BRAND_NAME } from "@/lib/legal/legal-versions";

export default function ResponsabilidadDocentePage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50 dark:from-slate-950 dark:via-indigo-950/20 dark:to-slate-900 py-12 px-4">
      <div className="max-w-3xl mx-auto space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Declaración de Responsabilidad Docente y Uso de Datos de Estudiantes — {LEGAL_BRAND_NAME}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Última actualización: 16 de junio de 2026<br />
            Versión: {LEGAL_TEACHER_RESPONSIBILITY_VERSION}
          </p>
        </div>

        <div className="bg-white/80 dark:bg-card/80 backdrop-blur-sm rounded-xl p-6 shadow space-y-6 text-sm text-foreground leading-relaxed">
          
          <div className="bg-primary/5 border border-primary/20 rounded-lg p-4 font-medium text-primary">
            Declaro que soy responsable de los datos que ingreso a {LEGAL_BRAND_NAME}; que cuento con autorización, base legal o mandato institucional suficiente para tratarlos; que evitaré ingresar datos sensibles o innecesarios; que revisaré todo contenido generado por IA antes de utilizarlo; y que entiendo que {LEGAL_BRAND_NAME} entrega borradores y sugerencias, no decisiones profesionales automáticas.
          </div>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">1. Objeto del anexo</h2>
            <p>Este anexo establece obligaciones específicas del docente, institución o usuario que utiliza {LEGAL_BRAND_NAME} para cargar información, generar materiales, tratar datos de estudiantes o utilizar contenidos producidos por inteligencia artificial. Este anexo debe aceptarse expresamente al crear cuenta, contratar, activar módulos de IA, cargar documentos, subir datos de estudiantes o utilizar funcionalidades pedagógicas avanzadas.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">2. Declaración de responsabilidad del usuario</h2>
            <p>El usuario declara que entiende y acepta que {LEGAL_BRAND_NAME} es una herramienta tecnológica de apoyo docente y no reemplaza su criterio profesional, la revisión humana, la normativa del establecimiento, la legislación educacional aplicable, el consentimiento o autorización de estudiantes y apoderados, la revisión de directivos, o el trabajo de especialistas cuando corresponda.</p>
            <p>El usuario acepta que cualquier contenido generado por {LEGAL_BRAND_NAME} debe ser revisado, corregido y aprobado por él antes de ser utilizado.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">3. Autorización y base legal</h2>
            <p>El usuario declara y garantiza que cuenta con autorización suficiente para ingresar, cargar, procesar o utilizar datos en {LEGAL_BRAND_NAME}. En particular, declara que tiene autorización institucional, tiene base legal para tratar datos de estudiantes, ha cumplido con los deberes de información y no cargará documentos o información ilícita o no autorizada.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">4. Datos de estudiantes</h2>
            <p>El usuario reconoce que los datos de estudiantes, especialmente menores de edad, requieren resguardo reforzado. El usuario se compromete a ingresar solo los datos mínimos necesarios, usar iniciales o códigos cuando sea posible, evitar datos sensibles o disciplinarios delicados, no usar la plataforma para etiquetar o perfilar dañinamente a estudiantes, no publicar resultados sin revisión y eliminar datos cuando dejen de ser necesarios.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">5. Contenido generado por IA</h2>
            <p>El usuario entiende que la IA puede cometer errores. Por tanto, se obliga a revisar exactitud, adecuación curricular, pertinencia pedagógica, lenguaje, legalidad, protección de datos y adecuación al contexto escolar. El usuario no podrá atribuir a {LEGAL_BRAND_NAME} responsabilidad por el uso de contenidos no revisados suficientemente.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">6. Prohibición de decisiones automatizadas finales</h2>
            <p>El usuario no podrá utilizar {LEGAL_BRAND_NAME} como única base para calificar definitivamente, sancionar, definir repitencia, diagnosticar condiciones, determinar necesidades clínicas o adoptar decisiones que afecten derechos relevantes de estudiantes. Toda decisión relevante debe ser tomada por una persona competente.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">7. Ausencia de diagnóstico clínico</h2>
            <p>El usuario acepta que {LEGAL_BRAND_NAME} no realiza diagnósticos médicos, psicológicos, neurológicos, psiquiátricos ni psicopedagógicos clínicos. El usuario será responsable si utiliza la plataforma para fines clínicos o de emergencia.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">8. Responsabilidad por documentos cargados</h2>
            <p>El usuario declara que tiene derecho a cargar los documentos que sube (programas, evaluaciones, rúbricas, textos, etc.) y responderá por infracciones de derechos de autor, confidencialidad o uso no autorizado.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">9. Responsabilidad por instrucciones y prompts</h2>
            <p>El usuario es responsable por las instrucciones o &quot;prompts&quot; que entrega a {LEGAL_BRAND_NAME}. Si entrega información incompleta, sensible o no autorizada, los resultados pueden verse afectados. {LEGAL_BRAND_NAME} no será responsable por errores derivados de instrucciones deficientes.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">10. Responsabilidad por uso externo</h2>
            <p>Una vez que el usuario descarga, copia, imprime, comparte o utiliza contenido generado fuera de la plataforma (envío a estudiantes, presentación a directivos, etc.), será responsable por dicho uso.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">11. Indemnidad específica</h2>
            <p>El usuario se obliga a mantener indemne a {LEGAL_BRAND_NAME} frente a cualquier reclamo, sanción o daño derivado de carga de datos sin autorización, uso indebido de datos, ingreso de datos sensibles, uso de contenido sin revisión, infracción de derechos de autor o incumplimiento normativo.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">12. Casos en que {LEGAL_BRAND_NAME} no será responsable</h2>
            <p>En la máxima medida permitida por la ley, {LEGAL_BRAND_NAME} no será responsable por datos ingresados sin autorización, falta de consentimiento, decisiones tomadas por el docente, contenido utilizado sin revisión o infracciones del usuario. Nada de lo anterior limita responsabilidades legales propias de {LEGAL_BRAND_NAME} que no puedan excluirse por ley.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">13. Obligación de revisar antes de usar</h2>
            <p>Antes de aplicar cualquier contenido generado, el usuario debe confirmar que es correcto, adecuado, no vulnera derechos ni políticas, y puede ser usado legalmente.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">14. Checklist obligatorio y registro de aceptación</h2>
            <p>Al aceptar los términos, el usuario aprueba esta declaración. {LEGAL_BRAND_NAME} registrará la fecha y versión de aceptación para fines de cumplimiento, auditoría y seguridad.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">15. Reaceptación y vigencia</h2>
            <p>{LEGAL_BRAND_NAME} podrá exigir nueva aceptación cuando cambien los términos, políticas o funcionalidades. Este anexo rige mientras el usuario utilice la plataforma y continuará aplicándose respecto de responsabilidades derivadas de datos tratados durante el período de uso.</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold text-base">16. Aceptación electrónica</h2>
            <p>Al aceptar este anexo mediante casilla electrónica u otro medio, el usuario declara haberlo leído, entendido y aceptado libremente, con la misma validez que una firma expresa.</p>
          </section>
        </div>

        <Link href="/signup" className="text-sm text-primary hover:underline block text-center">
          ← Volver al registro
        </Link>
      </div>
    </div>
  );
}
