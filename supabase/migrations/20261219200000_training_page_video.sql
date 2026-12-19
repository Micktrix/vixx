-- Kurser: en YouTube-video på en kapitelside (vises under teksten hos eleven).
-- Kun videoens id gemmes (11 tegn), aldrig en vilkårlig adresse; appen bygger selv afspilleren
-- (youtube-nocookie.com). Rollback: supabase/rollback/20261219200000_training_page_video.down.sql

alter table public.training_chapter_pages
  add column video_id text check (video_id ~ '^[A-Za-z0-9_-]{11}$');

create or replace function public.student_training_chapter(p_run uuid, p_chapter uuid)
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
                'id', pg.id, 'heading', pg.heading, 'body', pg.body, 'image_path', pg.image_path, 'video_id', pg.video_id
              ) order by pg.position, pg.created_at), '[]'::jsonb)
              from public.training_chapter_pages pg where pg.chapter_id = p_chapter));
end;
$$;
