-- Fjerner flag i teoriprøven igen (20261220140000_theory_flags.sql) og genskaber student_theory_attempt uden 'flagged'.
drop function if exists public.student_theory_flag(uuid, uuid, int, boolean);
create or replace function public.student_theory_attempt(p_school uuid, p_attempt uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student uuid := private.my_student(p_school);
  v_attempt public.theory_attempts;
  v_done boolean;
begin
  select * into v_attempt from public.theory_attempts a where a.id = p_attempt and a.student_id = v_student;
  if v_attempt.id is null then
    raise exception 'Prøven findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  if v_attempt.finished_at is null and v_attempt.deadline is not null and v_attempt.deadline < now() then
    perform private.theory_finish(p_attempt);
    select * into v_attempt from public.theory_attempts a where a.id = p_attempt;
  end if;
  v_done := v_attempt.finished_at is not null;
  return jsonb_build_object(
    'id', v_attempt.id, 'kind', v_attempt.kind, 'topic_id', v_attempt.topic_id, 'topic_title', v_attempt.topic_title,
    'deadline', v_attempt.deadline,
    'now', now(), 'questions', v_attempt.questions, 'finished_at', v_attempt.finished_at, 'errors', v_attempt.errors,
    'passed', v_attempt.passed, 'max_errors', v_attempt.max_errors,
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', i.id, 'card', i.card, 'position', i.position, 'image_path', i.image_path, 'text', i.text, 'answer', i.answer,
        'correct', case when v_done then i.correct end,
        'explanation', case when v_done then i.explanation end
      ) order by i.card, i.position), '[]'::jsonb)
      from public.theory_attempt_items i where i.attempt_id = p_attempt)
  );
end;
$$;
alter table public.theory_attempts drop column if exists flagged;
