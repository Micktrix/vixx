-- Online teoriundervisning i klassen (trin E12 u3, 20. dec. 2026): skolens personale med adgang til Undervisning kan
-- åbne de udgivne lektioner i de kategorier, der vises for eleverne, og vise dem side for side på storskærmen.
-- Ingen elevdata. Tilvalg pr. skole kommer i trin (e).
-- Rollback: supabase/rollback/20261220200000_theory_lessons_staff.down.sql

create function private.theory_staff_ok(p_school uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff(p_school) and coalesce(public.area_allowed(p_school, 'undervisning'), false);
$$;

-- Kategorierne med udgivne lektioner: emnerne og antal sider pr. kategori.
create function public.staff_theory_lessons(p_school uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.theory_staff_ok(p_school) then
    raise exception 'Ingen adgang.' using errcode = 'insufficient_privilege';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'code', c.code, 'name', c.name,
      'lessons', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'topic_id', t.id, 'parent_id', t.parent_id, 'number', t.number, 'title', t.title, 'pages', x.pages)), '[]'::jsonb)
        from public.theory_lessons l
        join public.theory_topics t on t.id = l.topic_id and t.categories @> array[c.code]
        cross join lateral (select count(*)::int as pages from private.theory_visible_pages(l.id, c.code)) x
        where l.published and x.pages > 0)
    ) order by c.sort_order), '[]'::jsonb)
    from public.theory_categories c where c.published
  );
end;
$$;

-- Én lektion i en kategori til storskærmen.
create function public.staff_theory_lesson(p_school uuid, p_topic uuid, p_category text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_lesson public.theory_lessons;
  v_topic public.theory_topics;
begin
  if not private.theory_staff_ok(p_school)
     or not exists (select 1 from public.theory_categories c where c.code = p_category and c.published) then
    raise exception 'Ingen adgang.' using errcode = 'insufficient_privilege';
  end if;
  select t.* into v_topic from public.theory_topics t where t.id = p_topic and t.categories @> array[p_category];
  select l.* into v_lesson from public.theory_lessons l where l.topic_id = p_topic and l.published;
  if v_topic.id is null or v_lesson.id is null then
    raise exception 'Lektionen findes ikke.' using errcode = 'insufficient_privilege';
  end if;
  return jsonb_build_object(
    'topic_id', v_topic.id, 'number', v_topic.number, 'title', v_topic.title,
    'pages', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', p.id, 'heading', p.heading, 'body', p.body, 'image_path', p.image_path, 'video_id', p.video_id)), '[]'::jsonb)
              from private.theory_visible_pages(v_lesson.id, p_category) p));
end;
$$;

revoke all on function private.theory_staff_ok(uuid) from public, anon, authenticated;
revoke all on function public.staff_theory_lessons(uuid), public.staff_theory_lesson(uuid, uuid, text) from public, anon;
grant execute on function public.staff_theory_lessons(uuid), public.staff_theory_lesson(uuid, uuid, text) to authenticated;
