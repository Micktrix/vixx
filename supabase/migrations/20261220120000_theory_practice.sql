-- Elevens teoriprøver (trin E12b, 20. dec. 2026): normalprøve og emneprøve, der trækkes tilfældigt fra teoribanken.
-- Rulles tilbage med supabase/rollback/20261220120000_theory_practice.down.sql.
--
-- * Adgang: aktive elever, hvis kørekortforløb er C, CE eller D, når kategorien er sat til "Vises for eleverne"
--   (theory_categories.published). Skolernes tilvalg kommer i et senere trin.
-- * Normalprøve: kategoriens opbygning (antal billeder, påstande pr. billede, tid, max fejl). Emneprøve: højst 10
--   billeder fra emnet og dets underemner, uden tid og uden bestået/ikke bestået.
-- * Et "kort" er et billede med 2–4 påstande (efter kategorien) eller en påstand uden billede.
-- * Prøven gemmes som en kopi (tekst, svar, forklaring, billede), så en senere rettelse i banken ikke ændrer en
--   afleveret prøve. Det rigtige svar og forklaringen sendes først, når prøven er afleveret.
-- * Eleven handler kun via student_theory*-funktionerne. Skolens personale kan læse forsøgene (til underviserens
--   resultater i et senere trin).

create table public.theory_attempts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  student_id uuid not null,
  category text not null references public.theory_categories (code),
  kind text not null check (kind in ('normal', 'topic')),
  topic_id uuid references public.theory_topics (id) on delete set null,
  topic_title text,
  max_errors int,
  deadline timestamptz,
  questions int not null default 0,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  errors int,
  passed boolean,
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);
create index theory_attempts_student_idx on public.theory_attempts (student_id, started_at desc);
create index theory_attempts_school_idx on public.theory_attempts (school_id);

create table public.theory_attempt_items (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.theory_attempts (id) on delete cascade,
  card int not null,
  position int not null,
  image_path text,
  statement_id uuid references public.theory_statements (id) on delete set null,
  topic_id uuid references public.theory_topics (id) on delete set null,
  text text not null,
  correct boolean not null,
  explanation text,
  answer boolean,
  unique (attempt_id, card, position)
);
create index theory_attempt_items_attempt_idx on public.theory_attempt_items (attempt_id);
create index theory_attempt_items_statement_idx on public.theory_attempt_items (statement_id);
create index theory_attempt_items_topic_idx on public.theory_attempt_items (topic_id);

alter table public.theory_attempts enable row level security;
alter table public.theory_attempt_items enable row level security;
revoke all on public.theory_attempts, public.theory_attempt_items from anon, authenticated;
grant select on public.theory_attempts, public.theory_attempt_items to authenticated;
grant all on public.theory_attempts, public.theory_attempt_items to service_role;

create policy "Personalet ser skolens teoriprøver" on public.theory_attempts
  for select to authenticated using (private.is_staff(school_id));
create policy "Personalet ser svarene i skolens teoriprøver" on public.theory_attempt_items
  for select to authenticated using (
    exists (select 1 from public.theory_attempts a where a.id = attempt_id and private.is_staff(a.school_id))
  );

-- ---------------------------------------------------------------------------
-- Elevens funktioner
-- ---------------------------------------------------------------------------

-- Den indloggede elev på skolen og den teorikategori, eleven har adgang til (eller ingen rækker).
create function private.theory_student(p_school uuid)
returns table (student_id uuid, category text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, c.category_code
  from public.students s
  join public.courses c on c.id = s.course_id
  join public.theory_categories tc on tc.code = c.category_code and tc.published
  where s.school_id = p_school and s.user_id = (select auth.uid()) and s.active;
$$;

-- Emnerne i kategorien (eller ét emne med dets underemner).
create function private.theory_topic_set(p_category text, p_topic uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.id from public.theory_topics t
  where t.categories @> array[p_category]
    and (p_topic is null or t.id = p_topic or t.parent_id = p_topic);
$$;

-- Kategorien, emnerne med antal spørgsmål og elevens seneste prøver. Null uden adgang.
create function public.student_theory(p_school uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v record;
  v_cat public.theory_categories;
begin
  select * into v from private.theory_student(p_school);
  if v.student_id is null then
    return null;
  end if;
  select * into v_cat from public.theory_categories where code = v.category;
  return jsonb_build_object(
    'category', jsonb_build_object(
      'code', v_cat.code, 'name', v_cat.name, 'test_images', v_cat.test_images, 'statements_min', v_cat.statements_min,
      'statements_max', v_cat.statements_max, 'time_minutes', v_cat.time_minutes, 'max_errors', v_cat.max_errors),
    'topics', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', t.id, 'parent_id', t.parent_id, 'number', t.number, 'title', t.title,
        'questions', (select count(*) from public.theory_statements s where s.topic_id = t.id and s.active)
      )), '[]'::jsonb)
      from public.theory_topics t where t.categories @> array[v.category]),
    'attempts', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', a.id, 'kind', a.kind, 'topic_title', a.topic_title, 'started_at', a.started_at,
        'finished_at', a.finished_at, 'questions', a.questions, 'errors', a.errors, 'passed', a.passed
      ) order by a.started_at desc), '[]'::jsonb)
      from (select * from public.theory_attempts a where a.student_id = v.student_id and a.category = v.category
            order by a.started_at desc limit 20) a),
    'weak', (
      select coalesce(jsonb_agg(jsonb_build_object('topic_id', w.topic_id, 'title', w.title, 'number', w.number,
        'answered', w.answered, 'wrong', w.wrong) order by w.wrong::numeric / w.answered desc), '[]'::jsonb)
      from (
        select i.topic_id, t.title, t.number, count(*) as answered, count(*) filter (where i.answer is distinct from i.correct) as wrong
        from public.theory_attempt_items i
        join public.theory_attempts a on a.id = i.attempt_id
        join public.theory_topics t on t.id = i.topic_id
        where a.student_id = v.student_id and a.finished_at is not null
        group by i.topic_id, t.title, t.number
        having count(*) filter (where i.answer is distinct from i.correct) > 0
      ) w)
  );
end;
$$;

-- Start en ny prøve: normalprøve (p_topic null) eller emneprøve. Billeder og påstande trækkes tilfældigt.
create function public.student_theory_start(p_school uuid, p_topic uuid default null)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v record;
  v_cat public.theory_categories;
  v_attempt uuid;
  v_title text;
  v_card int := 0;
  v_count int;
  c record;
begin
  select * into v from private.theory_student(p_school);
  if v.student_id is null then
    raise exception 'Du har ikke adgang til teori.' using errcode = 'insufficient_privilege';
  end if;
  select * into v_cat from public.theory_categories where code = v.category;
  if p_topic is not null then
    select coalesce(t.number || ' ', '') || t.title into v_title
    from public.theory_topics t where t.id = p_topic and t.categories @> array[v.category];
    if v_title is null then
      raise exception 'Emnet findes ikke.' using errcode = 'no_data_found';
    end if;
  end if;

  insert into public.theory_attempts (school_id, student_id, category, kind, topic_id, topic_title, max_errors, deadline)
  values (
    p_school, v.student_id, v.category,
    case when p_topic is null then 'normal' else 'topic' end,
    p_topic, v_title,
    case when p_topic is null then v_cat.max_errors end,
    case when p_topic is null and v_cat.time_minutes is not null then now() + make_interval(mins => v_cat.time_minutes) end
  )
  returning id into v_attempt;

  for c in
    select x.image_id, x.image_path, x.statement_id from (
      select i.id as image_id, i.storage_path as image_path, null::uuid as statement_id
      from public.theory_images i
      where i.active and i.topic_id in (select private.theory_topic_set(v.category, p_topic))
        and exists (select 1 from public.theory_statements s where s.image_id = i.id and s.active)
      union all
      select null, null, s.id
      from public.theory_statements s
      where s.active and s.image_id is null and s.topic_id in (select private.theory_topic_set(v.category, p_topic))
    ) x
    order by random()
    limit case when p_topic is null then v_cat.test_images else 10 end
  loop
    v_card := v_card + 1;
    if c.image_id is not null then
      v_count := v_cat.statements_min + floor(random() * (v_cat.statements_max - v_cat.statements_min + 1))::int;
      insert into public.theory_attempt_items (attempt_id, card, position, image_path, statement_id, topic_id, text, correct, explanation)
      select v_attempt, v_card, row_number() over (), c.image_path, s.id, s.topic_id, s.text, s.correct, s.explanation
      from (select * from public.theory_statements s where s.image_id = c.image_id and s.active order by random() limit v_count) s;
    else
      insert into public.theory_attempt_items (attempt_id, card, position, statement_id, topic_id, text, correct, explanation)
      select v_attempt, v_card, 1, s.id, s.topic_id, s.text, s.correct, s.explanation
      from public.theory_statements s where s.id = c.statement_id;
    end if;
  end loop;

  if v_card = 0 then
    raise exception 'Der er ingen spørgsmål her endnu.' using errcode = 'no_data_found';
  end if;
  update public.theory_attempts set questions = (select count(*) from public.theory_attempt_items where attempt_id = v_attempt)
  where id = v_attempt;
  return v_attempt;
end;
$$;

-- Aflever: ubesvarede tæller som fejl. Normalprøven er bestået ved højst max fejl.
create function private.theory_finish(p_attempt uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.theory_attempts a
  set finished_at = now(),
      errors = e.errors,
      passed = case when a.kind = 'normal' then e.errors <= a.max_errors end
  from (select count(*) filter (where i.answer is distinct from i.correct)::int as errors
        from public.theory_attempt_items i where i.attempt_id = p_attempt) e
  where a.id = p_attempt and a.finished_at is null;
$$;

-- Elevens egen prøve. Før aflevering uden svar og forklaring; er tiden gået, afleveres den først.
create function public.student_theory_attempt(p_school uuid, p_attempt uuid)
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

-- Svar ja/nej (eller null for at fortryde) på en påstand i en prøve, der ikke er afleveret og stadig har tid.
create function public.student_theory_answer(p_school uuid, p_item uuid, p_answer boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student uuid := private.my_student(p_school);
  v_attempt public.theory_attempts;
begin
  select a.* into v_attempt
  from public.theory_attempt_items i join public.theory_attempts a on a.id = i.attempt_id
  where i.id = p_item and a.student_id = v_student;
  if v_attempt.id is null then
    raise exception 'Spørgsmålet findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  if v_attempt.finished_at is not null or (v_attempt.deadline is not null and now() > v_attempt.deadline + interval '10 seconds') then
    raise exception 'Prøven er afleveret.' using errcode = 'check_violation';
  end if;
  update public.theory_attempt_items set answer = p_answer where id = p_item;
end;
$$;

create function public.student_theory_finish(p_school uuid, p_attempt uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.theory_attempts a where a.id = p_attempt and a.student_id = private.my_student(p_school)) then
    raise exception 'Prøven findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  perform private.theory_finish(p_attempt);
end;
$$;

revoke all on function public.student_theory(uuid), public.student_theory_start(uuid, uuid),
  public.student_theory_attempt(uuid, uuid), public.student_theory_answer(uuid, uuid, boolean),
  public.student_theory_finish(uuid, uuid) from public, anon;
grant execute on function public.student_theory(uuid), public.student_theory_start(uuid, uuid),
  public.student_theory_attempt(uuid, uuid), public.student_theory_answer(uuid, uuid, boolean),
  public.student_theory_finish(uuid, uuid) to authenticated, service_role;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
