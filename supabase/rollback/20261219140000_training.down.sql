-- Ruller 20261219140000_training.sql tilbage. Fjerner kursusmodulets tabeller og funktioner (og dermed kurser,
-- deltagerlister og øveprøveresultater). Kør manuelt (fx i SQL-editoren). Elever uden kørekortforløb skal være
-- fjernet eller have et forløb, før course_id kan gøres påkrævet igen.
begin;
drop function if exists public.training_anonymize();
drop function if exists public.student_practice_finish(uuid, jsonb);
drop function if exists public.student_practice_start(uuid);
drop function if exists public.student_training_chapter_read(uuid);
drop function if exists public.student_training_chapter(uuid);
drop function if exists public.student_training_open(uuid);
drop function if exists public.student_trainings(uuid);
drop function if exists private.student_run_item(uuid);
drop function if exists public.training_reopen(uuid);
drop function if exists public.training_finish(uuid);
drop function if exists public.training_unlock(uuid, boolean);
drop function if exists private.my_name();
drop table if exists public.practice_answers;
drop table if exists public.practice_attempts;
drop table if exists public.training_item_views;
drop table if exists public.training_participants;
drop table if exists public.training_run_items;
drop table if exists public.training_runs;
drop table if exists public.training_template_items;
drop table if exists public.training_templates;
drop table if exists public.training_chapter_pages;
drop table if exists public.training_chapters;
drop function if exists private.copy_training_items();
drop function if exists private.guard_training_item();
drop trigger if exists add_default_categories on public.schools;
drop function if exists private.add_school_categories();
drop function if exists private.add_default_categories(uuid);
drop table if exists public.categories;
alter table public.students alter column course_id set not null;
alter table public.materials drop constraint if exists materials_school_id_id_key;
delete from supabase_migrations.schema_migrations where version = '20261219140000';
commit;
