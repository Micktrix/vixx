-- Fjerner elevens teoriprøver igen (20261220120000_theory_practice.sql).
drop function if exists public.student_theory_finish(uuid, uuid);
drop function if exists public.student_theory_answer(uuid, uuid, boolean);
drop function if exists public.student_theory_attempt(uuid, uuid);
drop function if exists public.student_theory_start(uuid, uuid);
drop function if exists public.student_theory(uuid);
drop function if exists private.theory_finish(uuid);
drop function if exists private.theory_topic_set(text, uuid);
drop function if exists private.theory_student(uuid);
drop table if exists public.theory_attempt_items;
drop table if exists public.theory_attempts;
