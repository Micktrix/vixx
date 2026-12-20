-- Klasseprøve i klassen (trin E12 c2, 20. dec. 2026): en lærer med adgang til Undervisning starter en udgivet
-- klasseprøve; storskærmen viser en kode. Skolens elever (logget ind) går ind med koden og tager prøven i deres eget
-- tempo som en normalprøve (theory_attempts med kind 'class', samme spørgsmål i samme rækkefølge til alle). Læreren
-- starter gennemgangen: ikke afleverede prøver afleveres, og storskærmen viser spørgsmål for spørgsmål med rigtigt svar,
-- forklaring og holdets svarfordeling uden navne. Eleven ser sit eget resultat.
-- Bestået/ikke bestået kun, når prøven har mindst kategoriens antal billeder; ellers kun antal fejl.
-- Rollback: supabase/rollback/20261220230000_theory_class_sessions.down.sql

create table public.theory_class_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  test_id uuid not null references public.theory_class_tests (id) on delete cascade,
  code text not null check (code ~ '^[0-9]{6}$'),
  status text not null default 'open' check (status in ('open', 'review', 'closed')),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  review_at timestamptz,
  closed_at timestamptz
);
create unique index theory_class_sessions_code_idx on public.theory_class_sessions (code) where status <> 'closed';
create index theory_class_sessions_school_idx on public.theory_class_sessions (school_id, created_at desc);

alter table public.theory_class_sessions enable row level security;
revoke all on public.theory_class_sessions from anon, authenticated;
grant select on public.theory_class_sessions to authenticated;
grant all on public.theory_class_sessions to service_role;
create policy "Personalet ser skolens klasseprøverunder" on public.theory_class_sessions
  for select to authenticated using (private.is_staff(school_id));
create trigger write_audit after insert or update or delete on public.theory_class_sessions
  for each row execute function private.write_audit();

alter table public.theory_attempts drop constraint theory_attempts_kind_check;
alter table public.theory_attempts add constraint theory_attempts_kind_check check (kind in ('normal', 'topic', 'class'));
alter table public.theory_attempts add column session_id uuid references public.theory_class_sessions (id) on delete set null;
create unique index theory_attempts_session_student_idx on public.theory_attempts (session_id, student_id) where session_id is not null;

-- Klasseprøven tæller bestået som normalprøven, når den har en grænse.
create or replace function private.theory_finish(p_attempt uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.theory_attempts a
  set finished_at = now(),
      errors = e.errors,
      passed = case when a.kind in ('normal', 'class') and a.max_errors is not null then e.errors <= a.max_errors end
  from (select count(*) filter (where i.answer is distinct from i.correct)::int as errors
        from public.theory_attempt_items i where i.attempt_id = p_attempt) e
  where a.id = p_attempt and a.finished_at is null;
$$;

-- Udgivne klasseprøver i kategorier, der vises for eleverne, med skolens åbne runder.
create function public.staff_theory_class_tests(p_school uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.theory_staff_ok(p_school) then
    raise exception 'Du har ikke adgang.' using errcode = 'insufficient_privilege';
  end if;
  return jsonb_build_object(
    'tests', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', t.id, 'title', t.title, 'category', t.category, 'category_name', c.name,
        'cards', (select count(*) from public.theory_class_test_cards k where k.test_id = t.id)
      ) order by c.sort_order, t.created_at), '[]'::jsonb)
      from public.theory_class_tests t join public.theory_categories c on c.code = t.category
      where t.published and c.published),
    'open', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', t.title, 'code', s.code, 'status', s.status,
        'created_at', s.created_at) order by s.created_at desc), '[]'::jsonb)
      from public.theory_class_sessions s join public.theory_class_tests t on t.id = s.test_id
      where s.school_id = p_school and s.status <> 'closed' and s.created_at > now() - interval '1 day')
  );
end;
$$;

create function public.staff_theory_class_start(p_school uuid, p_test uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_code text;
begin
  if not private.theory_staff_ok(p_school) then
    raise exception 'Du har ikke adgang.' using errcode = 'insufficient_privilege';
  end if;
  if not exists (
    select 1 from public.theory_class_tests t join public.theory_categories c on c.code = t.category
    where t.id = p_test and t.published and c.published
      and exists (select 1 from public.theory_class_test_cards k where k.test_id = t.id)
  ) then
    raise exception 'Prøven findes ikke.' using errcode = 'no_data_found';
  end if;
  loop
    v_code := lpad(floor(random() * 1000000)::int::text, 6, '0');
    begin
      insert into public.theory_class_sessions (school_id, test_id, code) values (p_school, p_test, v_code) returning id into v_id;
      exit;
    exception when unique_violation then
      -- prøv en ny kode
    end;
  end loop;
  return v_id;
end;
$$;

-- Runden på storskærmen. Under prøven kun antal; i gennemgangen kortene med svarfordelingen (uden navne).
create function public.staff_theory_class_session(p_school uuid, p_session uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_session public.theory_class_sessions;
  v_test public.theory_class_tests;
begin
  if not private.theory_staff_ok(p_school) then
    raise exception 'Du har ikke adgang.' using errcode = 'insufficient_privilege';
  end if;
  select * into v_session from public.theory_class_sessions where id = p_session and school_id = p_school;
  if v_session.id is null then
    raise exception 'Runden findes ikke.' using errcode = 'no_data_found';
  end if;
  select * into v_test from public.theory_class_tests where id = v_session.test_id;
  return jsonb_build_object(
    'id', v_session.id, 'code', v_session.code, 'status', v_session.status, 'title', v_test.title,
    'category', v_test.category,
    'joined', (select count(*) from public.theory_attempts a where a.session_id = p_session),
    'finished', (select count(*) from public.theory_attempts a where a.session_id = p_session and a.finished_at is not null),
    'passed', (select count(*) from public.theory_attempts a where a.session_id = p_session and a.passed),
    'has_limit', (select bool_or(a.max_errors is not null) from public.theory_attempts a where a.session_id = p_session),
    'cards', case when v_session.status = 'open' then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object('card', k.card, 'image_path', k.image_path, 'statements', k.statements)
        order by k.card), '[]'::jsonb)
      from (
        select i.card, max(i.image_path) as image_path,
          jsonb_agg(jsonb_build_object(
            'position', i.position, 'text', i.text, 'correct', i.correct, 'explanation', i.explanation,
            'yes', i.yes, 'no', i.no, 'blank', i.blank) order by i.position) as statements
        from (
          select x.card, x.position, max(x.image_path) as image_path, max(x.text) as text, bool_and(x.correct) as correct,
            max(x.explanation) as explanation,
            count(*) filter (where x.answer) as yes, count(*) filter (where x.answer = false) as no,
            count(*) filter (where x.answer is null) as blank
          from public.theory_attempt_items x join public.theory_attempts a on a.id = x.attempt_id
          where a.session_id = p_session
          group by x.card, x.position
        ) i
        group by i.card
      ) k) end
  );
end;
$$;

-- Start gennemgangen: ikke afleverede prøver afleveres. Afslut: koden virker ikke længere.
create function public.staff_theory_class_status(p_school uuid, p_session uuid, p_status text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_session public.theory_class_sessions;
  a record;
begin
  if not private.theory_staff_ok(p_school) then
    raise exception 'Du har ikke adgang.' using errcode = 'insufficient_privilege';
  end if;
  select * into v_session from public.theory_class_sessions where id = p_session and school_id = p_school;
  if v_session.id is null then
    raise exception 'Runden findes ikke.' using errcode = 'no_data_found';
  end if;
  if p_status = 'review' and v_session.status = 'open' then
    for a in select id from public.theory_attempts where session_id = p_session and finished_at is null loop
      perform private.theory_finish(a.id);
    end loop;
    update public.theory_class_sessions set status = 'review', review_at = now() where id = p_session;
  elsif p_status = 'closed' and v_session.status <> 'closed' then
    for a in select id from public.theory_attempts where session_id = p_session and finished_at is null loop
      perform private.theory_finish(a.id);
    end loop;
    update public.theory_class_sessions set status = 'closed', closed_at = now() where id = p_session;
  elsif p_status not in ('review', 'closed') then
    raise exception 'Ugyldig status.' using errcode = 'check_violation';
  end if;
end;
$$;

-- Eleven går ind med koden. Har eleven allerede en prøve i runden, fås den igen.
create function public.student_theory_class_join(p_school uuid, p_code text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student uuid := private.my_student(p_school);
  v_session public.theory_class_sessions;
  v_test public.theory_class_tests;
  v_cat public.theory_categories;
  v_attempt uuid;
  v_cards int;
begin
  if v_student is null then
    raise exception 'Du har ikke adgang.' using errcode = 'insufficient_privilege';
  end if;
  select * into v_session from public.theory_class_sessions
  where code = btrim(p_code) and school_id = p_school and status <> 'closed';
  if v_session.id is null then
    raise exception 'Koden passer ikke til en klasseprøve.' using errcode = 'no_data_found';
  end if;
  select id into v_attempt from public.theory_attempts where session_id = v_session.id and student_id = v_student;
  if v_attempt is not null then
    return v_attempt;
  end if;
  if v_session.status <> 'open' then
    raise exception 'Klassen er gået i gang med gennemgangen.' using errcode = 'check_violation';
  end if;
  select * into v_test from public.theory_class_tests where id = v_session.test_id;
  select * into v_cat from public.theory_categories where code = v_test.category;
  select count(*) into v_cards from public.theory_class_test_cards where test_id = v_test.id;

  insert into public.theory_attempts (school_id, student_id, category, kind, topic_title, max_errors, deadline, session_id)
  values (
    p_school, v_student, v_test.category, 'class', v_test.title,
    case when v_cards >= v_cat.test_images then v_cat.max_errors end,
    case when v_cat.time_minutes is not null then now() + make_interval(mins => v_cat.time_minutes) end,
    v_session.id
  )
  returning id into v_attempt;

  insert into public.theory_attempt_items (attempt_id, card, position, image_path, statement_id, topic_id, text, correct, explanation)
  select v_attempt, k.card, i.position, img.storage_path, s.id, s.topic_id, s.text, s.correct, s.explanation
  from (select c.id, c.image_id, row_number() over (order by c.position, c.created_at)::int as card
        from public.theory_class_test_cards c where c.test_id = v_test.id) k
  join (select i.card_id, i.statement_id, row_number() over (partition by i.card_id order by i.position, i.id)::int as position
        from public.theory_class_test_items i) i on i.card_id = k.id
  join public.theory_statements s on s.id = i.statement_id
  left join public.theory_images img on img.id = k.image_id;

  update public.theory_attempts set questions = (select count(*) from public.theory_attempt_items where attempt_id = v_attempt)
  where id = v_attempt;
  return v_attempt;
end;
$$;

revoke all on function public.staff_theory_class_tests(uuid), public.staff_theory_class_start(uuid, uuid),
  public.staff_theory_class_session(uuid, uuid), public.staff_theory_class_status(uuid, uuid, text),
  public.student_theory_class_join(uuid, text) from public, anon;
grant execute on function public.staff_theory_class_tests(uuid), public.staff_theory_class_start(uuid, uuid),
  public.staff_theory_class_session(uuid, uuid), public.staff_theory_class_status(uuid, uuid, text),
  public.student_theory_class_join(uuid, text) to authenticated, service_role;
