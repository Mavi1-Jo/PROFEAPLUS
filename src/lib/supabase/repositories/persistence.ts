import type { SupabaseClient } from "@supabase/supabase-js";
import type { TeacherRubric, PedagogicalReport, GradingRecord, StudentMemory, StudentMemoryInsert } from "./persistence-types";

export function createPersistenceRepository(supabase: SupabaseClient) {
  return {
    rubrics: {
      create: async (data: Partial<TeacherRubric>) => {
        const { data: result, error } = await supabase
          .from("teacher_rubrics")
          .insert(data)
          .select()
          .single();
        if (error) throw error;
        return result as TeacherRubric;
      },
      update: async (id: string, data: Partial<TeacherRubric>) => {
        const { data: result, error } = await supabase
          .from("teacher_rubrics")
          .update({ ...data, updated_at: new Date().toISOString() })
          .eq("id", id)
          .select()
          .single();
        if (error) throw error;
        return result as TeacherRubric;
      },
      get: async (id: string) => {
        const { data: result, error } = await supabase
          .from("teacher_rubrics")
          .select()
          .eq("id", id)
          .single();
        if (error) throw error;
        return result as TeacherRubric;
      },
      list: async (filters: { courseId?: string; status?: string }) => {
        let query = supabase.from("teacher_rubrics").select();
        if (filters.courseId) query = query.eq("course_id", filters.courseId);
        if (filters.status) query = query.eq("status", filters.status);
        const { data: result, error } = await query;
        if (error) throw error;
        return result as TeacherRubric[];
      },
      delete: async (id: string) => {
        const { error } = await supabase.from("teacher_rubrics").delete().eq("id", id);
        if (error) throw error;
      },
    },
    reports: {
      create: async (data: Partial<PedagogicalReport>) => {
        const { data: result, error } = await supabase
          .from("pedagogical_reports")
          .insert(data)
          .select()
          .single();
        if (error) throw error;
        return result as PedagogicalReport;
      },
      update: async (id: string, data: Partial<PedagogicalReport>) => {
        const { data: result, error } = await supabase
          .from("pedagogical_reports")
          .update({ ...data, updated_at: new Date().toISOString() })
          .eq("id", id)
          .select()
          .single();
        if (error) throw error;
        return result as PedagogicalReport;
      },
      get: async (id: string) => {
        const { data: result, error } = await supabase
          .from("pedagogical_reports")
          .select()
          .eq("id", id)
          .single();
        if (error) throw error;
        return result as PedagogicalReport;
      },
      list: async (filters: { courseId?: string; studentId?: string; status?: string }) => {
        let query = supabase.from("pedagogical_reports").select();
        if (filters.courseId) query = query.eq("course_id", filters.courseId);
        if (filters.studentId) query = query.eq("student_id", filters.studentId);
        if (filters.status) query = query.eq("status", filters.status);
        const { data: result, error } = await query;
        if (error) throw error;
        return result as PedagogicalReport[];
      },
      delete: async (id: string) => {
        const { error } = await supabase.from("pedagogical_reports").delete().eq("id", id);
        if (error) throw error;
      },
    },
    grading: {
      create: async (data: Partial<GradingRecord>) => {
        const { data: result, error } = await supabase
          .from("grading_records")
          .insert(data)
          .select()
          .single();
        if (error) throw error;
        return result as GradingRecord;
      },
      update: async (id: string, data: Partial<GradingRecord>) => {
        const { data: result, error } = await supabase
          .from("grading_records")
          .update({ ...data, updated_at: new Date().toISOString() })
          .eq("id", id)
          .select()
          .single();
        if (error) throw error;
        return result as GradingRecord;
      },
      get: async (id: string) => {
        const { data: result, error } = await supabase
          .from("grading_records")
          .select()
          .eq("id", id)
          .single();
        if (error) throw error;
        return result as GradingRecord;
      },
      list: async (filters: { courseId?: string; studentId?: string; evaluationId?: string; status?: string }) => {
        let query = supabase.from("grading_records").select();
        if (filters.courseId) query = query.eq("course_id", filters.courseId);
        if (filters.studentId) query = query.eq("student_id", filters.studentId);
        if (filters.evaluationId) query = query.eq("evaluation_id", filters.evaluationId);
        if (filters.status) query = query.eq("status", filters.status);
        const { data: result, error } = await query;
        if (error) throw error;
        return result as GradingRecord[];
      },
      delete: async (id: string) => {
        const { error } = await supabase.from("grading_records").delete().eq("id", id);
        if (error) throw error;
      },
      approve: async (id: string, score: number) => {
        const { error } = await supabase.rpc("approve_grading_record", {
          p_record_id: id,
          p_approved_score: score,
        });
        if (error) throw error;
      }
    },
    memories: {
      create: async (input: StudentMemoryInsert) => {
        const payload = {
          user_id: input.user_id,
          student_id: input.student_id,
          source_window_start: input.source_window_start ?? null,
          source_window_end: input.source_window_end ?? null,
          safe_source_references: input.safe_source_references ?? null,
          content_json: input.content_json,
          teacher_edited_content: input.teacher_edited_content ?? null,
          status: "draft",
        };
        const { data: result, error } = await supabase
          .from("student_memories")
          .insert(payload)
          .select()
          .single();
        if (error) throw error;
        return result as StudentMemory;
      },
      update: async (id: string, data: Partial<StudentMemory>) => {
        const { data: result, error } = await supabase
          .from("student_memories")
          .update({ ...data, updated_at: new Date().toISOString() })
          .eq("id", id)
          .select()
          .single();
        if (error) throw error;
        return result as StudentMemory;
      },
      get: async (id: string) => {
        const { data: result, error } = await supabase
          .from("student_memories")
          .select()
          .eq("id", id)
          .single();
        if (error) throw error;
        return result as StudentMemory;
      },
      list: async (filters: { studentId?: string; status?: string }) => {
        let query = supabase.from("student_memories").select().order("status", { ascending: true }).order("created_at", { ascending: false });
        if (filters.studentId) query = query.eq("student_id", filters.studentId);
        if (filters.status) query = query.eq("status", filters.status);
        const { data: result, error } = await query;
        if (error) throw error;
        return result as StudentMemory[];
      },
      delete: async (id: string) => {
        const { error } = await supabase.from("student_memories").delete().eq("id", id);
        if (error) throw error;
      },
      approve: async (id: string) => {
        const { error } = await supabase.rpc("approve_student_memory", {
          p_memory_id: id,
        });
        if (error) throw error;
      }
    }
  };
}
