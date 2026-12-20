-- Online teoriundervisning hos eleven (trin E12 u2, 20. dec. 2026): eleven ser de udgivne lektioner i sin kategori
-- og læser dem side for side; sider begrænset til andre kategorier vises ikke. En lektion får flueben, når eleven
-- har set den sidste side. Fri rækkefølge. Eleven læser kun via student_theory_lesson*-funktionerne.
-- Rollback: supabase/rollback/20261220180000_theory_lesson_reads.down.sql

create table public.theory_lesson_reads (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  student_id uuid not null,
  lesson_id uuid not null references public.theory_lessons (id) on delete cascade,
  read_at timestamptz not null default now(),
  unique (student_id, lesson_id),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);
create index theory_lesson_reads_school_idx on public.theory_lesson_reads (school_id);

alter table public.theory_lesson_reads enable row level security;
revoke all on public.theory_lesson_reads from anon, authenticated;
grant select on public.theory_lesson_reads to authenticated;
grant all on public.theory_lesson_reads to service_role;
create policy "Personalet ser skolens læste lektioner" on public.theory_lesson_reads
  for select to authenticated using (private.is_staff(school_id));

-- Siderne i en lektion, som eleven i kategorien må se.
create function private.theory_visible_pages(p_lesson uuid, p_category text)
returns setof public.theory_lesson_pages
language sql
stable
security definer
set search_path = ''
as $$
  select p.* from public.theory_lesson_pages p
  where p.lesson_id = p_lesson and (p.categories is null or p.categories @> array[p_category])
  order by p.position, p.created_at;
$$;

-- Emnerne i elevens kategori med udgivet lektion: antal sider for eleven og om den er læst. Null uden adgang.
create function public.student_theory_lessons(p_school uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v record;
begin
  select * into v from private.theory_student(p_school);
  if v.student_id is null then
    return null;
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'topic_id', l.topic_id, 'lesson_id', l.id, 'pages', x.pages,
      'read', exists (select 1 from public.theory_lesson_reads r where r.lesson_id = l.id and r.student_id = v.student_id)
    )), '[]'::jsonb)
    from public.theory_lessons l
    join public.theory_topics t on t.id = l.topic_id and t.categories @> array[v.category]
    cross join lateral (select count(*)::int as pages from private.theory_visible_pages(l.id, v.category)) x
    where l.published and x.pages > 0
  );
end;
$$;

-- Én lektion til eleven: emnet, siderne og om den er læst.
create function public.student_theory_lesson(p_school uuid, p_topic uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v record;
  v_lesson public.theory_lessons;
  v_topic public.theory_topics;
begin
  select * into v from private.theory_student(p_school);
  select t.* into v_topic from public.theory_topics t where t.id = p_topic and t.categories @> array[v.category];
  select l.* into v_lesson from public.theory_lessons l where l.topic_id = p_topic and l.published;
  if v.student_id is null or v_topic.id is null or v_lesson.id is null then
    raise exception 'Lektionen findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  return jsonb_build_object(
    'lesson_id', v_lesson.id, 'topic_id', v_topic.id, 'number', v_topic.number, 'title', v_topic.title,
    'read', exists (select 1 from public.theory_lesson_reads r where r.lesson_id = v_lesson.id and r.student_id = v.student_id),
    'pages', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', p.id, 'heading', p.heading, 'body', p.body, 'image_path', p.image_path, 'video_id', p.video_id)), '[]'::jsonb)
              from private.theory_visible_pages(v_lesson.id, v.category) p));
end;
$$;

-- Eleven har set den sidste side: lektionen får flueben (én gang).
create function public.student_theory_lesson_read(p_school uuid, p_lesson uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v record;
begin
  select * into v from private.theory_student(p_school);
  if v.student_id is null or not exists (
    select 1 from public.theory_lessons l join public.theory_topics t on t.id = l.topic_id
    where l.id = p_lesson and l.published and t.categories @> array[v.category]
  ) then
    raise exception 'Lektionen findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  insert into public.theory_lesson_reads (school_id, student_id, lesson_id)
  values (p_school, v.student_id, p_lesson)
  on conflict (student_id, lesson_id) do nothing;
end;
$$;

revoke all on function private.theory_visible_pages(uuid, text) from public, anon, authenticated;
revoke all on function public.student_theory_lessons(uuid), public.student_theory_lesson(uuid, uuid),
  public.student_theory_lesson_read(uuid, uuid) from public, anon;
grant execute on function public.student_theory_lessons(uuid), public.student_theory_lesson(uuid, uuid),
  public.student_theory_lesson_read(uuid, uuid) to authenticated;
