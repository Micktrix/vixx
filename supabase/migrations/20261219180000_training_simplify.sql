-- Kurser forenklet (19. dec. 2026, aftalt med Michael): kategorien ER kurset.
-- * categories: fliserne (Taxi, BAB, Varebil, Lastbil, Bus, Trailer) med skolens eget billede. Kun admin opretter,
--   retter og skjuler; en kategori med hold kan ikke slettes (fremmednøgle), kun skjules (active = false).
-- * Indholdet bygges direkte i kategorien: kapitler med sider (training_chapters/_pages) og øveprøver med
--   multiple choice (training_tests/_questions). Ingen skabeloner, dage, dokumenter eller quizzer.
-- * training_runs = hold ("Varebil uge 50") i en kategori. Holdet bruger kategoriens indhold direkte (ingen kopi).
--   Øveprøver er låst fra start; underviseren låser op pr. hold (training_unlocks).
-- * Eleven læser og handler kun via student_training*/student_practice_*. Det rigtige svar sendes først ved aflevering.
-- * Opbevaring uændret: 3 år efter færdigmelding fjernes eleven (training_anonymize).
-- Der findes ingen rigtige data i trin 1's tabeller (kun test), så de erstattes.

-- ---------------------------------------------------------------------------
-- Ryd trin 1's opbygning (kategorierne bevares)
-- ---------------------------------------------------------------------------
drop function if exists public.student_training_open(uuid);
drop function if exists public.student_training_chapter(uuid);
drop function if exists public.student_training_chapter_read(uuid);
drop function if exists public.student_practice_start(uuid);
drop function if exists public.student_practice_finish(uuid, jsonb);
drop function if exists public.student_trainings(uuid);
drop function if exists public.training_unlock(uuid, boolean);
drop function if exists public.training_anonymize();
drop function if exists private.student_run_item(uuid);

drop table if exists public.practice_answers, public.practice_attempts, public.training_item_views,
  public.training_participants, public.training_run_items, public.training_runs, public.training_template_items,
  public.training_templates, public.training_chapter_pages, public.training_chapters cascade;
drop function if exists private.guard_training_item();
drop function if exists private.copy_training_items();

-- ---------------------------------------------------------------------------
-- Kategorier: billede og BAB
-- ---------------------------------------------------------------------------
alter table public.categories add column image_path text;

create or replace function private.add_default_categories(p_school uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.categories (school_id, name, sort_order)
  select p_school, v.name, v.n
  from (values ('Taxi', 1), ('BAB', 2), ('Varebil', 3), ('Lastbil', 4), ('Bus', 5), ('Trailer', 6)) v (name, n)
  on conflict (school_id, name) do nothing;
$$;
update public.categories set sort_order = case name
  when 'Taxi' then 1 when 'Varebil' then 3 when 'Lastbil' then 4 when 'Bus' then 5 when 'Trailer' then 6 else sort_order end;
select private.add_default_categories(s.id) from public.schools s;

-- Billeder i kurset ligger i fillageret "materials" under <skole>/kurser/<kategori>/.
create function private.course_image_ok(p_school uuid, p_category uuid, p_path text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_path, '') = '' or left(p_path, length(p_school::text || '/kurser/' || p_category::text || '/'))
         = p_school::text || '/kurser/' || p_category::text || '/';
$$;

create function private.guard_category()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not private.course_image_ok(new.school_id, new.id, new.image_path) then
    raise exception 'Billedet hører ikke til kategorien.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger guard_category before insert or update on public.categories
  for each row execute function private.guard_category();

-- ---------------------------------------------------------------------------
-- Indhold: kapitler og øveprøver i kategorien
-- ---------------------------------------------------------------------------
create table public.training_chapters (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  category_id uuid not null,
  position int not null default 0,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, category_id) references public.categories (school_id, id) on delete cascade
);
create index training_chapters_category_idx on public.training_chapters (category_id, position);

create table public.training_chapter_pages (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  chapter_id uuid not null,
  position int not null default 0,
  heading text not null check (char_length(btrim(heading)) between 1 and 120),
  body text not null default '' check (char_length(body) <= 5000),   -- ren tekst; afsnit adskilt af tomme linjer
  image_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, chapter_id) references public.training_chapters (school_id, id) on delete cascade
);
create index training_chapter_pages_chapter_idx on public.training_chapter_pages (chapter_id, position);

create table public.training_tests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  category_id uuid not null,
  position int not null default 0,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, category_id) references public.categories (school_id, id) on delete cascade
);
create index training_tests_category_idx on public.training_tests (category_id, position);

-- answer_images: ét element pr. svar, '' = intet billede. Et svar skal have tekst eller billede.
create table public.training_questions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  test_id uuid not null,
  position int not null default 0,
  text text not null check (char_length(btrim(text)) between 1 and 300),
  image_path text,
  answers text[] not null check (cardinality(answers) between 2 and 4),
  answer_images text[],
  correct int not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, test_id) references public.training_tests (school_id, id) on delete cascade,
  check (correct between 0 and cardinality(answers) - 1),
  check (answer_images is null or cardinality(answer_images) = cardinality(answers))
);
create index training_questions_test_idx on public.training_questions (test_id, position);

create function private.guard_training_page()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_category uuid := (select c.category_id from public.training_chapters c where c.id = new.chapter_id);
begin
  if not private.course_image_ok(new.school_id, v_category, new.image_path) then
    raise exception 'Billedet hører ikke til kurset.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger guard_training_page before insert or update on public.training_chapter_pages
  for each row execute function private.guard_training_page();

create function private.guard_training_question()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_category uuid := (select t.category_id from public.training_tests t where t.id = new.test_id);
  i int;
begin
  if not private.course_image_ok(new.school_id, v_category, new.image_path) then
    raise exception 'Billedet hører ikke til kurset.' using errcode = 'check_violation';
  end if;
  for i in 1 .. cardinality(new.answers) loop
    if not private.course_image_ok(new.school_id, v_category, new.answer_images[i]) then
      raise exception 'Billedet hører ikke til kurset.' using errcode = 'check_violation';
    end if;
    if btrim(new.answers[i]) = '' and coalesce(new.answer_images[i], '') = '' then
      raise exception 'Hvert svar skal have tekst eller et billede.' using errcode = 'check_violation';
    end if;
  end loop;
  return new;
end;
$$;
create trigger guard_training_question before insert or update on public.training_questions
  for each row execute function private.guard_training_question();

-- ---------------------------------------------------------------------------
-- Hold, deltagere, oplåsning, læsning
-- ---------------------------------------------------------------------------
create table public.training_runs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  category_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  starts_on date not null,
  ends_on date not null,
  finished_at timestamptz,
  finished_by uuid references auth.users (id),
  finished_by_name text,
  created_by uuid default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, category_id) references public.categories (school_id, id),   -- kategori med hold: kun skjul
  check (ends_on >= starts_on)
);
create index training_runs_category_idx on public.training_runs (category_id);
create index training_runs_school_idx on public.training_runs (school_id);

create table public.training_participants (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  run_id uuid not null,
  student_id uuid not null,
  added_by uuid default auth.uid() references auth.users (id),
  added_at timestamptz not null default now(),
  unique (run_id, student_id),
  foreign key (school_id, run_id) references public.training_runs (school_id, id) on delete cascade,
  foreign key (school_id, student_id) references public.students (school_id, id)
);
create index training_participants_student_idx on public.training_participants (student_id);

create table public.training_unlocks (
  school_id uuid not null,
  run_id uuid not null,
  test_id uuid not null,
  unlocked_at timestamptz not null default now(),
  unlocked_by uuid default auth.uid() references auth.users (id),
  unlocked_by_name text,
  primary key (run_id, test_id),
  foreign key (school_id, run_id) references public.training_runs (school_id, id) on delete cascade,
  foreign key (school_id, test_id) references public.training_tests (school_id, id) on delete cascade
);
create index training_unlocks_test_idx on public.training_unlocks (test_id);

create table public.training_chapter_views (
  school_id uuid not null,
  run_id uuid not null,
  chapter_id uuid not null,
  student_id uuid not null,
  first_opened_at timestamptz not null default now(),
  read_at timestamptz,                              -- eleven har nået sidste side
  primary key (run_id, chapter_id, student_id),
  foreign key (school_id, run_id) references public.training_runs (school_id, id) on delete cascade,
  foreign key (school_id, chapter_id) references public.training_chapters (school_id, id) on delete cascade,
  foreign key (school_id, student_id) references public.students (school_id, id)
);
create index training_chapter_views_chapter_idx on public.training_chapter_views (chapter_id);
create index training_chapter_views_student_idx on public.training_chapter_views (student_id);

create table public.practice_attempts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  run_id uuid not null,
  test_id uuid not null,
  student_id uuid,                                  -- tom = anonymiseret (3 år efter færdigmelding)
  score int,
  max_score int,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (school_id, id),
  foreign key (school_id, run_id) references public.training_runs (school_id, id) on delete cascade,
  foreign key (school_id, test_id) references public.training_tests (school_id, id) on delete cascade,
  foreign key (school_id, student_id) references public.students (school_id, id)
);
create index practice_attempts_run_idx on public.practice_attempts (run_id);
create index practice_attempts_test_idx on public.practice_attempts (test_id);
create index practice_attempts_student_idx on public.practice_attempts (student_id);

create table public.practice_answers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  attempt_id uuid not null,
  question_id uuid references public.training_questions (id) on delete set null,
  choice int not null,
  correct boolean not null,
  foreign key (school_id, attempt_id) references public.practice_attempts (school_id, id) on delete cascade,
  unique (attempt_id, question_id)
);
create index practice_answers_question_idx on public.practice_answers (question_id);

create trigger set_updated_at before update on public.training_chapters
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.training_chapter_pages
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.training_tests
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.training_questions
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.training_runs
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.training_chapters enable row level security;
alter table public.training_chapter_pages enable row level security;
alter table public.training_tests enable row level security;
alter table public.training_questions enable row level security;
alter table public.training_runs enable row level security;
alter table public.training_participants enable row level security;
alter table public.training_unlocks enable row level security;
alter table public.training_chapter_views enable row level security;
alter table public.practice_attempts enable row level security;
alter table public.practice_answers enable row level security;

revoke all on public.training_chapters, public.training_chapter_pages, public.training_tests, public.training_questions,
  public.training_runs, public.training_participants, public.training_unlocks, public.training_chapter_views,
  public.practice_attempts, public.practice_answers from anon, authenticated;
grant select, insert, update, delete on public.training_chapters, public.training_chapter_pages, public.training_tests,
  public.training_questions to authenticated;
grant select, insert, delete on public.training_runs, public.training_participants to authenticated;
grant update (name, starts_on, ends_on) on public.training_runs to authenticated;   -- færdigmelding via training_finish
grant select on public.training_unlocks, public.training_chapter_views, public.practice_attempts, public.practice_answers
  to authenticated;
grant all on public.training_chapters, public.training_chapter_pages, public.training_tests, public.training_questions,
  public.training_runs, public.training_participants, public.training_unlocks, public.training_chapter_views,
  public.practice_attempts, public.practice_answers to service_role;

create policy "Personalet ser kapitlerne" on public.training_chapters
  for select to authenticated using (private.is_staff(school_id));
create policy "Personalet skriver kapitler" on public.training_chapters
  for insert to authenticated with check (private.is_staff(school_id));
create policy "Personalet retter kapitler" on public.training_chapters
  for update to authenticated using (private.is_staff(school_id)) with check (private.is_staff(school_id));
create policy "Personalet sletter kapitler" on public.training_chapters
  for delete to authenticated using (private.is_staff(school_id));

create policy "Personalet ser siderne" on public.training_chapter_pages
  for select to authenticated using (private.is_staff(school_id));
create policy "Personalet skriver sider" on public.training_chapter_pages
  for insert to authenticated with check (private.is_staff(school_id));
create policy "Personalet retter sider" on public.training_chapter_pages
  for update to authenticated using (private.is_staff(school_id)) with check (private.is_staff(school_id));
create policy "Personalet sletter sider" on public.training_chapter_pages
  for delete to authenticated using (private.is_staff(school_id));

create policy "Personalet ser øveprøverne" on public.training_tests
  for select to authenticated using (private.is_staff(school_id));
create policy "Personalet opretter øveprøver" on public.training_tests
  for insert to authenticated with check (private.is_staff(school_id));
create policy "Personalet retter øveprøver" on public.training_tests
  for update to authenticated using (private.is_staff(school_id)) with check (private.is_staff(school_id));
create policy "Personalet sletter øveprøver uden forsøg" on public.training_tests
  for delete to authenticated using (
    private.is_staff(school_id) and not exists (select 1 from public.practice_attempts a where a.test_id = training_tests.id));

-- Spørgsmålene (med det rigtige svar) ses kun af personalet.
create policy "Personalet ser spørgsmålene" on public.training_questions
  for select to authenticated using (private.is_staff(school_id));
create policy "Personalet skriver spørgsmål" on public.training_questions
  for insert to authenticated with check (private.is_staff(school_id));
create policy "Personalet retter spørgsmål" on public.training_questions
  for update to authenticated using (private.is_staff(school_id)) with check (private.is_staff(school_id));
create policy "Personalet sletter spørgsmål" on public.training_questions
  for delete to authenticated using (private.is_staff(school_id));

create policy "Personalet ser holdene" on public.training_runs
  for select to authenticated using (private.is_staff(school_id));
create policy "Personalet opretter hold" on public.training_runs
  for insert to authenticated with check (private.is_staff(school_id) and finished_at is null);
create policy "Personalet retter hold" on public.training_runs
  for update to authenticated using (private.is_staff(school_id)) with check (private.is_staff(school_id));
create policy "Personalet sletter hold uden forsøg" on public.training_runs
  for delete to authenticated using (
    private.is_staff(school_id) and not exists (select 1 from public.practice_attempts a where a.run_id = training_runs.id));

create policy "Personalet ser deltagerne" on public.training_participants
  for select to authenticated using (private.is_staff(school_id));
create policy "Personalet tilføjer deltagere" on public.training_participants
  for insert to authenticated with check (private.is_staff(school_id));
create policy "Personalet fjerner deltagere" on public.training_participants
  for delete to authenticated using (private.is_staff(school_id));

-- GDPR: elevernes resultater ses kun af skolens personale (eleven ser sine egne via student_trainings).
create policy "Personalet ser oplåsningerne" on public.training_unlocks
  for select to authenticated using (private.is_staff(school_id));
create policy "Personalet ser, hvem der har læst" on public.training_chapter_views
  for select to authenticated using (private.is_staff(school_id));
create policy "Personalet ser forsøgene" on public.practice_attempts
  for select to authenticated using (private.is_staff(school_id));
create policy "Personalet ser svarene" on public.practice_answers
  for select to authenticated using (private.is_staff(school_id));

create trigger write_audit after insert or update or delete on public.training_chapters
  for each row execute function private.write_audit();
create trigger write_audit after insert or update or delete on public.training_chapter_pages
  for each row execute function private.write_audit();
create trigger write_audit after insert or update or delete on public.training_tests
  for each row execute function private.write_audit();
create trigger write_audit after insert or update or delete on public.training_questions
  for each row execute function private.write_audit();
create trigger write_audit after insert or update or delete on public.training_runs
  for each row execute function private.write_audit();
create trigger write_audit after insert or delete on public.training_participants
  for each row execute function private.write_audit();
create trigger write_audit after insert or delete on public.training_unlocks
  for each row execute function private.write_audit();

-- ---------------------------------------------------------------------------
-- Personalet: lås en øveprøve op for holdet (eller lås den igen). training_finish/_reopen er uændrede.
-- ---------------------------------------------------------------------------
create function public.training_unlock(p_run uuid, p_test uuid, p_open boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.training_runs;
begin
  select r.* into v_run from public.training_runs r where r.id = p_run;
  if v_run.id is null or not private.is_staff(v_run.school_id) then
    raise exception 'Holdet findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.training_tests t where t.id = p_test and t.category_id = v_run.category_id) then
    raise exception 'Øveprøven hører ikke til holdets kursus.' using errcode = 'check_violation';
  end if;
  if v_run.finished_at is not null then
    raise exception 'Holdet er meldt færdigt.' using errcode = 'check_violation';
  end if;
  if p_open then
    insert into public.training_unlocks (school_id, run_id, test_id, unlocked_by_name)
    values (v_run.school_id, p_run, p_test, private.my_name())
    on conflict do nothing;
  else
    delete from public.training_unlocks where run_id = p_run and test_id = p_test;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Eleven
-- ---------------------------------------------------------------------------
-- Elevens adgang til et hold: deltager, aktiv, holdet ikke færdigt og modulet slået til.
create function private.student_run(p_run uuid)
returns table (run_id uuid, school_id uuid, category_id uuid, student_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.school_id, r.category_id, st.id
  from public.training_runs r
  join public.students st on st.school_id = r.school_id and st.user_id = (select auth.uid()) and st.active
  join public.training_participants tp on tp.run_id = r.id and tp.student_id = st.id
  where r.id = p_run and r.finished_at is null
    and coalesce((select m.enabled from public.school_modules m where m.school_id = r.school_id and m.module = 'kurser'), true);
$$;

-- Elevens hold på skolen med kursets kapitler og øveprøver.
create function public.student_trainings(p_school uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'name', r.name,
    'category', c.name,
    'starts_on', r.starts_on,
    'ends_on', r.ends_on,
    'chapters', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', ch.id,
        'title', ch.title,
        'pages', (select count(*) from public.training_chapter_pages pg where pg.chapter_id = ch.id),
        'opened', v.student_id is not null,
        'read', v.read_at is not null
      ) order by ch.position, ch.created_at), '[]'::jsonb)
      from public.training_chapters ch
      left join public.training_chapter_views v on v.run_id = r.id and v.chapter_id = ch.id and v.student_id = st.id
      where ch.category_id = r.category_id
    ),
    'tests', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', t.id,
        'title', t.title,
        'questions', (select count(*) from public.training_questions q where q.test_id = t.id),
        'open', exists (select 1 from public.training_unlocks u where u.run_id = r.id and u.test_id = t.id),
        'attempts', (select count(*) from public.practice_attempts a
                     where a.run_id = r.id and a.test_id = t.id and a.student_id = st.id and a.finished_at is not null),
        'best_score', (select max(a.score) from public.practice_attempts a
                       where a.run_id = r.id and a.test_id = t.id and a.student_id = st.id and a.finished_at is not null),
        'max_score', (select a.max_score from public.practice_attempts a
                      where a.run_id = r.id and a.test_id = t.id and a.student_id = st.id and a.finished_at is not null
                      order by a.score desc, a.finished_at desc limit 1)
      ) order by t.position, t.created_at), '[]'::jsonb)
      from public.training_tests t
      where t.category_id = r.category_id
    )
  ) order by r.starts_on, r.name), '[]'::jsonb)
  from public.students st
  join public.training_participants tp on tp.student_id = st.id
  join public.training_runs r on r.id = tp.run_id and r.finished_at is null
  join public.categories c on c.id = r.category_id
  where st.school_id = p_school and st.user_id = (select auth.uid()) and st.active
    and coalesce((select sm.enabled from public.school_modules sm where sm.school_id = p_school and sm.module = 'kurser'), true);
$$;

-- Læs et kapitel: siderne i rækkefølge. Gemmer, at eleven har åbnet det.
create function public.student_training_chapter(p_run uuid, p_chapter uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_chapter public.training_chapters;
begin
  select * into v from private.student_run(p_run);
  select c.* into v_chapter from public.training_chapters c where c.id = p_chapter and c.category_id = v.category_id;
  if v.run_id is null or v_chapter.id is null then
    raise exception 'Kapitlet findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  insert into public.training_chapter_views (school_id, run_id, chapter_id, student_id)
  values (v.school_id, v.run_id, p_chapter, v.student_id)
  on conflict do nothing;
  return jsonb_build_object(
    'title', v_chapter.title,
    'pages', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', pg.id, 'heading', pg.heading, 'body', pg.body, 'image_path', pg.image_path
              ) order by pg.position, pg.created_at), '[]'::jsonb)
              from public.training_chapter_pages pg where pg.chapter_id = p_chapter));
end;
$$;

-- Eleven har nået sidste side: kapitlet er læst.
create function public.student_training_chapter_read(p_run uuid, p_chapter uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
begin
  select * into v from private.student_run(p_run);
  if v.run_id is null
     or not exists (select 1 from public.training_chapters c where c.id = p_chapter and c.category_id = v.category_id) then
    raise exception 'Kapitlet findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  insert into public.training_chapter_views (school_id, run_id, chapter_id, student_id, read_at)
  values (v.school_id, v.run_id, p_chapter, v.student_id, now())
  on conflict (run_id, chapter_id, student_id) do update
    set read_at = coalesce(public.training_chapter_views.read_at, now());
end;
$$;

-- Start en øveprøve: et nyt forsøg og spørgsmålene uden de rigtige svar.
create function public.student_practice_start(p_run uuid, p_test uuid)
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
  select * into v from private.student_run(p_run);
  if v.run_id is null
     or not exists (select 1 from public.training_tests t where t.id = p_test and t.category_id = v.category_id) then
    raise exception 'Øveprøven findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.training_unlocks u where u.run_id = p_run and u.test_id = p_test) then
    raise exception 'Øveprøven er ikke låst op endnu.' using errcode = 'insufficient_privilege';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id, 'text', q.text, 'answers', to_jsonb(q.answers), 'image_path', q.image_path,
    'answer_images', to_jsonb(q.answer_images)
  ) order by q.position, q.created_at), '[]'::jsonb)
  into v_questions
  from public.training_questions q where q.test_id = p_test;
  if jsonb_array_length(v_questions) = 0 then
    raise exception 'Øveprøven har ingen spørgsmål endnu.' using errcode = 'check_violation';
  end if;
  insert into public.practice_attempts (school_id, run_id, test_id, student_id, max_score)
  values (v.school_id, v.run_id, p_test, v.student_id, jsonb_array_length(v_questions))
  returning id into v_attempt;
  return jsonb_build_object('attempt_id', v_attempt, 'questions', v_questions);
end;
$$;

-- Aflever: p_answers = {"<spørgsmål-id>": <svar 0-3>, ...}. Giver score og gennemgang med de rigtige svar.
create function public.student_practice_finish(p_attempt uuid, p_answers jsonb)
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
  select * into v from private.student_run(v_attempt.run_id);
  if v.run_id is null
     or not exists (select 1 from public.training_unlocks u where u.run_id = v_attempt.run_id and u.test_id = v_attempt.test_id) then
    raise exception 'Øveprøven er ikke åben længere.' using errcode = 'insufficient_privilege';
  end if;

  insert into public.practice_answers (school_id, attempt_id, question_id, choice, correct)
  select v_attempt.school_id, v_attempt.id, q.id, (p_answers ->> q.id::text)::int, (p_answers ->> q.id::text)::int = q.correct
  from public.training_questions q
  where q.test_id = v_attempt.test_id
    and p_answers ? q.id::text
    and jsonb_typeof(p_answers -> q.id::text) = 'number'
    and (p_answers ->> q.id::text)::int between 0 and cardinality(q.answers) - 1;

  select count(*) filter (where a.correct) into v_score from public.practice_answers a where a.attempt_id = v_attempt.id;
  update public.practice_attempts set score = v_score, finished_at = now() where id = v_attempt.id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id, 'text', q.text, 'answers', to_jsonb(q.answers), 'image_path', q.image_path,
    'answer_images', to_jsonb(q.answer_images), 'correct', q.correct, 'my_choice', a.choice
  ) order by q.position, q.created_at), '[]'::jsonb)
  into v_review
  from public.training_questions q
  left join public.practice_answers a on a.attempt_id = v_attempt.id and a.question_id = q.id
  where q.test_id = v_attempt.test_id;

  return jsonb_build_object('score', v_score, 'max_score', v_attempt.max_score, 'review', v_review);
end;
$$;

-- Opbevaring: 3 år efter færdigmelding fjernes eleven fra holdet (scorerne bliver til statistik). Kaldes hver nat.
create function public.training_anonymize()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  update public.practice_attempts a set student_id = null
  from public.training_runs r
  where r.id = a.run_id and r.finished_at < now() - interval '3 years' and a.student_id is not null;
  get diagnostics v_count = row_count;
  delete from public.training_chapter_views v using public.training_runs r
  where r.id = v.run_id and r.finished_at < now() - interval '3 years';
  delete from public.training_participants p using public.training_runs r
  where r.id = p.run_id and r.finished_at < now() - interval '3 years';
  return v_count;
end;
$$;

revoke all on function public.training_unlock(uuid, uuid, boolean), public.student_trainings(uuid),
  public.student_training_chapter(uuid, uuid), public.student_training_chapter_read(uuid, uuid),
  public.student_practice_start(uuid, uuid), public.student_practice_finish(uuid, jsonb), public.training_anonymize()
  from public, anon;
grant execute on function public.training_unlock(uuid, uuid, boolean), public.student_trainings(uuid),
  public.student_training_chapter(uuid, uuid), public.student_training_chapter_read(uuid, uuid),
  public.student_practice_start(uuid, uuid), public.student_practice_finish(uuid, jsonb) to authenticated;
grant execute on function public.training_anonymize() to service_role;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
