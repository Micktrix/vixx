-- Fjerner online teoriundervisning igen (20261220160000_theory_lessons.sql). Billederne under lessons/ i fillageret
-- "theory" skal fjernes for sig.
drop table if exists public.theory_lesson_pages;
drop table if exists public.theory_lessons;
drop function if exists private.theory_lesson_stamp();
