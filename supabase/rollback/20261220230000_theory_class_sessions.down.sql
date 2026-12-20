-- Fjerner runderne med klasseprøver igen (20261220230000_theory_class_sessions.sql).
drop function if exists public.student_theory_class_join(uuid, text);
drop function if exists public.staff_theory_class_status(uuid, uuid, text);
drop function if exists public.staff_theory_class_session(uuid, uuid);
drop function if exists public.staff_theory_class_start(uuid, uuid);
drop function if exists public.staff_theory_class_tests(uuid);
delete from public.theory_attempts where kind = 'class';
drop index if exists public.theory_attempts_session_student_idx;
alter table public.theory_attempts drop column if exists session_id;
alter table public.theory_attempts drop constraint theory_attempts_kind_check;
alter table public.theory_attempts add constraint theory_attempts_kind_check check (kind in ('normal', 'topic'));
drop table if exists public.theory_class_sessions;
create or replace function private.theory_finish(p_attempt uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.theory_attempts a
  set finished_at = now(),
      errors = e.errors,
      passed = case when a.kind = 'normal' then e.errors <= a.max_errors end
  from (select count(*) filter (where i.answer is distinct from i.correct)::int as errors
        from public.theory_attempt_items i where i.attempt_id = p_attempt) e
  where a.id = p_attempt and a.finished_at is null;
$$;
