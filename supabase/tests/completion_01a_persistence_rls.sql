BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(193);

-- 4. Fixtures SQL
DO $$
DECLARE
    v_userA uuid := '11111111-1111-1111-1111-111111111111';
    v_userB uuid := '22222222-2222-2222-2222-222222222222';
    v_courseA uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    v_courseB uuid := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    v_studentA uuid := 'aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa';
    v_studentB uuid := 'bbbbbbbb-2222-bbbb-bbbb-bbbbbbbbbbbb';
    v_evalA1 uuid := 'eaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa';
    v_evalA2 uuid := 'eaaaaaaa-2222-aaaa-aaaa-aaaaaaaaaaaa';
    v_evalA3 uuid := 'eaaaaaaa-3333-aaaa-aaaa-aaaaaaaaaaaa';
    v_evalA4 uuid := 'eaaaaaaa-4444-aaaa-aaaa-aaaaaaaaaaaa';
    v_evalB uuid := 'ebbbbbbb-1111-bbbb-bbbb-bbbbbbbbbbbb';
    v_subA1 uuid := 'caaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa';
    v_subA2 uuid := 'caaaaaaa-2222-aaaa-aaaa-aaaaaaaaaaaa';
    v_subB1 uuid := 'cbbbbbbb-1111-bbbb-bbbb-bbbbbbbbbbbb';
    v_rubricA uuid := 'daaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa';
    v_rubricB uuid := 'dbbbbbbb-1111-bbbb-bbbb-bbbbbbbbbbbb';
    v_eval_student_A1 uuid;
    v_eval_student_A2 uuid;
    v_eval_student_A3 uuid;
    v_eval_student_B uuid;
BEGIN
    INSERT INTO auth.users (id) VALUES (v_userA), (v_userB);
    
    INSERT INTO public.courses (id, user_id, name) VALUES (v_courseA, v_userA, 'Curso A'), (v_courseB, v_userB, 'Curso B');
    
    INSERT INTO public.students (id, user_id, course_id, first_name, last_name) VALUES (v_studentA, v_userA, v_courseA, 'A', 'A'), (v_studentB, v_userB, v_courseB, 'B', 'B');
    
    INSERT INTO public.evaluations (id, user_id, course_id, title, max_score) VALUES 
        (v_evalA1, v_userA, v_courseA, 'A1', 100),
        (v_evalA2, v_userA, v_courseA, 'A2', 100),
        (v_evalA3, v_userA, v_courseA, 'A3', 100),
        (v_evalA4, v_userA, v_courseA, 'A4', 100),
        (v_evalB, v_userB, v_courseB, 'B', 100);
        
    INSERT INTO public.evaluation_students (user_id, course_id, evaluation_id, student_id) VALUES 
        (v_userA, v_courseA, v_evalA1, v_studentA) RETURNING id INTO v_eval_student_A1;
    INSERT INTO public.evaluation_students (user_id, course_id, evaluation_id, student_id) VALUES 
        (v_userA, v_courseA, v_evalA2, v_studentA) RETURNING id INTO v_eval_student_A2;
    INSERT INTO public.evaluation_students (user_id, course_id, evaluation_id, student_id) VALUES 
        (v_userA, v_courseA, v_evalA3, v_studentA) RETURNING id INTO v_eval_student_A3;
    INSERT INTO public.evaluation_students (user_id, course_id, evaluation_id, student_id) VALUES 
        (v_userB, v_courseB, v_evalB, v_studentB) RETURNING id INTO v_eval_student_B;
        
    INSERT INTO public.assessment_submissions (id, user_id, course_id, student_id, evaluation_id, evaluation_student_id) VALUES 
        (v_subA1, v_userA, v_courseA, v_studentA, v_evalA1, v_eval_student_A1),
        (v_subA2, v_userA, v_courseA, v_studentA, v_evalA2, v_eval_student_A2),
        (v_subB1, v_userB, v_courseB, v_studentB, v_evalB, v_eval_student_B);
        
    INSERT INTO public.teacher_rubrics (id, user_id, course_id, title, criteria, total_score, status) VALUES 
        (v_rubricA, v_userA, v_courseA, 'Rub A', '[{}]'::jsonb, 100, 'draft'),
        (v_rubricB, v_userB, v_courseB, 'Rub B', '[{}]'::jsonb, 100, 'draft');
    UPDATE public.teacher_rubrics SET status = 'active' WHERE id IN (v_rubricA, v_rubricB);
    IF (SELECT count(*) FROM public.teacher_rubrics WHERE id IN (v_rubricA, v_rubricB) AND status = 'active') <> 2 THEN
        RAISE EXCEPTION 'Rubric fixture bootstrap failed';
    END IF;

    INSERT INTO public.gradebook_entries (evaluation_id, student_id, evaluation_student_id, grade_numeric, status, user_id, course_id) VALUES 
        (v_evalA2, v_studentA, v_eval_student_A2, 50, 'published', v_userB, v_courseA),
        (v_evalA3, v_studentA, v_eval_student_A3, 50, 'published', v_userA, v_courseB);
END;
$$;

-- 5. ACL permanentes
SELECT table_privs_are('public', 'teacher_rubrics', 'anon', ARRAY[]::text[]);
SELECT table_privs_are('public', 'pedagogical_reports', 'anon', ARRAY[]::text[]);
SELECT table_privs_are('public', 'grading_records', 'anon', ARRAY[]::text[]);
SELECT table_privs_are('public', 'student_memories', 'anon', ARRAY[]::text[]);

SELECT table_privs_are('public', 'teacher_rubrics', 'authenticated', ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']);
SELECT table_privs_are('public', 'pedagogical_reports', 'authenticated', ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']);
SELECT table_privs_are('public', 'grading_records', 'authenticated', ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']);
SELECT table_privs_are('public', 'student_memories', 'authenticated', ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']);

-- Funciones anon
SELECT function_privs_are('public', 'approve_grading_record', ARRAY['uuid', 'numeric'], 'anon', ARRAY[]::text[]);
SELECT function_privs_are('public', 'approve_student_memory', ARRAY['uuid'], 'anon', ARRAY[]::text[]);
SELECT function_privs_are('public', 'validate_teacher_rubrics', ARRAY[]::text[], 'anon', ARRAY[]::text[]);
SELECT function_privs_are('public', 'validate_pedagogical_reports', ARRAY[]::text[], 'anon', ARRAY[]::text[]);
SELECT function_privs_are('public', 'validate_grading_records', ARRAY[]::text[], 'anon', ARRAY[]::text[]);
SELECT function_privs_are('public', 'validate_student_memories', ARRAY[]::text[], 'anon', ARRAY[]::text[]);
SELECT function_privs_are('public', 'prevent_delete_teacher_rubrics', ARRAY[]::text[], 'anon', ARRAY[]::text[]);
SELECT function_privs_are('public', 'prevent_delete_pedagogical_reports', ARRAY[]::text[], 'anon', ARRAY[]::text[]);
SELECT function_privs_are('public', 'prevent_delete_grading_records', ARRAY[]::text[], 'anon', ARRAY[]::text[]);
SELECT function_privs_are('public', 'prevent_delete_student_memories', ARRAY[]::text[], 'anon', ARRAY[]::text[]);
SELECT function_privs_are('public', 'handle_updated_at', ARRAY[]::text[], 'anon', ARRAY[]::text[]);

-- Funciones authenticated
SELECT function_privs_are('public', 'approve_grading_record', ARRAY['uuid', 'numeric'], 'authenticated', ARRAY['EXECUTE']);
SELECT function_privs_are('public', 'approve_student_memory', ARRAY['uuid'], 'authenticated', ARRAY['EXECUTE']);
SELECT function_privs_are('public', 'validate_teacher_rubrics', ARRAY[]::text[], 'authenticated', ARRAY[]::text[]);
SELECT function_privs_are('public', 'validate_pedagogical_reports', ARRAY[]::text[], 'authenticated', ARRAY[]::text[]);
SELECT function_privs_are('public', 'validate_grading_records', ARRAY[]::text[], 'authenticated', ARRAY[]::text[]);
SELECT function_privs_are('public', 'validate_student_memories', ARRAY[]::text[], 'authenticated', ARRAY[]::text[]);
SELECT function_privs_are('public', 'prevent_delete_teacher_rubrics', ARRAY[]::text[], 'authenticated', ARRAY[]::text[]);
SELECT function_privs_are('public', 'prevent_delete_pedagogical_reports', ARRAY[]::text[], 'authenticated', ARRAY[]::text[]);
SELECT function_privs_are('public', 'prevent_delete_grading_records', ARRAY[]::text[], 'authenticated', ARRAY[]::text[]);
SELECT function_privs_are('public', 'prevent_delete_student_memories', ARRAY[]::text[], 'authenticated', ARRAY[]::text[]);
SELECT function_privs_are('public', 'handle_updated_at', ARRAY[]::text[], 'authenticated', ARRAY[]::text[]);


SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
SELECT set_config('request.jwt.claims', '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

-- 6. Rubricas
SELECT lives_ok('INSERT INTO public.teacher_rubrics (id, user_id, course_id, title, criteria, total_score, status) VALUES (''caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''R1'', ''[{}]'', 10, ''draft'')', 'crear draft valida');
SELECT results_eq('SELECT title FROM public.teacher_rubrics WHERE id = ''caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', ARRAY['R1'], 'leerla');
SELECT lives_ok('UPDATE public.teacher_rubrics SET created_at = now() - interval ''1 day'' WHERE id = ''caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', 'set old created_at');
SELECT lives_ok('UPDATE public.teacher_rubrics SET title = ''R2'', criteria = ''[{"a":1}]'' WHERE id = ''caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', 'actualizar titulo y criterios');
SELECT isnt_empty('SELECT 1 FROM public.teacher_rubrics WHERE id = ''caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'' AND updated_at > created_at', 'updated_at cambia');
SELECT lives_ok('UPDATE public.teacher_rubrics SET status = ''active'' WHERE id = ''caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', 'activar draft');
SELECT lives_ok('UPDATE public.teacher_rubrics SET status = ''archived'', archived_at = now() WHERE id = ''caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', 'archivarla con archived_at');
SELECT lives_ok('INSERT INTO public.teacher_rubrics (id, user_id, course_id, title, criteria, total_score, status) VALUES (''cbbbbbbb-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''R1'', ''[{}]'', 10, ''draft'')', 'crear otro draft');
SELECT lives_ok('DELETE FROM public.teacher_rubrics WHERE id = ''cbbbbbbb-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', 'eliminar draft no utilizada');

SELECT throws_ok('INSERT INTO public.teacher_rubrics (user_id, title, criteria, total_score, status) VALUES (''11111111-1111-1111-1111-111111111111'', ''R'', ''"invalid"'', 10, ''draft'')', 'new row for relation "teacher_rubrics" violates check constraint "criteria_not_empty"', 'criteria no array');
SELECT throws_ok('INSERT INTO public.teacher_rubrics (user_id, title, criteria, total_score, status) VALUES (''11111111-1111-1111-1111-111111111111'', ''R'', ''[]'', 10, ''draft'')', 'new row for relation "teacher_rubrics" violates check constraint "criteria_not_empty"', 'criteria array vacio');
SELECT throws_ok('INSERT INTO public.teacher_rubrics (user_id, title, criteria, total_score, status) VALUES (''11111111-1111-1111-1111-111111111111'', ''R'', ''[{}]'', 0, ''draft'')', 'new row for relation "teacher_rubrics" violates check constraint "teacher_rubrics_total_score_check"', 'total_score cero');
SELECT throws_ok('INSERT INTO public.teacher_rubrics (user_id, title, criteria, total_score, status) VALUES (''11111111-1111-1111-1111-111111111111'', ''R'', ''[{}]'', -5, ''draft'')', 'new row for relation "teacher_rubrics" violates check constraint "teacher_rubrics_total_score_check"', 'total_score negativo');
SELECT throws_ok('INSERT INTO public.teacher_rubrics (user_id, title, criteria, total_score, status) VALUES (''11111111-1111-1111-1111-111111111111'', ''R'', ''[{}]'', 10, ''archived'')', 'Initial status must be draft', 'INSERT archived es bloqueado por estado inicial');
SELECT throws_ok('INSERT INTO public.teacher_rubrics (user_id, title, criteria, total_score, status, archived_at) VALUES (''11111111-1111-1111-1111-111111111111'', ''R'', ''[{}]'', 10, ''draft'', now())', 'Initial timestamps must be NULL in draft', 'draft con timestamp es bloqueado');
SELECT throws_ok('INSERT INTO public.teacher_rubrics (user_id, course_id, title, criteria, total_score, status) VALUES (''11111111-1111-1111-1111-111111111111'', ''bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'', ''R'', ''[{}]'', 10, ''draft'')', 'Course owner does not match rubric owner', 'curso de docente B');
SELECT lives_ok('INSERT INTO public.grading_records (user_id, course_id, student_id, evaluation_id, rubric_id, input_type, status) VALUES (''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''eaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''daaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''text'', ''draft'')', 'setup grading record on rubric A');
SELECT results_eq('DELETE FROM public.teacher_rubrics WHERE id = ''daaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'' RETURNING id', ARRAY[]::uuid[], 'eliminar rubrica referenciada por grading_records');

SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
SELECT set_config('request.jwt.claims', '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}', true);

SELECT results_eq('SELECT count(*)::integer FROM public.teacher_rubrics WHERE id = ''caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', ARRAY[0], 'B no puede verla');
SELECT results_eq('UPDATE public.teacher_rubrics SET title = ''x'' WHERE id = ''caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'' RETURNING id', ARRAY[]::uuid[], 'B no puede actualizarla');
SELECT results_eq('DELETE FROM public.teacher_rubrics WHERE id = ''caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'' RETURNING id', ARRAY[]::uuid[], 'B no puede eliminarla');
SELECT throws_ok('INSERT INTO public.teacher_rubrics (user_id, course_id, title, criteria, total_score, status) VALUES (''22222222-2222-2222-2222-222222222222'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''R'', ''[{}]'', 10, ''draft'')', 'Course owner does not match rubric owner', 'B no puede crear rubrica enlazada al curso A');


SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
SELECT set_config('request.jwt.claims', '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

-- 7. Informes
SELECT lives_ok('INSERT INTO public.pedagogical_reports (id, user_id, course_id, student_id, report_type, title, status) VALUES (''baaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''x'', ''x'', ''draft'')', 'crear draft');
SELECT results_eq('SELECT title FROM public.pedagogical_reports WHERE id = ''baaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', ARRAY['x'], 'leer draft');
SELECT lives_ok('UPDATE public.pedagogical_reports SET created_at = now() - interval ''1 day'' WHERE id = ''baaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', 'set old created_at');
SELECT lives_ok('UPDATE public.pedagogical_reports SET teacher_edited_content = ''text'' WHERE id = ''baaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', 'actualizar contenido');
SELECT isnt_empty('SELECT 1 FROM public.pedagogical_reports WHERE id = ''baaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'' AND updated_at > created_at', 'updated_at cambia');
SELECT lives_ok('UPDATE public.pedagogical_reports SET status = ''approved'', approved_at = now() WHERE id = ''baaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', 'aprobar con contenido final');
SELECT lives_ok('UPDATE public.pedagogical_reports SET status = ''archived'', archived_at = now() WHERE id = ''baaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', 'archivar informe aprobado');

SELECT throws_ok('INSERT INTO public.pedagogical_reports (user_id, course_id, report_type, title, status, approved_at) VALUES (''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''x'', ''x'', ''approved'', now())', 'Initial status must be draft', 'approved con contenido nulo');
SELECT throws_ok('INSERT INTO public.pedagogical_reports (user_id, course_id, report_type, title, status, teacher_edited_content, approved_at) VALUES (''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''x'', ''x'', ''approved'', ''  '', now())', 'Initial status must be draft', 'approved con contenido vacio');
SELECT throws_ok('INSERT INTO public.pedagogical_reports (user_id, course_id, report_type, title, status, teacher_edited_content) VALUES (''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''x'', ''x'', ''approved'', ''x'')', 'Initial status must be draft', 'approved sin approved_at');
SELECT throws_ok('INSERT INTO public.pedagogical_reports (user_id, course_id, report_type, title, status, approved_at) VALUES (''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''x'', ''x'', ''draft'', now())', 'Initial timestamps must be NULL in draft', 'INSERT draft con timestamp es bloqueado');
SELECT throws_ok('INSERT INTO public.pedagogical_reports (user_id, course_id, report_type, title, status, teacher_edited_content, approved_at) VALUES (''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''x'', ''x'', ''archived'', ''x'', now())', 'Initial status must be draft', 'INSERT archived es bloqueado por estado inicial');
SELECT throws_ok('INSERT INTO public.pedagogical_reports (user_id, course_id, report_type, title, status) VALUES (''11111111-1111-1111-1111-111111111111'', ''bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'', ''x'', ''x'', ''draft'')', 'Course owner does not match report owner', 'informe curso B');
SELECT throws_ok('INSERT INTO public.pedagogical_reports (user_id, course_id, student_id, report_type, title, status) VALUES (''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''bbbbbbbb-2222-bbbb-bbbb-bbbbbbbbbbbb'', ''x'', ''x'', ''draft'')', 'Student owner does not match report owner', 'informe estudiante B');
SELECT throws_ok('UPDATE public.pedagogical_reports SET status = ''approved'', archived_at = NULL WHERE id = ''baaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', 'Invalid transition from archived', 'revert to approved fails');
SELECT results_eq('DELETE FROM public.pedagogical_reports WHERE id = ''baaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'' RETURNING id', ARRAY[]::uuid[], 'eliminar approved');

SELECT results_eq('DELETE FROM public.pedagogical_reports WHERE id = ''baaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'' RETURNING id', ARRAY[]::uuid[], 'eliminar archived');


SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
SELECT set_config('request.jwt.claims', '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}', true);

SELECT results_eq('SELECT count(*)::integer FROM public.pedagogical_reports WHERE id = ''baaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', ARRAY[0], 'B no puede ver informe A');
SELECT results_eq('UPDATE public.pedagogical_reports SET title = ''x'' WHERE id = ''baaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'' RETURNING id', ARRAY[]::uuid[], 'B no puede actualizarlo');
SELECT results_eq('DELETE FROM public.pedagogical_reports WHERE id = ''baaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'' RETURNING id', ARRAY[]::uuid[], 'B no puede eliminarlo');
SELECT throws_ok('INSERT INTO public.pedagogical_reports (user_id, course_id, report_type, title, status) VALUES (''22222222-2222-2222-2222-222222222222'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''x'', ''x'', ''draft'')', 'Course owner does not match report owner', 'B no puede insertar usando curso A');
SELECT throws_ok('INSERT INTO public.pedagogical_reports (user_id, course_id, student_id, report_type, title, status) VALUES (''22222222-2222-2222-2222-222222222222'', ''bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''x'', ''x'', ''draft'')', 'Student owner does not match report owner', 'B no puede insertar usando estudiante A');


SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
SELECT set_config('request.jwt.claims', '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

-- 8. Correcciones y gradebook
CREATE TEMP TABLE c01a_timestamp_snapshots (
  key text PRIMARY KEY,
  value timestamptz NOT NULL
);

SELECT lives_ok('INSERT INTO public.grading_records (id, user_id, course_id, student_id, evaluation_id, input_type, status) VALUES (''1aaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''eaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''text'', ''draft'')', 'crear grading draft valido');
SELECT results_eq('SELECT status FROM public.grading_records WHERE id = ''1aaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', ARRAY['draft'], 'leerlo');
SELECT lives_ok('UPDATE public.grading_records SET teacher_edited_feedback = ''test'', status = ''reviewed'' WHERE id = ''1aaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', 'actualizar revision docente');
SELECT lives_ok('SELECT public.approve_grading_record(''1aaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', 95)', 'aprobar mediante approve_grading_record');
SELECT results_eq('SELECT status FROM public.grading_records WHERE id = ''1aaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', ARRAY['approved'], 'confirmar status approved');
SELECT results_eq('SELECT approved_score FROM public.grading_records WHERE id = ''1aaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', ARRAY[95::numeric], 'confirmar approved_score');
SELECT isnt_empty('SELECT 1 FROM public.grading_records WHERE id = ''1aaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'' AND approved_at IS NOT NULL', 'confirmar approved_at');
SELECT results_eq('SELECT count(*)::integer FROM public.gradebook_entries WHERE evaluation_id = ''eaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'' AND student_id = ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa''', ARRAY[1], 'confirmar exactamente una gradebook entry');
SELECT results_eq('SELECT grade_numeric FROM public.gradebook_entries WHERE evaluation_id = ''eaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'' AND student_id = ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa''', ARRAY[95::numeric], 'confirmar grade_numeric');
SELECT results_eq('SELECT user_id FROM public.gradebook_entries WHERE evaluation_id = ''eaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'' AND student_id = ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa''', ARRAY['11111111-1111-1111-1111-111111111111'::uuid], 'confirmar user_id');
SELECT results_eq('SELECT course_id FROM public.gradebook_entries WHERE evaluation_id = ''eaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'' AND student_id = ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa''', ARRAY['aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid], 'confirmar course_id');
SELECT isnt_empty('SELECT 1 FROM public.gradebook_entries WHERE evaluation_id = ''eaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'' AND student_id = ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'' AND evaluation_student_id IS NOT NULL', 'confirmar evaluation_student_id');

INSERT INTO c01a_timestamp_snapshots(key, value) SELECT 'grading_approved_at', approved_at FROM public.grading_records WHERE id = '1aaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

SELECT lives_ok('SELECT public.approve_grading_record(''1aaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', 95)', 'reintento mismo score no falla');
SELECT results_eq('SELECT count(*)::integer FROM public.gradebook_entries WHERE evaluation_id = ''eaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'' AND student_id = ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa''', ARRAY[1], 'sigue una sola gradebook entry');
SELECT results_eq('SELECT approved_at = (SELECT value FROM c01a_timestamp_snapshots WHERE key = ''grading_approved_at'') FROM public.grading_records WHERE id = ''1aaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', ARRAY[true], 'approved_at no cambia');
SELECT results_eq('SELECT grade_numeric FROM public.gradebook_entries WHERE evaluation_id = ''eaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'' AND student_id = ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa''', ARRAY[95::numeric], 'grade_numeric no cambia');

SELECT throws_ok('SELECT public.approve_grading_record(''1aaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', 80)', 'Cannot change score of already approved record', 'reintento score diferente debe fallar');

-- Errores de approvaciÃ³n
SELECT lives_ok('INSERT INTO public.grading_records (id, user_id, course_id, student_id, evaluation_id, input_type, status) VALUES (''1aaaaaaa-bbbb-aaaa-aaaa-aaaaaaaaaaaa'', ''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''eaaaaaaa-2222-aaaa-aaaa-aaaaaaaaaaaa'', ''text'', ''draft'')', 'draft for errors');
SELECT throws_ok('SELECT public.approve_grading_record(''1aaaaaaa-bbbb-aaaa-aaaa-aaaaaaaaaaaa'', 95)', 'Cannot approve without teacher feedback', 'feedback nulo');
SELECT lives_ok('UPDATE public.grading_records SET teacher_edited_feedback = '' '' WHERE id = ''1aaaaaaa-bbbb-aaaa-aaaa-aaaaaaaaaaaa''', 'set space feedback');
SELECT throws_ok('SELECT public.approve_grading_record(''1aaaaaaa-bbbb-aaaa-aaaa-aaaaaaaaaaaa'', 95)', 'Cannot approve without teacher feedback', 'feedback vacio');
SELECT lives_ok('UPDATE public.grading_records SET teacher_edited_feedback = ''x'' WHERE id = ''1aaaaaaa-bbbb-aaaa-aaaa-aaaaaaaaaaaa''', 'set valid feedback');
SELECT throws_ok('SELECT public.approve_grading_record(''1aaaaaaa-bbbb-aaaa-aaaa-aaaaaaaaaaaa'', NULL)', 'Cannot approve without a score', 'score nulo');
SELECT throws_ok('SELECT public.approve_grading_record(''1aaaaaaa-bbbb-aaaa-aaaa-aaaaaaaaaaaa'', -10)', 'Score cannot be negative', 'score negativo');
SELECT throws_ok('SELECT public.approve_grading_record(''1aaaaaaa-bbbb-aaaa-aaaa-aaaaaaaaaaaa'', 200)', 'Score exceeds evaluation max_score', 'score mayor que max_score');

SELECT throws_ok('INSERT INTO public.grading_records (user_id, course_id, student_id, evaluation_id, input_type, status) VALUES (''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''eaaaaaaa-4444-aaaa-aaaa-aaaaaaaaaaaa'', ''text'', ''draft'')', 'Student not enrolled in evaluation', 'estudiante no asignado');
SELECT throws_ok('INSERT INTO public.grading_records (user_id, course_id, student_id, evaluation_id, submission_id, input_type, status) VALUES (''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''eaaaaaaa-2222-aaaa-aaaa-aaaaaaaaaaaa'', ''caaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''text'', ''draft'')', 'Submission does not match evaluation and student', 'submission otra eval');
SELECT throws_ok('INSERT INTO public.grading_records (user_id, course_id, student_id, evaluation_id, submission_id, input_type, status) VALUES (''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''eaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''cbbbbbbb-1111-bbbb-bbbb-bbbbbbbbbbbb'', ''text'', ''draft'')', 'Submission does not match evaluation and student', 'submission otro estudiante');
SELECT throws_ok('INSERT INTO public.grading_records (user_id, course_id, student_id, evaluation_id, rubric_id, input_type, status) VALUES (''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''eaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''dbbbbbbb-1111-bbbb-bbbb-bbbbbbbbbbbb'', ''text'', ''draft'')', 'Rubric owner mismatch', 'rubrica B');
SELECT throws_ok('INSERT INTO public.grading_records (user_id, course_id, student_id, evaluation_id, input_type, status) VALUES (''11111111-1111-1111-1111-111111111111'', ''bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''eaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''text'', ''draft'')', 'Course owner mismatch', 'curso B');
SELECT throws_ok('INSERT INTO public.grading_records (user_id, course_id, student_id, evaluation_id, input_type, status) VALUES (''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''bbbbbbbb-2222-bbbb-bbbb-bbbbbbbbbbbb'', ''eaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''text'', ''draft'')', 'Student owner mismatch', 'estudiante B');
SELECT throws_ok('INSERT INTO public.grading_records (user_id, course_id, student_id, evaluation_id, input_type, status) VALUES (''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''ebbbbbbb-1111-bbbb-bbbb-bbbbbbbbbbbb'', ''text'', ''draft'')', 'Evaluation does not belong to course', 'evaluaciÃ³n otro curso');

-- gradebook preexistentes
SELECT throws_ok('SELECT public.approve_grading_record(''1aaaaaaa-bbbb-aaaa-aaaa-aaaaaaaaaaaa'', 95)', 'Gradebook entry owner or course mismatch', 'gradebook preexistente user B');

SELECT lives_ok('INSERT INTO public.grading_records (id, user_id, course_id, student_id, evaluation_id, input_type, status) VALUES (''1aaaaaaa-cccc-aaaa-aaaa-aaaaaaaaaaaa'', ''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''eaaaaaaa-3333-aaaa-aaaa-aaaaaaaaaaaa'', ''text'', ''draft'')', 'draft 2 for errors');
SELECT lives_ok('UPDATE public.grading_records SET teacher_edited_feedback = ''x'' WHERE id = ''1aaaaaaa-cccc-aaaa-aaaa-aaaaaaaaaaaa''', 'set valid feedback 2');
SELECT throws_ok('SELECT public.approve_grading_record(''1aaaaaaa-cccc-aaaa-aaaa-aaaaaaaaaaaa'', 95)', 'Gradebook entry owner or course mismatch', 'gradebook preexistente course B');

SELECT results_eq('DELETE FROM public.grading_records WHERE id = ''1aaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'' RETURNING id', ARRAY[]::uuid[], 'eliminar grading approved');
SELECT lives_ok('UPDATE public.grading_records SET status = ''archived'', archived_at = now() WHERE id = ''1aaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', 'archivar');
SELECT results_eq('DELETE FROM public.grading_records WHERE id = ''1aaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'' RETURNING id', ARRAY[]::uuid[], 'eliminar grading archived');

SELECT results_eq('SELECT count(*)::integer FROM public.gradebook_entries WHERE evaluation_id IN (''eaaaaaaa-2222-aaaa-aaaa-aaaaaaaaaaaa'', ''eaaaaaaa-3333-aaaa-aaaa-aaaaaaaaaaaa'')', ARRAY[1], '0 nuevas gradebook entries indebidas');
SELECT results_eq('SELECT status FROM public.grading_records WHERE id = ''1aaaaaaa-bbbb-aaaa-aaaa-aaaaaaaaaaaa''', ARRAY['draft'], 'grading no aprobado');


-- 9. Memorias
SELECT lives_ok('INSERT INTO public.student_memories (id, user_id, student_id, content_json, status, teacher_edited_content) VALUES (''2aaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''{}'', ''draft'', ''text'')', 'crear memoria draft 1');
SELECT lives_ok('SELECT public.approve_student_memory(''2aaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'')', 'aprobar memoria 1');
SELECT lives_ok('INSERT INTO public.student_memories (id, user_id, student_id, content_json, status, teacher_edited_content) VALUES (''2aaaaaaa-2222-aaaa-aaaa-aaaaaaaaaaaa'', ''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''{}'', ''draft'', ''text'')', 'crear memoria draft 2');
SELECT lives_ok('SELECT public.approve_student_memory(''2aaaaaaa-2222-aaaa-aaaa-aaaaaaaaaaaa'')', 'aprobar memoria 2');
SELECT results_eq('SELECT status FROM public.student_memories WHERE id = ''2aaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa''', ARRAY['superseded'], 'memoria 1 queda superseded');
SELECT results_eq('SELECT status FROM public.student_memories WHERE id = ''2aaaaaaa-2222-aaaa-aaaa-aaaaaaaaaaaa''', ARRAY['approved'], 'memoria 2 queda approved');
SELECT results_eq('SELECT count(*)::integer FROM public.student_memories WHERE student_id = ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'' AND status = ''approved''', ARRAY[1], 'existe exactamente una approved');

INSERT INTO c01a_timestamp_snapshots(key, value) SELECT 'memory_approved_at', approved_at FROM public.student_memories WHERE id = '2aaaaaaa-2222-aaaa-aaaa-aaaaaaaaaaaa';

SELECT lives_ok('SELECT public.approve_student_memory(''2aaaaaaa-2222-aaaa-aaaa-aaaaaaaaaaaa'')', 'reintento memoria 2 no falla');
SELECT results_eq('SELECT approved_at = (SELECT value FROM c01a_timestamp_snapshots WHERE key = ''memory_approved_at'') FROM public.student_memories WHERE id = ''2aaaaaaa-2222-aaaa-aaaa-aaaaaaaaaaaa''', ARRAY[true], 'approved_at no cambia');
SELECT results_eq('SELECT count(*)::integer FROM public.student_memories WHERE student_id = ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'' AND status = ''approved''', ARRAY[1], 'continua exactamente una approved');

SELECT lives_ok('INSERT INTO public.student_memories (id, user_id, student_id, content_json, status, teacher_edited_content) VALUES (''2aaaaaaa-3333-aaaa-aaaa-aaaaaaaaaaaa'', ''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''{}'', ''draft'', NULL)', 'memoria draft nula');
SELECT throws_ok('SELECT public.approve_student_memory(''2aaaaaaa-3333-aaaa-aaaa-aaaaaaaaaaaa'')', 'Cannot approve without teacher content', 'contenido nulo');
SELECT lives_ok('UPDATE public.student_memories SET teacher_edited_content = '' '' WHERE id = ''2aaaaaaa-3333-aaaa-aaaa-aaaaaaaaaaaa''', 'memoria vacia');
SELECT throws_ok('SELECT public.approve_student_memory(''2aaaaaaa-3333-aaaa-aaaa-aaaaaaaaaaaa'')', 'Cannot approve without teacher content', 'contenido vacio');
SELECT throws_ok('INSERT INTO public.student_memories (user_id, student_id, content_json, status, teacher_edited_content) VALUES (''11111111-1111-1111-1111-111111111111'', ''bbbbbbbb-2222-bbbb-bbbb-bbbbbbbbbbbb'', ''{}'', ''draft'', ''text'')', 'Student owner does not match memory user', 'estudiante B');
SELECT throws_ok('SELECT public.approve_student_memory(''2aaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'')', 'Cannot approve superseded or archived memory', 'aprobar superseded');
SELECT lives_ok('UPDATE public.student_memories SET status = ''archived'', archived_at = now() WHERE id = ''2aaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa''', 'archive mem');
SELECT throws_ok('SELECT public.approve_student_memory(''2aaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'')', 'Cannot approve superseded or archived memory', 'aprobar archived');

SELECT throws_ok('INSERT INTO public.student_memories (user_id, student_id, content_json, status, approved_at) VALUES (''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''{}'', ''draft'', now())', 'Initial timestamps must be NULL in draft', 'draft con approved_at');
SELECT throws_ok('INSERT INTO public.student_memories (user_id, student_id, content_json, status, teacher_edited_content) VALUES (''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''{}'', ''approved'', ''a'')', 'Initial status must be draft', 'approved sin approved_at');
SELECT throws_ok('INSERT INTO public.student_memories (user_id, student_id, content_json, status, teacher_edited_content, approved_at, superseded_at) VALUES (''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''{}'', ''approved'', ''a'', now(), now())', 'Initial status must be draft', 'approved con superseded_at');
SELECT throws_ok('INSERT INTO public.student_memories (user_id, student_id, content_json, status, teacher_edited_content, approved_at) VALUES (''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''{}'', ''superseded'', ''a'', now())', 'Initial status must be draft', 'superseded sin superseded_at');
SELECT throws_ok('INSERT INTO public.student_memories (user_id, student_id, content_json, status, teacher_edited_content, approved_at) VALUES (''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''{}'', ''archived'', ''a'', now())', 'Initial status must be draft', 'INSERT archived es bloqueado por estado inicial');
SELECT results_eq('DELETE FROM public.student_memories WHERE id = ''2aaaaaaa-2222-aaaa-aaaa-aaaaaaaaaaaa'' RETURNING id', ARRAY[]::uuid[], 'eliminar approved');
SELECT results_eq('DELETE FROM public.student_memories WHERE id = ''2aaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'' RETURNING id', ARRAY[]::uuid[], 'eliminar archived');

SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
SELECT set_config('request.jwt.claims', '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}', true);

SELECT results_eq('SELECT count(*)::integer FROM public.student_memories WHERE id IN (''2aaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''2aaaaaaa-2222-aaaa-aaaa-aaaaaaaaaaaa'')', ARRAY[0], '0 memorias de A visibles');
SELECT throws_ok('SELECT public.approve_student_memory(''2aaaaaaa-2222-aaaa-aaaa-aaaaaaaaaaaa'')', 'Forbidden', 'no puede aprobar memoria A UUID');
SELECT results_eq('UPDATE public.student_memories SET status = ''draft'' WHERE id = ''2aaaaaaa-2222-aaaa-aaaa-aaaaaaaaaaaa'' RETURNING id', ARRAY[]::uuid[], 'no puede modificarla');
SELECT results_eq('DELETE FROM public.student_memories WHERE id = ''2aaaaaaa-2222-aaaa-aaaa-aaaaaaaaaaaa'' RETURNING id', ARRAY[]::uuid[], 'no puede eliminarla');


-- State Machine extra tests
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
SELECT set_config('request.jwt.claims', '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

SELECT is(auth.uid(), '11111111-1111-1111-1111-111111111111'::uuid, 'contexto autenticado correcto para state-machine fixtures');

-- 146 active->draft falla
INSERT INTO public.teacher_rubrics (id, user_id, course_id, title, criteria, total_score, status) VALUES ('c1460000-0000-4000-8000-000000000146', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Fixture 146', '[{}]'::jsonb, 100, 'draft');
UPDATE public.teacher_rubrics SET status='active' WHERE id='c1460000-0000-4000-8000-000000000146';
SELECT throws_ok('UPDATE public.teacher_rubrics SET status = ''draft'' WHERE id = ''c1460000-0000-4000-8000-000000000146''', 'Invalid transition from active to draft', 'active->draft falla');

-- 147 archived->active falla
INSERT INTO public.teacher_rubrics (id, user_id, course_id, title, criteria, total_score, status) VALUES ('c1470000-0000-4000-8000-000000000147', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Fixture 147', '[{}]'::jsonb, 100, 'draft');
UPDATE public.teacher_rubrics SET status='active' WHERE id='c1470000-0000-4000-8000-000000000147';
UPDATE public.teacher_rubrics SET status='archived', archived_at=now() WHERE id='c1470000-0000-4000-8000-000000000147';
SELECT throws_ok('UPDATE public.teacher_rubrics SET status = ''active'' WHERE id = ''c1470000-0000-4000-8000-000000000147''', 'Invalid transition from archived', 'archived->active falla');

-- 148 archived->draft falla
INSERT INTO public.teacher_rubrics (id, user_id, course_id, title, criteria, total_score, status) VALUES ('c1480000-0000-4000-8000-000000000148', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Fixture 148', '[{}]'::jsonb, 100, 'draft');
UPDATE public.teacher_rubrics SET status='active' WHERE id='c1480000-0000-4000-8000-000000000148';
UPDATE public.teacher_rubrics SET status='archived', archived_at=now() WHERE id='c1480000-0000-4000-8000-000000000148';
SELECT throws_ok('UPDATE public.teacher_rubrics SET status = ''draft'' WHERE id = ''c1480000-0000-4000-8000-000000000148''', 'Invalid transition from archived', 'archived->draft falla');

-- 149 grading directo a approved bloqueado
INSERT INTO public.grading_records (id, user_id, course_id, student_id, evaluation_id, rubric_id, input_type, status) VALUES ('c1490000-0000-4000-8000-000000000149', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa', 'eaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa', 'daaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa', 'text', 'draft');
SELECT throws_ok('UPDATE public.grading_records SET status = ''approved'', approved_score = 10, approved_at = now(), teacher_edited_feedback = ''Feedback'' WHERE id = ''c1490000-0000-4000-8000-000000000149''', 'Cannot transition to approved directly', 'UPDATE directo a approved falla');

-- 150 memory directo a approved bloqueado con spoof
RESET ROLE;
INSERT INTO public.students (id, user_id, course_id, first_name, last_name) VALUES ('c1500000-9999-4000-8000-000000000151', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Student', '151') ON CONFLICT DO NOTHING;
SET LOCAL ROLE authenticated;
INSERT INTO public.student_memories (id, user_id, student_id, content_json, status, teacher_edited_content) VALUES ('c1500000-0000-4000-8000-000000000151', '11111111-1111-1111-1111-111111111111', 'c1500000-9999-4000-8000-000000000151', '{}', 'draft', 'ok');
SELECT set_config('app.completion_01a_authorized_transition', 'approve_student_memory', true);
SELECT throws_ok('UPDATE public.student_memories SET status = ''approved'', approved_at = now(), teacher_edited_content = ''Contenido'' WHERE id = ''c1500000-0000-4000-8000-000000000151''', 'Cannot transition to approved directly', 'UPDATE directo a approved falla');
SELECT set_config('app.completion_01a_authorized_transition', '', true);


-- EXTRAS STATE MACHINE & TIMESTAMP IMMUTABILITY

-- Teacher Rubrics
INSERT INTO public.teacher_rubrics (id, user_id, course_id, title, criteria, total_score, status) VALUES ('c1510000-0000-4000-8000-000000000151', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Fixture 151', '[{}]'::jsonb, 100, 'draft');
SELECT lives_ok('UPDATE public.teacher_rubrics SET status = ''active'' WHERE id = ''c1510000-0000-4000-8000-000000000151''', 'draft->active');
SELECT lives_ok('UPDATE public.teacher_rubrics SET status = ''archived'' WHERE id = ''caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', 'active->archived funciona');
SELECT isnt_empty('SELECT 1 FROM public.teacher_rubrics WHERE id = ''caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'' AND archived_at IS NOT NULL', 'archived_at creado');
SELECT throws_ok('UPDATE public.teacher_rubrics SET archived_at = now() - interval ''1 day'' WHERE id = ''caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', 'archived_at is immutable', 'archived_at no puede cambiar');
SELECT throws_ok('UPDATE public.teacher_rubrics SET status = ''draft'' WHERE id = ''caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''', 'Invalid transition from archived', 'status archived no puede cambiar');

-- Pedagogical Reports
-- ID baaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa is archived in fixtures, let's create a new one to test full flow
SELECT lives_ok('INSERT INTO public.pedagogical_reports (id, user_id, course_id, student_id, report_type, title, status, teacher_edited_content) VALUES (''b0000000-0000-0000-0000-000000000000'', ''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''progress'', ''Title'', ''draft'', ''text'')', 'setup draft report');
SELECT lives_ok('UPDATE public.pedagogical_reports SET status = ''approved'' WHERE id = ''b0000000-0000-0000-0000-000000000000''', 'draft->approved');
SELECT isnt_empty('SELECT 1 FROM public.pedagogical_reports WHERE id = ''b0000000-0000-0000-0000-000000000000'' AND approved_at IS NOT NULL', 'approved_at creado');
SELECT throws_ok('UPDATE public.pedagogical_reports SET approved_at = NULL WHERE id = ''b0000000-0000-0000-0000-000000000000''', 'approved_at is immutable', 'approved_at no puede borrarse');
SELECT throws_ok('UPDATE public.pedagogical_reports SET approved_at = now() - interval ''1 day'' WHERE id = ''b0000000-0000-0000-0000-000000000000''', 'approved_at is immutable', 'approved_at no puede cambiarse');
SELECT throws_ok(
  'UPDATE public.pedagogical_reports
   SET title = ''TÃ­tulo alterado aprobado''
   WHERE id = ''b0000000-0000-0000-0000-000000000000''',
  'Immutable fields cannot be changed after approval',
  'title no puede cambiarse despuÃ©s de aprobar'
);
SELECT lives_ok('UPDATE public.pedagogical_reports SET status = ''archived'' WHERE id = ''b0000000-0000-0000-0000-000000000000''', 'approved->archived');
SELECT isnt_empty('SELECT 1 FROM public.pedagogical_reports WHERE id = ''b0000000-0000-0000-0000-000000000000'' AND archived_at IS NOT NULL', 'archived_at creado');
SELECT throws_ok('UPDATE public.pedagogical_reports SET archived_at = now() - interval ''1 day'' WHERE id = ''b0000000-0000-0000-0000-000000000000''', 'archived_at is immutable', 'archived_at no puede cambiarse');
SELECT throws_ok(
  'UPDATE public.pedagogical_reports
   SET title = ''TÃ­tulo alterado archivado''
   WHERE id = ''b0000000-0000-0000-0000-000000000000''',
  'Immutable fields cannot be changed when archived',
  'title no puede cambiarse cuando estÃ¡ archivado'
);

-- Grading Records
-- Incompatible fixture is kept at 1aaaaaaa-bbbb-aaaa-aaaa-aaaaaaaaaaaa
SELECT throws_ok('UPDATE public.grading_records SET status = ''approved'' WHERE id = ''1aaaaaaa-bbbb-aaaa-aaaa-aaaaaaaaaaaa''', 'Cannot transition to approved directly', 'UPDATE directo a approved falla');

-- Valid fixture setup without pgTAP assertions
RESET ROLE;
INSERT INTO public.evaluations (id, user_id, course_id, title, max_score) VALUES ('eaaaaaaa-9999-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Valid Eval', 100);
INSERT INTO public.evaluation_students (id, user_id, course_id, evaluation_id, student_id) VALUES ('f0000000-9999-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'eaaaaaaa-9999-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa');
INSERT INTO public.grading_records (id, user_id, course_id, student_id, evaluation_id, input_type, status, teacher_edited_feedback) VALUES ('1aaaaaaa-9999-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa', 'eaaaaaaa-9999-aaaa-aaaa-aaaaaaaaaaaa', 'text', 'draft', 'Valid feedback');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
SELECT set_config('request.jwt.claims', '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

UPDATE public.grading_records SET status='reviewed' WHERE id='1aaaaaaa-9999-aaaa-aaaa-aaaaaaaaaaaa';
SELECT throws_ok(
  'UPDATE public.grading_records
   SET
     status = ''approved'',
     approved_score = 10,
     approved_at = now()
   WHERE id = ''1aaaaaaa-9999-aaaa-aaaa-aaaaaaaaaaaa''',
  'Cannot transition to approved directly',
  'reviewed no puede aprobarse directamente'
);
SELECT throws_ok(
  'UPDATE public.grading_records
   SET status = ''archived''
   WHERE id = ''1aaaaaaa-9999-aaaa-aaaa-aaaaaaaaaaaa''',
  'Cannot transition to archived directly from reviewed',
  'reviewed no puede archivarse directamente'
);

SELECT lives_ok('SELECT public.approve_grading_record(''1aaaaaaa-9999-aaaa-aaaa-aaaaaaaaaaaa'', 10)', 'RPC aprueba');
SELECT isnt_empty('SELECT 1 FROM public.gradebook_entries WHERE evaluation_id = ''eaaaaaaa-9999-aaaa-aaaa-aaaaaaaaaaaa''', 'escribe gradebook');
SELECT throws_ok('UPDATE public.grading_records SET approved_at = NULL WHERE id = ''1aaaaaaa-9999-aaaa-aaaa-aaaaaaaaaaaa''', 'approved_at is immutable', 'approved_at no puede borrarse');
SELECT throws_ok('UPDATE public.grading_records SET approved_score = 9 WHERE id = ''1aaaaaaa-9999-aaaa-aaaa-aaaaaaaaaaaa''', 'approved_score is immutable without RPC', 'approved_score no puede cambiarse directamente');
SELECT throws_ok(
  'UPDATE public.grading_records
   SET
     status = ''archived'',
     approved_score = 9
   WHERE id = ''1aaaaaaa-9999-aaaa-aaaa-aaaaaaaaaaaa''',
  'approved_score is immutable without RPC',
  'approved_score no puede cambiar durante el archivado'
);
SELECT throws_ok(
  'UPDATE public.grading_records
   SET status = ''reviewed''
   WHERE id = ''1aaaaaaa-9999-aaaa-aaaa-aaaaaaaaaaaa''',
  'Invalid transition from approved to reviewed',
  'approved no puede volver a reviewed'
);
SELECT lives_ok('UPDATE public.grading_records SET status = ''archived'' WHERE id = ''1aaaaaaa-9999-aaaa-aaaa-aaaaaaaaaaaa''', 'approved->archived');
SELECT isnt_empty('SELECT 1 FROM public.grading_records WHERE id = ''1aaaaaaa-9999-aaaa-aaaa-aaaaaaaaaaaa'' AND archived_at IS NOT NULL', 'archived_at creado');
SELECT throws_ok('UPDATE public.grading_records SET archived_at = now() - interval ''1 day'' WHERE id = ''1aaaaaaa-9999-aaaa-aaaa-aaaaaaaaaaaa''', 'archived_at is immutable', 'archived_at no puede cambiarse');

-- Student Memories
-- ID 2aaaaaaa-1111... is archived. 2aaaaaaa-2222... is approved. Let's create a new one to test supersede flow.
SELECT lives_ok('INSERT INTO public.student_memories (id, user_id, student_id, content_json, status, teacher_edited_content) VALUES (''20000000-0000-0000-0000-000000000000'', ''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''{}'', ''draft'', ''text'')', 'setup memory');
SELECT lives_ok('SELECT public.approve_student_memory(''20000000-0000-0000-0000-000000000000'')', 'RPC aprueba memoria 1');
SELECT isnt_empty('SELECT 1 FROM public.student_memories WHERE id = ''20000000-0000-0000-0000-000000000000'' AND approved_at IS NOT NULL', 'approved_at creado');

SELECT lives_ok('INSERT INTO public.student_memories (id, user_id, student_id, content_json, status, teacher_edited_content) VALUES (''20000000-0000-0000-0000-000000000001'', ''11111111-1111-1111-1111-111111111111'', ''aaaaaaaa-1111-aaaa-aaaa-aaaaaaaaaaaa'', ''{}'', ''draft'', ''text'')', 'setup memory 2');
SELECT lives_ok('SELECT public.approve_student_memory(''20000000-0000-0000-0000-000000000001'')', 'RPC aprueba memoria 2 supersede 1');
SELECT isnt_empty('SELECT 1 FROM public.student_memories WHERE id = ''20000000-0000-0000-0000-000000000000'' AND superseded_at IS NOT NULL AND status = ''superseded''', 'superseded_at creado');

SELECT throws_ok('UPDATE public.student_memories SET approved_at = NULL WHERE id = ''20000000-0000-0000-0000-000000000001''', 'approved_at is immutable', 'approved_at no puede borrarse');
SELECT throws_ok('UPDATE public.student_memories SET superseded_at = now() - interval ''1 day'' WHERE id = ''20000000-0000-0000-0000-000000000000''', 'superseded_at is immutable', 'superseded_at no puede cambiarse');
SELECT throws_ok('UPDATE public.student_memories SET content_json = ''{"mod": true}'' WHERE id = ''20000000-0000-0000-0000-000000000001''', 'Immutable fields cannot be changed after approval', 'content_json no puede cambiarse');
SELECT lives_ok('UPDATE public.student_memories SET status = ''archived'' WHERE id = ''20000000-0000-0000-0000-000000000000''', 'superseded->archived');
SELECT isnt_empty('SELECT 1 FROM public.student_memories WHERE id = ''20000000-0000-0000-0000-000000000000'' AND archived_at IS NOT NULL', 'archived_at creado');
SELECT throws_ok('UPDATE public.student_memories SET archived_at = now() - interval ''1 day'' WHERE id = ''20000000-0000-0000-0000-000000000000''', 'archived_at is immutable', 'archived_at no puede cambiarse');

-- ACL 
SELECT results_eq('SELECT has_function_privilege(''public'', ''public.enforce_teacher_rubric_transition()'', ''EXECUTE'')', ARRAY[false], 'enforce_teacher_rubric_transition no public');
SELECT results_eq('SELECT has_function_privilege(''anon'', ''public.enforce_pedagogical_report_transition()'', ''EXECUTE'')', ARRAY[false], 'enforce_pedagogical_report_transition no anon');
SELECT results_eq('SELECT has_function_privilege(''authenticated'', ''public.enforce_grading_record_transition()'', ''EXECUTE'')', ARRAY[false], 'enforce_grading_record_transition no authenticated');
SELECT results_eq('SELECT has_function_privilege(''authenticated'', ''public.enforce_student_memory_transition()'', ''EXECUTE'')', ARRAY[false], 'enforce_student_memory_transition no authenticated');

SELECT * FROM finish();
ROLLBACK;





