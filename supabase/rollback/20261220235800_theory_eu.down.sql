-- Fjerner EU-stoffet igen (20261220235800_theory_eu.sql). EU-emner med indhold skal tømmes først.
drop trigger if exists check_category on public.theory_class_tests;
drop function if exists private.check_class_test_category();
drop function if exists public.student_theory_eu(uuid);
-- student_theory_lesson og student_theory_lesson_read genskabes fra 20261220180000_theory_lesson_reads.sql.
drop function if exists private.theory_student_eu(uuid) cascade;
delete from public.theory_topics where parent_id is not null and categories <@ array['EUG', 'EUB'];
delete from public.theory_topics where categories <@ array['EUG', 'EUB'];
drop index if exists public.theory_topics_number_idx;
create unique index theory_topics_number_idx on public.theory_topics (number) where number is not null;
alter table public.theory_lesson_pages drop constraint theory_lesson_pages_categories_check;
alter table public.theory_lesson_pages add constraint theory_lesson_pages_categories_check
  check (categories is null or (cardinality(categories) > 0 and categories <@ array['C', 'CE', 'D']));
alter table public.theory_topics drop constraint theory_topics_number_check;
alter table public.theory_topics add constraint theory_topics_number_check check (number ~ '^[0-9]{1,3}(\.[0-9]{1,3}){0,2}$');
alter table public.theory_topics drop constraint theory_topics_categories_check;
alter table public.theory_topics add constraint theory_topics_categories_check
  check (cardinality(categories) >= 1 and categories <@ array['C', 'CE', 'D']);
delete from public.theory_categories where code in ('EUG', 'EUB');
alter table public.theory_categories drop column has_tests;
