import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  isGoogleClassroomConfigured,
  getMockClassroomCourses,
  getMockClassroomStudents,
  getMockClassroomCourseWork,
  fetchClassroomCourses,
  fetchClassroomStudents,
  fetchClassroomCourseWork,
} from "@/lib/integrations/google-classroom/client";

describe("P2-01 Google Classroom Unit Tests", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("Environment Configuration Check", () => {
    it("returns false when env variables are not defined", () => {
      const originalId = process.env.GOOGLE_CLIENT_ID;
      delete process.env.GOOGLE_CLIENT_ID;
      expect(isGoogleClassroomConfigured()).toBe(false);
      process.env.GOOGLE_CLIENT_ID = originalId;
    });

    it("returns true when all required OAuth credentials are set", () => {
      const prevId = process.env.GOOGLE_CLIENT_ID;
      const prevSecret = process.env.GOOGLE_CLIENT_SECRET;
      const prevUri = process.env.GOOGLE_REDIRECT_URI;

      process.env.GOOGLE_CLIENT_ID = "mock-client-id";
      process.env.GOOGLE_CLIENT_SECRET = "mock-secret";
      process.env.GOOGLE_REDIRECT_URI = "http://localhost:3000/api/auth/callback/google";

      expect(isGoogleClassroomConfigured()).toBe(true);

      process.env.GOOGLE_CLIENT_ID = prevId;
      process.env.GOOGLE_CLIENT_SECRET = prevSecret;
      process.env.GOOGLE_REDIRECT_URI = prevUri;
    });
  });

  describe("Mock Courses Generator", () => {
    it("generates realistic Chilean educational courses", () => {
      const courses = getMockClassroomCourses();
      expect(courses.length).toBeGreaterThanOrEqual(3);
      expect(courses[0]).toMatchObject({
        id: "mock-course-101",
        name: expect.stringContaining("Lenguaje"),
        courseState: "ACTIVE",
      });
      expect(courses.every((c) => Boolean(c.id && c.name))).toBe(true);
    });
  });

  describe("Mock Students Roster Generator", () => {
    it("returns students with Chilean names and valid profile structures", () => {
      const students = getMockClassroomStudents("mock-course-101");
      expect(students.length).toBeGreaterThanOrEqual(5);

      const first = students[0];
      expect(first.courseId).toBe("mock-course-101");
      expect(first.profile.name.fullName).toBe("Valentina González Soto");
      expect(first.profile.emailAddress).toMatch(/@colegiodemo\.cl$/);
    });

    it("returns a fallback default student for unknown course IDs", () => {
      const students = getMockClassroomStudents("unknown-id-xyz");
      expect(students.length).toBe(1);
      expect(students[0].courseId).toBe("unknown-id-xyz");
      expect(students[0].profile.name.fullName).toBe("Estudiante Demo");
    });
  });

  describe("Mock CourseWork Generator", () => {
    it("returns assignments for known mock courses", () => {
      const cw = getMockClassroomCourseWork("mock-course-101");
      expect(cw.length).toBe(2);
      expect(cw[0].title).toContain("Control de Lectura");
      expect(cw[0].maxPoints).toBe(70);
      expect(cw[0].state).toBe("PUBLISHED");
    });

    it("returns empty array for courses without assignments", () => {
      const cw = getMockClassroomCourseWork("course-with-no-cw");
      expect(cw).toEqual([]);
    });
  });

  describe("fetchClassroomCourses Fallback & Safe-off Handling", () => {
    it("gracefully falls back to sandbox mock when status is sandbox_mock", async () => {
      const courses = await fetchClassroomCourses("sandbox_mock");
      expect(courses.length).toBeGreaterThanOrEqual(3);
      expect(courses[0].id).toBe("mock-course-101");
    });

    it("falls back to sandbox mock when disconnected or without token", async () => {
      const courses = await fetchClassroomCourses("disconnected");
      expect(courses.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe("fetchClassroomStudents & fetchClassroomCourseWork in Sandbox Mode", () => {
    it("fetches students safely without requiring external API", async () => {
      const students = await fetchClassroomStudents("mock-course-102", "sandbox_mock");
      expect(students.length).toBe(3);
      expect(students.map((s) => s.profile.name.givenName)).toContain("Joaquín");
    });

    it("fetches coursework safely in sandbox mode", async () => {
      const cw = await fetchClassroomCourseWork("mock-course-103", "sandbox_mock");
      expect(cw.length).toBe(1);
      expect(cw[0].title).toContain("Función Cuadrática");
    });
  });
});
