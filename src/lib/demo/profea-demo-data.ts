export const demoCourse = {
  id: "demo-course-4b",
  name: "4° Básico B",
  subject: "Lenguaje y Comunicación",
  level: "Educación Básica",
  school: "Escuela Demo PROFEA",
  year: 2026,
  studentCount: 4,
};

export const demoStudents = [
  {
    id: "demo-student-1",
    displayName: "Martina R.",
    grade: 6.5,
    attendance: 92,
    status: "al día",
    notes: "Lectura fluida. Dificultades en comprensión inferencial.",
  },
  {
    id: "demo-student-2",
    displayName: "Diego F.",
    grade: 4.2,
    attendance: 78,
    status: "en riesgo",
    notes: "Ausencias frecuentes. Requiere seguimiento.",
  },
  {
    id: "demo-student-3",
    displayName: "Valentina M.",
    grade: 5.8,
    attendance: 97,
    status: "al día",
    notes: "Rendimiento consistente. Participación activa.",
  },
  {
    id: "demo-student-4",
    displayName: "Tomás A.",
    grade: 3.9,
    attendance: 85,
    status: "bajo rendimiento",
    notes: "Dificultades en escritura. Plan de reforzamiento activo.",
  },
];

export const demoEvaluation = {
  id: "demo-eval-1",
  title: "Prueba Unidad 2: Textos Narrativos",
  type: "Prueba escrita",
  date: "2026-05-02",
  maxScore: 7.0,
  avgScore: 5.1,
  passRate: 75,
  results: [
    { studentId: "demo-student-1", score: 6.5, submitted: true },
    { studentId: "demo-student-2", score: 4.2, submitted: true },
    { studentId: "demo-student-3", score: 5.8, submitted: true },
    { studentId: "demo-student-4", score: 3.9, submitted: true },
  ],
};

export const demoAlerts = [
  {
    id: "demo-alert-1",
    type: "bajo_rendimiento",
    severity: "medium",
    studentName: "Tomás A.",
    message: "Nota por debajo de 4.0 en prueba de Textos Narrativos.",
    suggestedAction: "Revisar comprensión lectora con actividad de cierre.",
    createdAt: "2026-05-03",
  },
  {
    id: "demo-alert-2",
    type: "ausencia_reiterada",
    severity: "high",
    studentName: "Diego F.",
    message: "4 ausencias en las últimas 3 semanas. Asistencia: 78%.",
    suggestedAction: "Contactar apoderado y coordinar plan de recuperación.",
    createdAt: "2026-05-04",
  },
];

export const demoPendingTasks = [
  {
    id: "demo-task-1",
    title: "Llamar apoderado de Diego F.",
    priority: "alta",
    relatedAlert: "demo-alert-2",
    dueDate: "2026-05-08",
    status: "pendiente",
  },
  {
    id: "demo-task-2",
    title: "Preparar actividad de reforzamiento para Tomás A.",
    priority: "media",
    relatedAlert: "demo-alert-1",
    dueDate: "2026-05-10",
    status: "pendiente",
  },
];

export const demoReport = {
  id: "demo-report-1",
  studentName: "Diego F.",
  courseName: "4° Básico B",
  subject: "Lenguaje y Comunicación",
  generatedAt: "2026-05-04",
  excerpt:
    "Diego presenta un patrón de ausencias que afecta su continuidad de aprendizaje. Su rendimiento en las evaluaciones realizadas muestra un promedio de 4.2, con mayor dificultad en comprensión de textos expositivos. Se recomienda un plan de acompañamiento con énfasis en asistencia y recuperación de contenidos clave de la Unidad 2.",
  sections: [
    { title: "Situación actual", content: "Asistencia 78%. Promedio 4.2." },
    { title: "Fortalezas", content: "Participación oral cuando asiste a clases." },
    {
      title: "Áreas de mejora",
      content: "Comprensión lectora inferencial. Producción escrita.",
    },
    { title: "Acción recomendada", content: "Contacto con apoderado + plan de recuperación." },
  ],
};

export const demoReinforcement = {
  id: "demo-reinforcement-1",
  studentName: "Tomás A.",
  topic: "Comprensión Lectora — Textos Narrativos",
  generatedAt: "2026-05-05",
  objectives: [
    "Identificar personajes principales y secundarios en un texto narrativo.",
    "Reconocer la secuencia de eventos (inicio, desarrollo, desenlace).",
    "Responder preguntas inferenciales simples.",
  ],
  activities: [
    "Lectura guiada de cuento corto con preguntas orientadoras.",
    "Mapa de personajes visual con tarjetas.",
    "Escritura de final alternativo de 3 oraciones.",
  ],
  resources: ["Cuento 'El León y el Ratón' (adaptación)", "Ficha de comprensión con 4 preguntas"],
  estimatedSessions: 3,
};

export const demoResource = {
  id: "demo-resource-1",
  title: "Ficha: Tipos de personajes en el cuento",
  type: "Ficha de trabajo",
  subject: "Lenguaje y Comunicación",
  level: "4° Básico",
  objective: "Diferenciar personaje principal, secundario y antagonista.",
  tags: ["cuento", "personajes", "comprensión lectora"],
  preview:
    "Esta ficha incluye un texto narrativo breve, una tabla de clasificación de personajes y 3 preguntas de comprensión lectora con distintos niveles cognitivos.",
};

export const demoQualityCheck = {
  id: "demo-quality-1",
  documentTitle: "Guía de aprendizaje N°3 — Textos Narrativos",
  checkedAt: "2026-05-05",
  overallScore: 78,
  riskLevel: "medio",
  findings: [
    { category: "Claridad instruccional", status: "ok", note: "Las instrucciones son claras y progresivas." },
    {
      category: "Nivel cognitivo",
      status: "warning",
      note: "Predominio de preguntas literales. Faltan preguntas inferenciales.",
    },
    { category: "Diversidad de formatos", status: "ok", note: "Incluye texto, imagen y actividad escrita." },
    {
      category: "Alineación curricular",
      status: "warning",
      note: "Objetivos de aprendizaje no están explícitamente mencionados.",
    },
  ],
  suggestions: [
    "Agregar al menos 2 preguntas de nivel inferencial.",
    "Incluir referencia explícita al OA correspondiente al inicio del documento.",
  ],
  improvedVersion:
    "Guía mejorada: se añaden preguntas inferenciales (¿Por qué crees que...? / ¿Qué habría pasado si...?) y se explicita el OA3 de 4° Básico al inicio.",
};

export const demoDocument = {
  id: "demo-document-1",
  title: "Informe de progreso semestral — 4° Básico B",
  type: "Informe de progreso",
  createdAt: "2026-05-05",
  status: "borrador",
  excerpt:
    "El curso 4° Básico B ha completado la Unidad 2 de Lenguaje y Comunicación con un promedio de 5.1 puntos. El 75% de los estudiantes aprobó la evaluación sumativa. Se identificaron 2 estudiantes que requieren apoyo adicional y se han activado planes de reforzamiento individuales. La asistencia promedio del curso es de 88%, con un caso de seguimiento prioritario.",
};

export const demoKPIs = {
  totalStudents: 4,
  activeAlerts: 2,
  pendingTasks: 2,
  avgGrade: 5.1,
  avgAttendance: 88,
  reportsGenerated: 1,
  reinforcementPlans: 1,
  documentsCreated: 1,
  passRate: 75,
};
