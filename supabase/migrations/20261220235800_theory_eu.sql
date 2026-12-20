-- EU-stof i teoriens Undervisning (20. dec. 2026, Michael): to kategorier, EU Gods (EUG) og EU Bus (EUB), med fælles
-- emner skrevet én gang (BEK 322, bilag 1: 1.1–3.9). EU-prøverne ligger i Kurser, så EU har ingen prøver her
-- (has_tests = false). Eleven ser EU-lektionerne, når elevens EU-forløb er Gods/Bus (også 3 uger), og kategorien er
-- slået til for eleverne. "Repetition" er ikke et emne.
-- Rollback: supabase/rollback/20261220235800_theory_eu.down.sql

alter table public.theory_categories add column has_tests boolean not null default true;
insert into public.theory_categories (code, name, sort_order, has_tests) values
  ('EUG', 'EU Gods', 10, false),
  ('EUB', 'EU Bus', 11, false);

alter table public.theory_topics drop constraint theory_topics_categories_check;
alter table public.theory_topics add constraint theory_topics_categories_check
  check (cardinality(categories) >= 1 and categories <@ array['C', 'CE', 'D', 'EUG', 'EUB']
    and (categories <@ array['C', 'CE', 'D'] or categories <@ array['EUG', 'EUB']));
alter table public.theory_topics drop constraint theory_topics_number_check;
alter table public.theory_topics add constraint theory_topics_number_check check (number ~ '^[0-9]{1,3}(\.[0-9]{1,3}){0,2}[a-z]?$');
alter table public.theory_lesson_pages drop constraint theory_lesson_pages_categories_check;
alter table public.theory_lesson_pages add constraint theory_lesson_pages_categories_check
  check (categories is null or (cardinality(categories) > 0 and categories <@ array['C', 'CE', 'D', 'EUG', 'EUB']));

-- Kørekortets og EU's numre er hver for sig (begge har fx afsnit 1).
drop index public.theory_topics_number_idx;
create unique index theory_topics_number_idx on public.theory_topics (number, (categories <@ array['EUG', 'EUB'])) where number is not null;

insert into public.theory_topics (number, title, categories)
select v.number, v.title, '{EUG,EUB}'
from (values
  ('1', 'Rationel kørsel på grundlag af sikkerhedsreglerne'),
  ('2', 'Anvendelse af reglerne'),
  ('3', 'Sundhed, trafik- og miljøsikkerhed, service og logistik')
) v(number, title);

insert into public.theory_topics (parent_id, number, title, categories)
select p.id, v.number, v.title, v.categories::text[]
from (values
  ('1', '1.1', 'Kraftoverføringens egenskaber', '{EUG,EUB}'),
  ('1', '1.2', 'Sikkerhedsanordningernes egenskaber', '{EUG,EUB}'),
  ('1', '1.3', 'Optimering af brændstofforbruget', '{EUG,EUB}'),
  ('1', '1.3a', 'Forudse, vurdere og tilpasse sig risici i trafikken', '{EUG,EUB}'),
  ('1', '1.4', 'Lastning under overholdelse af sikkerhedsreglerne', '{EUG}'),
  ('1', '1.5', 'Passagerernes sikkerhed og komfort', '{EUB}'),
  ('1', '1.6', 'Lastning under overholdelse af sikkerhedsreglerne', '{EUB}'),
  ('2', '2.1', 'Vejtransportens sociale kontekst og reglerne', '{EUG,EUB}'),
  ('2', '2.2', 'Reglerne på godstransportområdet', '{EUG}'),
  ('2', '2.3', 'Reglerne for passagerbefordring', '{EUB}'),
  ('3', '3.1', 'Farer i trafikken og arbejdsulykker', '{EUG,EUB}'),
  ('3', '3.2', 'Forebyggelse af kriminalitet og menneskesmugling', '{EUG,EUB}'),
  ('3', '3.3', 'Forebyggelse af fysiske risici', '{EUG,EUB}'),
  ('3', '3.4', 'Fysisk og psykisk egnethed', '{EUG,EUB}'),
  ('3', '3.5', 'Vurdering af nødsituationer', '{EUG,EUB}'),
  ('3', '3.6', 'Optræden, der styrker virksomhedens image', '{EUG,EUB}'),
  ('3', '3.7', 'Vejgodstransportens økonomiske kontekst', '{EUG}'),
  ('3', '3.8', 'Personbefordringens økonomiske kontekst', '{EUB}'),
  ('3', '3.9', 'Passagerer med handicap', '{EUB}')
) v(parent, number, title, categories)
join public.theory_topics p on p.number = v.parent and p.parent_id is null and p.categories <@ array['EUG', 'EUB'];

-- Elevens EU-kategori: elevens EU-forløb (Gods/Bus, også 3 uger), når kategorien vises for eleverne.
create function private.theory_student_eu(p_school uuid)
returns table (student_id uuid, category text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, x.code
  from public.students s
  join public.courses c on c.id = s.eu_course_id
  cross join lateral (select case when c.kind like 'EU_GODS%' then 'EUG' when c.kind like 'EU_BUS%' then 'EUB' end as code) x
  join public.theory_categories tc on tc.code = x.code and tc.published
  where s.school_id = p_school and s.user_id = (select auth.uid()) and s.active;
$$;

-- Elevens EU-lektioner med emnerne (til Undervisning).
create function public.student_theory_eu(p_school uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v record;
begin
  select * into v from private.theory_student_eu(p_school);
  if v.student_id is null then
    return null;
  end if;
  return jsonb_build_object(
    'code', v.category,
    'name', (select name from public.theory_categories where code = v.category),
    'topics', (
      select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'parent_id', t.parent_id, 'number', t.number, 'title', t.title)), '[]'::jsonb)
      from public.theory_topics t where t.categories @> array[v.category]),
    'lessons', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'topic_id', l.topic_id, 'lesson_id', l.id, 'pages', x.pages,
        'read', exists (select 1 from public.theory_lesson_reads r where r.lesson_id = l.id and r.student_id = v.student_id)
      )), '[]'::jsonb)
      from public.theory_lessons l
      join public.theory_topics t on t.id = l.topic_id and t.categories @> array[v.category]
      cross join lateral (select count(*)::int as pages from private.theory_visible_pages(l.id, v.category)) x
      where l.published and x.pages > 0)
  );
end;
$$;

-- Lektionen og fluebenet gælder nu både kørekortets og EU's kategori.
create or replace function public.student_theory_lesson(p_school uuid, p_topic uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_student uuid;
  v_category text;
  v_lesson public.theory_lessons;
  v_topic public.theory_topics;
begin
  select x.student_id, x.category into v_student, v_category
  from (select * from private.theory_student(p_school) union all select * from private.theory_student_eu(p_school)) x
  join public.theory_topics t on t.id = p_topic and t.categories @> array[x.category]
  limit 1;
  select t.* into v_topic from public.theory_topics t where t.id = p_topic;
  select l.* into v_lesson from public.theory_lessons l where l.topic_id = p_topic and l.published;
  if v_student is null or v_lesson.id is null then
    raise exception 'Lektionen findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  return jsonb_build_object(
    'lesson_id', v_lesson.id, 'topic_id', v_topic.id, 'number', v_topic.number, 'title', v_topic.title,
    'read', exists (select 1 from public.theory_lesson_reads r where r.lesson_id = v_lesson.id and r.student_id = v_student),
    'pages', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', p.id, 'heading', p.heading, 'body', p.body, 'image_path', p.image_path, 'video_id', p.video_id)), '[]'::jsonb)
              from private.theory_visible_pages(v_lesson.id, v_category) p));
end;
$$;

create or replace function public.student_theory_lesson_read(p_school uuid, p_lesson uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student uuid;
begin
  select x.student_id into v_student
  from (select * from private.theory_student(p_school) union all select * from private.theory_student_eu(p_school)) x
  join public.theory_lessons l on l.id = p_lesson and l.published
  join public.theory_topics t on t.id = l.topic_id and t.categories @> array[x.category]
  limit 1;
  if v_student is null then
    raise exception 'Lektionen findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  insert into public.theory_lesson_reads (school_id, student_id, lesson_id)
  values (p_school, v_student, p_lesson)
  on conflict (student_id, lesson_id) do nothing;
end;
$$;

-- Klasseprøver kun i kategorier med prøver.
create function private.check_class_test_category()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.theory_categories c where c.code = new.category and c.has_tests) then
    raise exception 'Kategorien har ingen prøver.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger check_category before insert or update of category on public.theory_class_tests
  for each row execute function private.check_class_test_category();

revoke all on function private.theory_student_eu(uuid) from public, anon;
revoke all on function public.student_theory_eu(uuid) from public, anon;
grant execute on function private.theory_student_eu(uuid) to authenticated, service_role;
grant execute on function public.student_theory_eu(uuid) to authenticated;
