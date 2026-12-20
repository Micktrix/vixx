-- Lærerens teoriresultater (trin E12 d, 20. dec. 2026): skolens personale ser pr. elev antal prøver, seneste og
-- bedste normalprøve og svære emner, og kan åbne en afleveret prøve læs-kun. Ingen "klar"-markør (Michael). Måler kun
-- eleverne. Kun afleverede prøver.
-- Rollback: supabase/rollback/20261220235000_theory_results_staff.down.sql

-- Pr. elev med mindst én afleveret prøve.
create function public.staff_theory_results(p_school uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff(p_school) then
    raise exception 'Du har ikke adgang.' using errcode = 'insufficient_privilege';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'student_id', r.student_id, 'normal', r.normal, 'normal_passed', r.normal_passed, 'other', r.other,
      'last_at', r.last_at, 'last_errors', r.last_errors, 'last_passed', r.last_passed, 'best_errors', r.best_errors,
      'max_errors', r.max_errors)), '[]'::jsonb)
    from (
      select a.student_id,
        count(*) filter (where a.kind = 'normal') as normal,
        count(*) filter (where a.kind = 'normal' and a.passed) as normal_passed,
        count(*) filter (where a.kind <> 'normal') as other,
        max(a.finished_at) as last_at,
        (array_agg(a.errors order by a.finished_at desc) filter (where a.kind = 'normal'))[1] as last_errors,
        (array_agg(a.passed order by a.finished_at desc) filter (where a.kind = 'normal'))[1] as last_passed,
        min(a.errors) filter (where a.kind = 'normal') as best_errors,
        (array_agg(a.max_errors order by a.finished_at desc) filter (where a.kind = 'normal'))[1] as max_errors
      from public.theory_attempts a
      where a.school_id = p_school and a.finished_at is not null
      group by a.student_id
    ) r
  );
end;
$$;

-- Én elevs afleverede prøver (de seneste 30) og svære emner (de 8 med størst andel forkerte svar).
create function public.staff_theory_student(p_school uuid, p_student uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff(p_school) then
    raise exception 'Du har ikke adgang.' using errcode = 'insufficient_privilege';
  end if;
  return jsonb_build_object(
    'attempts', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', a.id, 'kind', a.kind, 'topic_title', a.topic_title, 'finished_at', a.finished_at, 'questions', a.questions,
        'errors', a.errors, 'passed', a.passed, 'max_errors', a.max_errors) order by a.finished_at desc), '[]'::jsonb)
      from (select * from public.theory_attempts a
            where a.school_id = p_school and a.student_id = p_student and a.finished_at is not null
            order by a.finished_at desc limit 30) a),
    'weak', (
      select coalesce(jsonb_agg(jsonb_build_object('topic_id', w.topic_id, 'title', w.title, 'number', w.number,
        'answered', w.answered, 'wrong', w.wrong) order by w.wrong::numeric / w.answered desc, w.wrong desc), '[]'::jsonb)
      from (
        select i.topic_id, t.title, t.number, count(*) as answered, count(*) filter (where i.answer is distinct from i.correct) as wrong
        from public.theory_attempt_items i
        join public.theory_attempts a on a.id = i.attempt_id
        join public.theory_topics t on t.id = i.topic_id
        where a.school_id = p_school and a.student_id = p_student and a.finished_at is not null
        group by i.topic_id, t.title, t.number
        having count(*) filter (where i.answer is distinct from i.correct) > 0
        order by count(*) filter (where i.answer is distinct from i.correct)::numeric / count(*) desc
        limit 8
      ) w)
  );
end;
$$;

-- En afleveret prøve læs-kun, i samme form som elevens gennemgang.
create function public.staff_theory_attempt(p_school uuid, p_attempt uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_attempt public.theory_attempts;
begin
  if not private.is_staff(p_school) then
    raise exception 'Du har ikke adgang.' using errcode = 'insufficient_privilege';
  end if;
  select * into v_attempt from public.theory_attempts a
  where a.id = p_attempt and a.school_id = p_school and a.finished_at is not null;
  if v_attempt.id is null then
    raise exception 'Prøven findes ikke.' using errcode = 'no_data_found';
  end if;
  return jsonb_build_object(
    'id', v_attempt.id, 'student_id', v_attempt.student_id, 'kind', v_attempt.kind, 'topic_id', v_attempt.topic_id,
    'topic_title', v_attempt.topic_title, 'questions', v_attempt.questions, 'finished_at', v_attempt.finished_at,
    'errors', v_attempt.errors, 'passed', v_attempt.passed, 'max_errors', v_attempt.max_errors,
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', i.id, 'card', i.card, 'position', i.position, 'image_path', i.image_path, 'text', i.text, 'answer', i.answer,
        'correct', i.correct, 'explanation', i.explanation
      ) order by i.card, i.position), '[]'::jsonb)
      from public.theory_attempt_items i where i.attempt_id = p_attempt)
  );
end;
$$;

revoke all on function public.staff_theory_results(uuid), public.staff_theory_student(uuid, uuid),
  public.staff_theory_attempt(uuid, uuid) from public, anon;
grant execute on function public.staff_theory_results(uuid), public.staff_theory_student(uuid, uuid),
  public.staff_theory_attempt(uuid, uuid) to authenticated, service_role;
