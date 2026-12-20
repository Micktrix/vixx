-- Fjerner personalets visning af teorilektioner igen (20261220200000_theory_lessons_staff.sql).
drop function if exists public.staff_theory_lesson(uuid, uuid, text);
drop function if exists public.staff_theory_lessons(uuid);
drop function if exists private.theory_staff_ok(uuid);
