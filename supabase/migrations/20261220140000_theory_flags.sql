-- Teoriprøven (trin E12b, 20. dec. 2026): eleven kan markere spørgsmål (billeder) med et flag undervejs og se dem
-- i oversigten før aflevering. Flagene er kun elevens egen hjælp og betyder intet for resultatet.

alter table public.theory_attempts add column flagged int[] not null default '{}';

-- Sæt eller fjern flaget på et kort i en prøve, der ikke er afleveret.
create function public.student_theory_flag(p_school uuid, p_attempt uuid, p_card int, p_flag boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student uuid := private.my_student(p_school);
begin
  if not exists (select 1 from public.theory_attempts a where a.id = p_attempt and a.student_id = v_student) then
    raise exception 'Prøven findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  update public.theory_attempts a
  set flagged = case when p_flag then array(select distinct unnest(a.flagged || p_card) order by 1)
                     else array_remove(a.flagged, p_card) end
  where a.id = p_attempt and a.finished_at is null;
  if not found then
    raise exception 'Prøven er afleveret.' using errcode = 'check_violation';
  end if;
end;
$$;
revoke all on function public.student_theory_flag(uuid, uuid, int, boolean) from public, anon;
grant execute on function public.student_theory_flag(uuid, uuid, int, boolean) to authenticated;

-- Elevens egen prøve. Før aflevering uden svar og forklaring; er tiden gået, afleveres den først.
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
    'passed', v_attempt.passed, 'max_errors', v_attempt.max_errors, 'flagged', to_jsonb(v_attempt.flagged),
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
