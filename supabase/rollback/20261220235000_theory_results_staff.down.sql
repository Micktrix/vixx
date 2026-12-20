-- Fjerner lærerens teoriresultater igen (20261220235000_theory_results_staff.sql).
drop function if exists public.staff_theory_attempt(uuid, uuid);
drop function if exists public.staff_theory_student(uuid, uuid);
drop function if exists public.staff_theory_results(uuid);
