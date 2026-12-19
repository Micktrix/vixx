-- Rul "Kurser forenklet" tilbage: fjern den nye opbygning, og genskab derefter trin 1 ved at køre
-- 20261219140000_training.down.sql efterfulgt af 20261219140000_training.sql og 20261219160000_training_answer_images.sql.
-- Data i kursustabellerne går tabt (der var kun testdata).
drop function if exists public.training_unlock(uuid, uuid, boolean);
drop function if exists public.student_trainings(uuid);
drop function if exists public.student_training_chapter(uuid, uuid);
drop function if exists public.student_training_chapter_read(uuid, uuid);
drop function if exists public.student_practice_start(uuid, uuid);
drop function if exists public.student_practice_finish(uuid, jsonb);
drop function if exists public.training_anonymize();
drop function if exists private.student_run(uuid);
drop table if exists public.practice_answers, public.practice_attempts, public.training_chapter_views, public.training_unlocks,
  public.training_participants, public.training_runs, public.training_questions, public.training_tests,
  public.training_chapter_pages, public.training_chapters cascade;
drop function if exists private.guard_training_page();
drop function if exists private.guard_training_question();
drop trigger if exists guard_category on public.categories;
drop function if exists private.guard_category();
drop function if exists private.course_image_ok(uuid, uuid, text);
alter table public.categories drop column if exists image_path;
