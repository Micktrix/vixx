-- Kursusmodul trin 3 (19. dec. 2026): selvtesten sender også svarbillederne (quiz_questions.answer_images, ét pr. svar,
-- '' = intet billede), så øveprøver med billedsvar virker for eleven. Ellers uændret.

-- Start en øveprøve: et nyt forsøg og spørgsmålene uden de rigtige svar.
create or replace function public.student_practice_start(p_item uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_attempt uuid;
  v_questions jsonb;
begin
  select * into v from private.student_run_item(p_item);
  if v.item_id is null or v.kind <> 'practice' then
    raise exception 'Øveprøven findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  if not v.is_open then
    raise exception 'Øveprøven er ikke låst op endnu.' using errcode = 'insufficient_privilege';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id, 'text', q.text, 'answers', to_jsonb(q.answers), 'image_path', q.image_path, 'answer_images', to_jsonb(q.answer_images)
  ) order by q.position, q.created_at), '[]'::jsonb)
  into v_questions
  from public.quiz_questions q where q.quiz_id = v.quiz_id;
  if jsonb_array_length(v_questions) = 0 then
    raise exception 'Øveprøven har ingen spørgsmål endnu.' using errcode = 'check_violation';
  end if;
  insert into public.practice_attempts (school_id, run_id, run_item_id, student_id, quiz_id, max_score)
  values (v.school_id, v.run_id, v.item_id, v.student_id, v.quiz_id, jsonb_array_length(v_questions))
  returning id into v_attempt;
  return jsonb_build_object('attempt_id', v_attempt, 'questions', v_questions);
end;
$$;

-- Aflever: p_answers = {"<spørgsmål-id>": <svar 0-3>, ...}. Giver score og gennemgang med de rigtige svar.
create or replace function public.student_practice_finish(p_attempt uuid, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.practice_attempts;
  v record;
  v_score int;
  v_review jsonb;
begin
  select a.* into v_attempt from public.practice_attempts a
  join public.students st on st.id = a.student_id and st.user_id = (select auth.uid())
  where a.id = p_attempt;
  if v_attempt.id is null then
    raise exception 'Forsøget findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  if v_attempt.finished_at is not null then
    raise exception 'Forsøget er allerede afleveret.' using errcode = 'check_violation';
  end if;
  select * into v from private.student_run_item(v_attempt.run_item_id);
  if v.item_id is null or not v.is_open then
    raise exception 'Øveprøven er ikke åben længere.' using errcode = 'insufficient_privilege';
  end if;

  insert into public.practice_answers (school_id, attempt_id, question_id, choice, correct)
  select v_attempt.school_id, v_attempt.id, q.id, (p_answers ->> q.id::text)::int, (p_answers ->> q.id::text)::int = q.correct
  from public.quiz_questions q
  where q.quiz_id = v_attempt.quiz_id
    and p_answers ? q.id::text
    and jsonb_typeof(p_answers -> q.id::text) = 'number'
    and (p_answers ->> q.id::text)::int between 0 and cardinality(q.answers) - 1;

  select count(*) filter (where a.correct) into v_score from public.practice_answers a where a.attempt_id = v_attempt.id;
  update public.practice_attempts set score = v_score, finished_at = now() where id = v_attempt.id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id, 'text', q.text, 'answers', to_jsonb(q.answers), 'image_path', q.image_path, 'answer_images', to_jsonb(q.answer_images),
    'correct', q.correct, 'my_choice', a.choice
  ) order by q.position, q.created_at), '[]'::jsonb)
  into v_review
  from public.quiz_questions q
  left join public.practice_answers a on a.attempt_id = v_attempt.id and a.question_id = q.id
  where q.quiz_id = v_attempt.quiz_id;

  return jsonb_build_object('score', v_score, 'max_score', v_attempt.max_score, 'review', v_review);
end;
$$;
