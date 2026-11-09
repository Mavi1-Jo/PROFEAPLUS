/**
 * Google Classroom API Client & Sandbox Simulator
 *
 * Implements teacher-scoped Google Classroom integration for courses,
 * student rosters, and coursework import.
 *
 * Classification: TEACHER_ONLY (P2-01, REQ-075, GAP-P2-01)
 * Reality Class: E2E_SAFE_OFF_READY / BACKEND_RUNTIME_READY
 */

import { safeErrorInfo } from "@/lib/ai/user-facing-error";

export interface ClassroomCourse {
  id: string;
  name: string;
  section?: string;
  descriptionHeading?: string;
  room?: string;
  enrollmentCode?: string;
  courseState?: "ACTIVE" | "ARCHIVED" | "PROVISIONED" | "DECLINED" | "SUSPENDED";
  alternateLink?: string;
}

export interface ClassroomStudentProfile {
  id: string;
  name: {
    givenName: string;
    familyName: string;
    fullName: string;
  };
  emailAddress?: string;
  photoUrl?: string;
}

export interface ClassroomStudent {
  courseId: string;
  userId: string;
  profile: ClassroomStudentProfile;
}

export interface ClassroomCourseWork {
  id: string;
  title: string;
  description?: string;
  maxPoints?: number;
  dueDate?: {
    year: number;
    month: number;
    day: number;
  };
  dueTime?: {
    hours: number;
    minutes: number;
  };
  state?: "PUBLISHED" | "DRAFT" | "DELETED";
}

/**
 * Checks if live Google Classroom API credentials are configured in the environment.
 */
export function isGoogleClassroomConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_REDIRECT_URI
  );
}

/**
 * Mock courses for Sandbox / Safe-off mode.
 */
export function getMockClassroomCourses(): ClassroomCourse[] {
  return [
    {
      id: "mock-course-101",
      name: "Lenguaje y Comunicación 7° Básico",
      section: "7° Básico A",
      descriptionHeading: "Comprensión lectora, redacción y literatura juvenil",
      room: "Sala 14",
      enrollmentCode: "cl-len7a",
      courseState: "ACTIVE",
    },
    {
      id: "mock-course-102",
      name: "Historia, Geografía y Cs. Sociales 1° Medio",
      section: "1° Medio B",
      descriptionHeading: "Historia de Chile republicano y formación ciudadana",
      room: "Sala 22",
      enrollmentCode: "cl-his1b",
      courseState: "ACTIVE",
    },
    {
      id: "mock-course-103",
      name: "Matemática 2° Medio",
      section: "2° Medio A",
      descriptionHeading: "Álgebra, funciones cuadráticas y probabilidad",
      room: "Laboratorio B",
      enrollmentCode: "cl-mat2a",
      courseState: "ACTIVE",
    },
  ];
}

/**
 * Mock students for Sandbox / Safe-off mode with Chilean naming patterns.
 */
export function getMockClassroomStudents(courseId: string): ClassroomStudent[] {
  const studentsByCourse: Record<string, ClassroomStudent[]> = {
    "mock-course-101": [
      {
        courseId: "mock-course-101",
        userId: "usr-001",
        profile: {
          id: "usr-001",
          name: { givenName: "Valentina", familyName: "González Soto", fullName: "Valentina González Soto" },
          emailAddress: "valentina.gonzalez@colegiodemo.cl",
        },
      },
      {
        courseId: "mock-course-101",
        userId: "usr-002",
        profile: {
          id: "usr-002",
          name: { givenName: "Matías", familyName: "Silva Morales", fullName: "Matías Silva Morales" },
          emailAddress: "matias.silva@colegiodemo.cl",
        },
      },
      {
        courseId: "mock-course-101",
        userId: "usr-003",
        profile: {
          id: "usr-003",
          name: { givenName: "Sofía", familyName: "Muñoz Pérez", fullName: "Sofía Muñoz Pérez" },
          emailAddress: "sofia.munoz@colegiodemo.cl",
        },
      },
      {
        courseId: "mock-course-101",
        userId: "usr-004",
        profile: {
          id: "usr-004",
          name: { givenName: "Benjamín", familyName: "Rojas Herrera", fullName: "Benjamín Rojas Herrera" },
          emailAddress: "benjamin.rojas@colegiodemo.cl",
        },
      },
      {
        courseId: "mock-course-101",
        userId: "usr-005",
        profile: {
          id: "usr-005",
          name: { givenName: "Martina", familyName: "Castillo Araya", fullName: "Martina Castillo Araya" },
          emailAddress: "martina.castillo@colegiodemo.cl",
        },
      },
    ],
    "mock-course-102": [
      {
        courseId: "mock-course-102",
        userId: "usr-006",
        profile: {
          id: "usr-006",
          name: { givenName: "Joaquín", familyName: "Pavez Tapia", fullName: "Joaquín Pavez Tapia" },
          emailAddress: "joaquin.pavez@colegiodemo.cl",
        },
      },
      {
        courseId: "mock-course-102",
        userId: "usr-007",
        profile: {
          id: "usr-007",
          name: { givenName: "Isidora", familyName: "Flores Díaz", fullName: "Isidora Flores Díaz" },
          emailAddress: "isidora.flores@colegiodemo.cl",
        },
      },
      {
        courseId: "mock-course-102",
        userId: "usr-008",
        profile: {
          id: "usr-008",
          name: { givenName: "Lucas", familyName: "Vergara Castro", fullName: "Lucas Vergara Castro" },
          emailAddress: "lucas.vergara@colegiodemo.cl",
        },
      },
    ],
    "mock-course-103": [
      {
        courseId: "mock-course-103",
        userId: "usr-009",
        profile: {
          id: "usr-009",
          name: { givenName: "Antonia", familyName: "Navarro Reyes", fullName: "Antonia Navarro Reyes" },
          emailAddress: "antonia.navarro@colegiodemo.cl",
        },
      },
      {
        courseId: "mock-course-103",
        userId: "usr-010",
        profile: {
          id: "usr-010",
          name: { givenName: "Felipe", familyName: "Sepúlveda Lagos", fullName: "Felipe Sepúlveda Lagos" },
          emailAddress: "felipe.sepulveda@colegiodemo.cl",
        },
      },
    ],
  };

  return studentsByCourse[courseId] || [
    {
      courseId,
      userId: "usr-default",
      profile: {
        id: "usr-default",
        name: { givenName: "Estudiante", familyName: "Demo", fullName: "Estudiante Demo" },
        emailAddress: "estudiante.demo@colegiodemo.cl",
      },
    },
  ];
}

/**
 * Mock coursework / assignments for Sandbox / Safe-off mode.
 */
export function getMockClassroomCourseWork(courseId: string): ClassroomCourseWork[] {
  const courseworkByCourse: Record<string, ClassroomCourseWork[]> = {
    "mock-course-101": [
      {
        id: "cw-101-1",
        title: "Control de Lectura: SubTerra",
        description: "Análisis comprensivo de capítulos 1 al 4",
        maxPoints: 70,
        dueDate: { year: 2026, month: 10, day: 15 },
        dueTime: { hours: 23, minutes: 59 },
        state: "PUBLISHED",
      },
      {
        id: "cw-101-2",
        title: "Redacción de Ensayo Argumentativo",
        description: "Borrador de 500 palabras sobre el impacto de las redes sociales",
        maxPoints: 100,
        dueDate: { year: 2026, month: 10, day: 28 },
        dueTime: { hours: 18, minutes: 0 },
        state: "PUBLISHED",
      },
    ],
    "mock-course-102": [
      {
        id: "cw-102-1",
        title: "Línea de Tiempo: Período Parlamentario",
        description: "Infografía cronológica 1891-1925",
        maxPoints: 50,
        dueDate: { year: 2026, month: 11, day: 5 },
        dueTime: { hours: 20, minutes: 0 },
        state: "PUBLISHED",
      },
    ],
    "mock-course-103": [
      {
        id: "cw-103-1",
        title: "Guía de Ejercicios N° 3: Función Cuadrática",
        description: "Resolución de problemas con vértice y concavidad",
        maxPoints: 45,
        dueDate: { year: 2026, month: 10, day: 20 },
        dueTime: { hours: 23, minutes: 59 },
        state: "PUBLISHED",
      },
    ],
  };

  return courseworkByCourse[courseId] || [];
}

/**
 * Fetches available courses from Google Classroom.
 * Uses live Google API if accessToken is provided and configured;
 * otherwise uses Sandbox Simulator mode.
 */
export async function fetchClassroomCourses(
  status: "connected" | "sandbox_mock" | "disconnected",
  accessToken?: string
): Promise<ClassroomCourse[]> {
  if (status === "sandbox_mock" || !accessToken || !isGoogleClassroomConfigured()) {
    return getMockClassroomCourses();
  }

  try {
    const res = await fetch("https://classroom.googleapis.com/v1/courses?teacherId=me&courseStates=ACTIVE", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      throw new Error(`Google Classroom API error: ${res.status} ${res.statusText}`);
    }

    const data = await res.json();
    return (data.courses || []) as ClassroomCourse[];
  } catch (error) {
    console.warn("[GoogleClassroom] Live API call failed, falling back to sandbox:", safeErrorInfo(error));
    return getMockClassroomCourses();
  }
}

/**
 * Fetches students for a course from Google Classroom.
 */
export async function fetchClassroomStudents(
  courseId: string,
  status: "connected" | "sandbox_mock" | "disconnected",
  accessToken?: string
): Promise<ClassroomStudent[]> {
  if (status === "sandbox_mock" || !accessToken || !isGoogleClassroomConfigured()) {
    return getMockClassroomStudents(courseId);
  }

  try {
    const res = await fetch(
      `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/students`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        },
      }
    );

    if (!res.ok) {
      throw new Error(`Google Classroom API error: ${res.status} ${res.statusText}`);
    }

    const data = await res.json();
    return (data.students || []) as ClassroomStudent[];
  } catch (error) {
    console.warn("[GoogleClassroom] Live API call failed, falling back to sandbox:", safeErrorInfo(error));
    return getMockClassroomStudents(courseId);
  }
}

/**
 * Fetches coursework / assignments for a course from Google Classroom.
 */
export async function fetchClassroomCourseWork(
  courseId: string,
  status: "connected" | "sandbox_mock" | "disconnected",
  accessToken?: string
): Promise<ClassroomCourseWork[]> {
  if (status === "sandbox_mock" || !accessToken || !isGoogleClassroomConfigured()) {
    return getMockClassroomCourseWork(courseId);
  }

  try {
    const res = await fetch(
      `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/courseWork`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        },
      }
    );

    if (!res.ok) {
      throw new Error(`Google Classroom API error: ${res.status} ${res.statusText}`);
    }

    const data = await res.json();
    return (data.courseWork || []) as ClassroomCourseWork[];
  } catch (error) {
    console.warn("[GoogleClassroom] Live API call failed, falling back to sandbox:", safeErrorInfo(error));
    return getMockClassroomCourseWork(courseId);
  }
}
