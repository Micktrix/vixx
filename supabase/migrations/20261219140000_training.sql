-- Kursusmodul (Prompt B, trin 1, 19. dec. 2026): korte kurser (fx 3 dage) med materiale og øveprøver.
-- Tabellerne hedder training_*, fordi courses er kørekortforløbene. Rulles tilbage med
-- supabase/rollback/20261219140000_training.down.sql.
--
-- * categories: skolens kategorier (Taxi, Varebil, Lastbil, Bus, Trailer). Kun et navn til sortering.
-- * training_templates / _items: kursusskabelon med kapitler, dokumenter (materialer) og øveprøver (quizzer). Kun delt indhold.
-- * training_chapters / _pages: teori skrevet i Vixx som kapitler med sider (overskrift, tekst, evt. billede).
--   Kapitlet bruges direkte (ikke kopieret), så en rettelse ses også i igangværende forløb. Eleven markeres "Læst",
--   når sidste side er nået.
-- * training_runs: et kursusforløb. Forløbet er selv holdet (training_participants), ikke teams.
--   Ved oprettelse kopieres skabelonens indhold til training_run_items; senere ændringer i skabelonen rører det ikke.
-- * Øveprøver er låst fra start; underviseren låser op for hele holdet (training_unlock).
-- * Eleven læser og handler kun via student_training*/student_practice_*. Det rigtige svar sendes først,
--   når forsøget er afsluttet. Live-quizzen (quiz_sessions m.fl.) røres ikke.
-- * Meld færdigt: alle på personalet; fortryd: kun admin. Begge logges.
-- * Opbevaring: 3 år efter færdigmelding fjernes eleven fra forsøg, visninger og deltagerliste (training_anonymize).

-- Kursister kan være i Vixx uden et kørekortforløb.
alter table public.students alter column course_id drop not null;
-- Materialer skal kunne refereres sammen med skolen (som quizzer).
alter table public.materials add constraint materials_school_id_id_key unique (school_id, id);

-- ---------------------------------------------------------------------------
-- Kategorier
-- ---------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, name),
  unique (school_id, id)
);

create function private.add_default_categories(p_school uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.categories (school_id, name, sort_order)
  select p_school, v.name, v.n
  from (values ('Taxi', 1), ('Varebil', 2), ('Lastbil', 3), ('Bus', 4), ('Trailer', 5)) v (name, n)
  on conflict (school_id, name) do nothing;
$$;

create function private.add_school_categories()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.add_default_categories(new.id);
  return null;
end;
$$;
create trigger add_default_categories after insert on public.schools
  for each row execute function private.add_school_categories();

select private.add_default_categories(s.id) from public.schools s;

-- ---------------------------------------------------------------------------
-- Skabeloner
-- ---------------------------------------------------------------------------
create table public.training_templates (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  category_id uuid,
  description text check (char_length(description) <= 1000),
  days int not null default 3 check (days between 1 and 30),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, category_id) references public.categories (school_id, id)
);
create index training_templates_school_idx on public.training_templates (school_id);

-- ---------------------------------------------------------------------------
-- Kapitler (teori skrevet i Vixx)
-- ---------------------------------------------------------------------------
create table public.training_chapters (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  category_id uuid,
  created_by uuid default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, category_id) references public.categories (school_id, id)
);
create index training_chapters_school_idx on public.training_chapters (school_id);

create table public.training_chapter_pages (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  chapter_id uuid not null,
  position int not null default 0,
  heading text not null check (char_length(btrim(heading)) between 1 and 120),
  body text not null default '' check (char_length(body) <= 5000),   -- ren tekst; afsnit adskilt af tomme linjer
  image_path text,                                                    -- billede i fillageret "materials"
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, chapter_id) references public.training_chapters (school_id, id) on delete cascade
);
create index training_chapter_pages_chapter_idx on public.training_chapter_pages (chapter_id);

create table public.training_template_items (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  template_id uuid not null,
  kind text not null check (kind in ('chapter', 'document', 'practice')),
  chapter_id uuid,
  material_id uuid,
  quiz_id uuid,
  position int not null default 0,
  day int check (day between 1 and 30),
  locked boolean not null,                          -- sættes af databasen, hvis det ikke angives: øveprøver låst
  created_at timestamptz not null default now(),
  foreign key (school_id, template_id) references public.training_templates (school_id, id) on delete cascade,
  foreign key (school_id, chapter_id) references public.training_chapters (school_id, id),
  foreign key (school_id, material_id) references public.materials (school_id, id),
  foreign key (school_id, quiz_id) references public.quizzes (school_id, id),
  check (num_nonnulls(chapter_id, material_id, quiz_id) = 1),
  check ((kind = 'chapter') = (chapter_id is not null) and (kind = 'document') = (material_id is not null)
     and (kind = 'practice') = (quiz_id is not null))
);
create index training_template_items_chapter_idx on public.training_template_items (chapter_id);
create index training_template_items_template_idx on public.training_template_items (template_id);
create index training_template_items_material_idx on public.training_template_items (material_id);
create index training_template_items_quiz_idx on public.training_template_items (quiz_id);

-- ---------------------------------------------------------------------------
-- Forløb, indhold, deltagere
-- ---------------------------------------------------------------------------
create table public.training_runs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  template_id uuid not null,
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
  foreign key (school_id, template_id) references public.training_templates (school_id, id),
  check (ends_on >= starts_on)
);
create index training_runs_school_idx on public.training_runs (school_id);
create index training_runs_template_idx on public.training_runs (template_id);

create table public.training_run_items (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  run_id uuid not null,
  kind text not null check (kind in ('chapter', 'document', 'practice')),
  chapter_id uuid,
  material_id uuid,
  quiz_id uuid,
  position int not null default 0,
  day int,
  locked boolean not null,
  unlocked_at timestamptz,
  unlocked_by uuid references auth.users (id),
  unlocked_by_name text,
  unique (school_id, id),
  foreign key (school_id, run_id) references public.training_runs (school_id, id) on delete cascade,
  foreign key (school_id, chapter_id) references public.training_chapters (school_id, id),
  foreign key (school_id, material_id) references public.materials (school_id, id),
  foreign key (school_id, quiz_id) references public.quizzes (school_id, id),
  check (num_nonnulls(chapter_id, material_id, quiz_id) = 1)
);
create index training_run_items_run_idx on public.training_run_items (run_id);
create index training_run_items_chapter_idx on public.training_run_items (chapter_id);
create index training_run_items_material_idx on public.training_run_items (material_id);
create index training_run_items_quiz_idx on public.training_run_items (quiz_id);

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

create table public.training_item_views (
  school_id uuid not null,
  run_item_id uuid not null,
  student_id uuid not null,
  first_opened_at timestamptz not null default now(),
  read_at timestamptz,                              -- kapitler: eleven har nået sidste side
  primary key (run_item_id, student_id),
  foreign key (school_id, run_item_id) references public.training_run_items (school_id, id) on delete cascade,
  foreign key (school_id, student_id) references public.students (school_id, id)
);
create index training_item_views_student_idx on public.training_item_views (student_id);

-- ---------------------------------------------------------------------------
-- Øveprøver (selvtest)
-- ---------------------------------------------------------------------------
create table public.practice_attempts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  run_id uuid not null,
  run_item_id uuid not null,
  student_id uuid,                                  -- tom = anonymiseret (3 år efter færdigmelding)
  quiz_id uuid not null,
  score int,
  max_score int,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (school_id, id),
  foreign key (school_id, run_id) references public.training_runs (school_id, id) on delete cascade,
  foreign key (school_id, run_item_id) references public.training_run_items (school_id, id) on delete cascade,
  foreign key (school_id, student_id) references public.students (school_id, id),
  foreign key (school_id, quiz_id) references public.quizzes (school_id, id)
);
create index practice_attempts_run_idx on public.practice_attempts (run_id);
create index practice_attempts_item_idx on public.practice_attempts (run_item_id);
create index practice_attempts_student_idx on public.practice_attempts (student_id);
create index practice_attempts_quiz_idx on public.practice_attempts (quiz_id);

create table public.practice_answers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  attempt_id uuid not null,
  question_id uuid references public.quiz_questions (id) on delete set null,
  choice int not null,
  correct boolean not null,
  foreign key (school_id, attempt_id) references public.practice_attempts (school_id, id) on delete cascade,
  unique (attempt_id, question_id)
);
create index practice_answers_question_idx on public.practice_answers (question_id);

-- ---------------------------------------------------------------------------
-- Vagter
-- ---------------------------------------------------------------------------
-- Skabelonens indhold: kun delte (i en mappe), klare materialer og delte quizzer fra samme skole. Øveprøver låst fra start.
create function private.guard_training_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.locked is null then
    new.locked := new.kind = 'practice';
  end if;
  if new.kind = 'document' and not exists (
    select 1 from public.materials m
    where m.id = new.material_id and m.school_id = new.school_id and m.folder_id is not null and m.ready
  ) then
    raise exception 'Vælg et dokument fra skolens materialer (ikke "Mine materialer").' using errcode = 'check_violation';
  end if;
  if new.kind = 'practice' and not exists (
    select 1 from public.quizzes q where q.id = new.quiz_id and q.school_id = new.school_id and q.shared
  ) then
    raise exception 'Vælg en quiz, der er delt med de andre lærere.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger guard_training_item before insert or update on public.training_template_items
  for each row execute function private.guard_training_item();

-- Nyt forløb: kopiér skabelonens indhold.
create function private.copy_training_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.training_run_items (school_id, run_id, kind, chapter_id, material_id, quiz_id, position, day, locked)
  select new.school_id, new.id, i.kind, i.chapter_id, i.material_id, i.quiz_id, i.position, i.day, i.locked
  from public.training_template_items i
  where i.template_id = new.template_id
  order by i.position, i.created_at;
  return null;
end;
$$;
create trigger copy_training_items after insert on public.training_runs
  for each row execute function private.copy_training_items();

create trigger set_updated_at before update on public.categories
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.training_templates
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.training_runs
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.training_chapters
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.training_chapter_pages
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.categories enable row level security;
alter table public.training_templates enable row level security;
alter table public.training_chapters enable row level security;
alter table public.training_chapter_pages enable row level security;
alter table public.training_template_items enable row level security;
alter table public.training_runs enable row level security;
alter table public.training_run_items enable row level security;
alter table public.training_participants enable row level security;
alter table public.training_item_views enable row level security;
alter table public.practice_attempts enable row level security;
alter table public.practice_answers enable row level security;

revoke all on public.categories, public.training_templates, public.training_chapters, public.training_chapter_pages,
  public.training_template_items, public.training_runs,
  public.training_run_items, public.training_participants, public.training_item_views, public.practice_attempts,
  public.practice_answers from anon, authenticated;
grant select, insert, update, delete on public.categories, public.training_templates, public.training_chapters,
  public.training_chapter_pages, public.training_template_items to authenticated;
grant select, insert, delete on public.training_runs, public.training_participants to authenticated;
-- Færdigmelding sker kun via training_finish/training_reopen.
grant update (name, starts_on, ends_on) on public.training_runs to authenticated;
grant select on public.training_run_items, public.training_item_views, public.practice_attempts, public.practice_answers
  to authenticated;
grant all on public.categories, public.training_templates, public.training_chapters, public.training_chapter_pages,
  public.training_template_items, public.training_runs,
  public.training_run_items, public.training_participants, public.training_item_views, public.practice_attempts,
  public.practice_answers to service_role;

create policy "Personalet ser kategorierne" on public.categories
  for select to authenticated using (private.is_staff(school_id));
create policy "Admin opretter kategorier" on public.categories
  for insert to authenticated with check (private.is_admin(school_id));
create policy "Admin retter kategorier" on public.categories
  for update to authenticated using (private.is_admin(school_id)) with check (private.is_admin(school_id));
create policy "Admin sletter ubrugte kategorier" on public.categories
  for delete to authenticated using (private.is_admin(school_id));

create policy "Personalet ser skabelonerne" on public.training_templates
  for select to authenticated using (private.is_staff(school_id));
create policy "Personalet opretter skabeloner" on public.training_templates
  for insert to authenticated with check (private.is_staff(school_id));
create policy "Personalet retter skabeloner" on public.training_templates
  for update to authenticated using (private.is_staff(school_id)) with check (private.is_staff(school_id));
create policy "Personalet sletter ubrugte skabeloner" on public.training_templates
  for delete to authenticated using (private.is_staff(school_id));

create policy "Personalet ser kapitlerne" on public.training_chapters
  for select to authenticated using (private.is_staff(school_id));
create policy "Personalet skriver kapitler" on public.training_chapters
  for insert to authenticated with check (private.is_staff(school_id));
create policy "Personalet retter kapitler" on public.training_chapters
  for update to authenticated using (private.is_staff(school_id)) with check (private.is_staff(school_id));
create policy "Personalet sletter ubrugte kapitler" on public.training_chapters
  for delete to authenticated using (private.is_staff(school_id));

create policy "Personalet ser kapitlernes sider" on public.training_chapter_pages
  for select to authenticated using (private.is_staff(school_id));
create policy "Personalet skriver sider" on public.training_chapter_pages
  for insert to authenticated with check (private.is_staff(school_id));
create policy "Personalet retter sider" on public.training_chapter_pages
  for update to authenticated using (private.is_staff(school_id)) with check (private.is_staff(school_id));
create policy "Personalet sletter sider" on public.training_chapter_pages
  for delete to authenticated using (private.is_staff(school_id));

create policy "Personalet ser skabelonernes indhold" on public.training_template_items
  for select to authenticated using (private.is_staff(school_id));
create policy "Personalet tilføjer indhold" on public.training_template_items
  for insert to authenticated with check (private.is_staff(school_id));
create policy "Personalet retter indhold" on public.training_template_items
  for update to authenticated using (private.is_staff(school_id)) with check (private.is_staff(school_id));
create policy "Personalet fjerner indhold" on public.training_template_items
  for delete to authenticated using (private.is_staff(school_id));

create policy "Personalet ser forløbene" on public.training_runs
  for select to authenticated using (private.is_staff(school_id));
create policy "Personalet opretter forløb" on public.training_runs
  for insert to authenticated with check (private.is_staff(school_id) and finished_at is null);
create policy "Personalet retter forløb" on public.training_runs
  for update to authenticated using (private.is_staff(school_id)) with check (private.is_staff(school_id));
create policy "Personalet sletter forløb uden forsøg" on public.training_runs
  for delete to authenticated using (
    private.is_staff(school_id) and not exists (select 1 from public.practice_attempts a where a.run_id = training_runs.id));

create policy "Personalet ser forløbenes indhold" on public.training_run_items
  for select to authenticated using (private.is_staff(school_id));

create policy "Personalet ser deltagerne" on public.training_participants
  for select to authenticated using (private.is_staff(school_id));
create policy "Personalet tilføjer deltagere" on public.training_participants
  for insert to authenticated with check (private.is_staff(school_id));
create policy "Personalet fjerner deltagere" on public.training_participants
  for delete to authenticated using (private.is_staff(school_id));

-- GDPR: elevernes resultater ses kun af skolens personale (eleven ser sine egne via student_training).
create policy "Personalet ser, hvem der har åbnet materialet" on public.training_item_views
  for select to authenticated using (private.is_staff(school_id));
create policy "Personalet ser forsøgene" on public.practice_attempts
  for select to authenticated using (private.is_staff(school_id));
create policy "Personalet ser svarene" on public.practice_answers
  for select to authenticated using (private.is_staff(school_id));

create trigger write_audit after insert or update or delete on public.categories
  for each row execute function private.write_audit();
create trigger write_audit after insert or update or delete on public.training_templates
  for each row execute function private.write_audit();
create trigger write_audit after insert or update or delete on public.training_template_items
  for each row execute function private.write_audit();
create trigger write_audit after insert or update or delete on public.training_chapters
  for each row execute function private.write_audit();
create trigger write_audit after insert or update or delete on public.training_chapter_pages
  for each row execute function private.write_audit();
create trigger write_audit after insert or update or delete on public.training_runs
  for each row execute function private.write_audit();
create trigger write_audit after update on public.training_run_items
  for each row execute function private.write_audit();
create trigger write_audit after insert or delete on public.training_participants
  for each row execute function private.write_audit();

-- ---------------------------------------------------------------------------
-- Personalet: lås op, meld færdigt, fortryd
-- ---------------------------------------------------------------------------
create function private.my_name()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.full_name from public.profiles p where p.id = (select auth.uid())), '');
$$;

-- Lås en øveprøve (eller et dokument) op for hele holdet, eller lås den igen. Forsøg, der er taget, gemmes.
create function public.training_unlock(p_item uuid, p_open boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.training_run_items;
  v_run public.training_runs;
begin
  select i.* into v_item from public.training_run_items i where i.id = p_item;
  if v_item.id is null or not private.is_staff(v_item.school_id) then
    raise exception 'Indholdet findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  select r.* into v_run from public.training_runs r where r.id = v_item.run_id;
  if v_run.finished_at is not null then
    raise exception 'Kurset er meldt færdigt.' using errcode = 'check_violation';
  end if;
  if not v_item.locked then
    raise exception 'Indholdet er ikke låst.' using errcode = 'check_violation';
  end if;
  if p_open then
    update public.training_run_items
    set unlocked_at = now(), unlocked_by = (select auth.uid()), unlocked_by_name = private.my_name()
    where id = p_item and unlocked_at is null;
  else
    update public.training_run_items set unlocked_at = null, unlocked_by = null, unlocked_by_name = null
    where id = p_item;
  end if;
end;
$$;

create function public.training_finish(p_run uuid)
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
    raise exception 'Forløbet findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  if v_run.finished_at is not null then
    raise exception 'Kurset er allerede meldt færdigt.' using errcode = 'check_violation';
  end if;
  update public.training_runs
  set finished_at = now(), finished_by = (select auth.uid()), finished_by_name = private.my_name()
  where id = p_run;
end;
$$;

create function public.training_reopen(p_run uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.training_runs;
begin
  select r.* into v_run from public.training_runs r where r.id = p_run;
  if v_run.id is null or not private.is_admin(v_run.school_id) then
    raise exception 'Kun admin kan fortryde en færdigmelding.' using errcode = 'insufficient_privilege';
  end if;
  if v_run.finished_at is null then
    raise exception 'Kurset er ikke meldt færdigt.' using errcode = 'check_violation';
  end if;
  update public.training_runs set finished_at = null, finished_by = null, finished_by_name = null where id = p_run;
end;
$$;

-- ---------------------------------------------------------------------------
-- Eleven
-- ---------------------------------------------------------------------------
-- Elevens adgang til et stykke indhold: deltager, forløbet ikke færdigt, modulet slået til, og (for at åbne) låst op.
create function private.student_run_item(p_item uuid)
returns table (item_id uuid, school_id uuid, run_id uuid, student_id uuid, kind text, chapter_id uuid, material_id uuid, quiz_id uuid,
               is_open boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, i.school_id, i.run_id, st.id, i.kind, i.chapter_id, i.material_id, i.quiz_id,
         (not i.locked or i.unlocked_at is not null)
  from public.training_run_items i
  join public.training_runs r on r.id = i.run_id and r.finished_at is null
  join public.students st on st.school_id = i.school_id and st.user_id = (select auth.uid()) and st.active
  join public.training_participants tp on tp.run_id = r.id and tp.student_id = st.id
  where i.id = p_item
    and coalesce((select m.enabled from public.school_modules m where m.school_id = i.school_id and m.module = 'kurser'), true);
$$;

-- Elevens kurser på skolen: kun forløb, eleven er med på, og som ikke er meldt færdige.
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
    'starts_on', r.starts_on,
    'ends_on', r.ends_on,
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', i.id,
        'kind', i.kind,
        'title', coalesce(ch.title, m.title, q.title),
        'day', i.day,
        'pages', case when i.kind = 'chapter' then
                   (select count(*) from public.training_chapter_pages pg where pg.chapter_id = i.chapter_id) end,
        'open', not i.locked or i.unlocked_at is not null,
        'opened', exists (select 1 from public.training_item_views v where v.run_item_id = i.id and v.student_id = st.id),
        'read', exists (select 1 from public.training_item_views v
                        where v.run_item_id = i.id and v.student_id = st.id and v.read_at is not null),
        'attempts', (select count(*) from public.practice_attempts a
                     where a.run_item_id = i.id and a.student_id = st.id and a.finished_at is not null),
        'best_score', (select max(a.score) from public.practice_attempts a
                       where a.run_item_id = i.id and a.student_id = st.id and a.finished_at is not null),
        'max_score', (select a.max_score from public.practice_attempts a
                      where a.run_item_id = i.id and a.student_id = st.id and a.finished_at is not null
                      order by a.score desc, a.finished_at desc limit 1)
      ) order by i.position, i.day nulls first), '[]'::jsonb)
      from public.training_run_items i
      left join public.training_chapters ch on ch.id = i.chapter_id
      left join public.materials m on m.id = i.material_id
      left join public.quizzes q on q.id = i.quiz_id
      where i.run_id = r.id
    )
  ) order by r.starts_on, r.name), '[]'::jsonb)
  from public.students st
  join public.training_participants tp on tp.student_id = st.id
  join public.training_runs r on r.id = tp.run_id and r.finished_at is null
  where st.school_id = p_school and st.user_id = (select auth.uid()) and st.active
    and coalesce((select sm.enabled from public.school_modules sm where sm.school_id = p_school and sm.module = 'kurser'), true);
$$;

-- Åbn et dokument: gemmer, at eleven har åbnet det, og giver serveren det, den skal bruge til et tidsbegrænset link.
create function public.student_training_open(p_item uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_mat public.materials;
begin
  select * into v from private.student_run_item(p_item);
  if v.item_id is null or v.kind <> 'document' then
    raise exception 'Dokumentet findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  if not v.is_open then
    raise exception 'Dokumentet er ikke låst op endnu.' using errcode = 'insufficient_privilege';
  end if;
  insert into public.training_item_views (school_id, run_item_id, student_id)
  values (v.school_id, v.item_id, v.student_id)
  on conflict do nothing;
  select m.* into v_mat from public.materials m where m.id = v.material_id;
  return jsonb_build_object(
    'title', v_mat.title, 'kind', v_mat.kind, 'url', v_mat.url,
    'storage_path', v_mat.storage_path, 'file_name', v_mat.file_name, 'mime_type', v_mat.mime_type);
end;
$$;

-- Læs et kapitel: siderne i rækkefølge. Gemmer, at eleven har åbnet det.
create function public.student_training_chapter(p_item uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
begin
  select * into v from private.student_run_item(p_item);
  if v.item_id is null or v.kind <> 'chapter' then
    raise exception 'Kapitlet findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  if not v.is_open then
    raise exception 'Kapitlet er ikke låst op endnu.' using errcode = 'insufficient_privilege';
  end if;
  insert into public.training_item_views (school_id, run_item_id, student_id)
  values (v.school_id, v.item_id, v.student_id)
  on conflict do nothing;
  return jsonb_build_object(
    'title', (select c.title from public.training_chapters c where c.id = v.chapter_id),
    'pages', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', pg.id, 'heading', pg.heading, 'body', pg.body, 'image_path', pg.image_path
              ) order by pg.position, pg.created_at), '[]'::jsonb)
              from public.training_chapter_pages pg where pg.chapter_id = v.chapter_id));
end;
$$;

-- Eleven har nået sidste side: kapitlet er læst.
create function public.student_training_chapter_read(p_item uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
begin
  select * into v from private.student_run_item(p_item);
  if v.item_id is null or v.kind <> 'chapter' or not v.is_open then
    raise exception 'Kapitlet findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  insert into public.training_item_views (school_id, run_item_id, student_id, read_at)
  values (v.school_id, v.item_id, v.student_id, now())
  on conflict (run_item_id, student_id) do update set read_at = coalesce(public.training_item_views.read_at, now());
end;
$$;

-- Start en øveprøve: et nyt forsøg og spørgsmålene uden de rigtige svar.
create function public.student_practice_start(p_item uuid)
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
    'id', q.id, 'text', q.text, 'answers', to_jsonb(q.answers), 'image_path', q.image_path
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
    'id', q.id, 'text', q.text, 'answers', to_jsonb(q.answers), 'image_path', q.image_path,
    'correct', q.correct, 'my_choice', a.choice
  ) order by q.position, q.created_at), '[]'::jsonb)
  into v_review
  from public.quiz_questions q
  left join public.practice_answers a on a.attempt_id = v_attempt.id and a.question_id = q.id
  where q.quiz_id = v_attempt.quiz_id;

  return jsonb_build_object('score', v_score, 'max_score', v_attempt.max_score, 'review', v_review);
end;
$$;

-- ---------------------------------------------------------------------------
-- Opbevaring: 3 år efter færdigmelding fjernes eleven fra forløbet (scorerne bliver til statistik).
-- Kaldes hver nat af serveren.
-- ---------------------------------------------------------------------------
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
  delete from public.training_item_views v using public.training_run_items i, public.training_runs r
  where i.id = v.run_item_id and r.id = i.run_id and r.finished_at < now() - interval '3 years';
  delete from public.training_participants p using public.training_runs r
  where r.id = p.run_id and r.finished_at < now() - interval '3 years';
  return v_count;
end;
$$;

revoke all on function public.training_unlock(uuid, boolean), public.training_finish(uuid), public.training_reopen(uuid),
  public.student_trainings(uuid), public.student_training_open(uuid), public.student_training_chapter(uuid),
  public.student_training_chapter_read(uuid), public.student_practice_start(uuid),
  public.student_practice_finish(uuid, jsonb), public.training_anonymize() from public, anon;
grant execute on function public.training_unlock(uuid, boolean), public.training_finish(uuid), public.training_reopen(uuid),
  public.student_trainings(uuid), public.student_training_open(uuid), public.student_training_chapter(uuid),
  public.student_training_chapter_read(uuid), public.student_practice_start(uuid),
  public.student_practice_finish(uuid, jsonb) to authenticated;
grant execute on function public.training_anonymize() to service_role;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
