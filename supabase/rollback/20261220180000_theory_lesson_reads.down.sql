-- Fjerner elevens læsning af teorilektioner igen (20261220180000_theory_lesson_reads.sql).
drop function if exists public.student_theory_lesson_read(uuid, uuid);
drop function if exists public.student_theory_lesson(uuid, uuid);
drop function if exists public.student_theory_lessons(uuid);
drop function if exists private.theory_visible_pages(uuid, text);
drop table if exists public.theory_lesson_reads;
