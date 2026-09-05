/**
 * PROFE A+ — Teacher Context Resolver
 * Implements Context Provider for `teacher_context`.
 */

import { SupabaseClient } from '@supabase/supabase-js';
import { AutomationExecutionPrincipal } from '../types';

export interface TeacherContextData {
  'teacher.id': string;
  'teacher.display_name': string;
  'teacher.auto_draft_opt_in': boolean;
  'teacher.notification_preferences': Record<string, unknown>;
}

export async function resolveTeacherContext(
  supabase: SupabaseClient,
  principal: AutomationExecutionPrincipal
): Promise<{ ok: true; data: TeacherContextData } | { ok: false; error: string }> {
  try {
    const { data: teacher, error } = await supabase
      .from('profiles')
      .select('id, full_name, email')
      .eq('id', principal.teacher_id)
      .single();

    if (error || !teacher) {
      // Return default context for active user
      return {
        ok: true,
        data: {
          'teacher.id': principal.teacher_id,
          'teacher.display_name': 'Docente',
          'teacher.auto_draft_opt_in': false,
          'teacher.notification_preferences': { in_app: true },
        },
      };
    }

    return {
      ok: true,
      data: {
        'teacher.id': teacher.id,
        'teacher.display_name': teacher.full_name || 'Docente',
        'teacher.auto_draft_opt_in': false,
        'teacher.notification_preferences': { in_app: true },
      },
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error resolving teacher context';
    return { ok: false, error: msg };
  }
}
