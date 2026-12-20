-- Fjerner teori som tilvalg (20261220235900_theory_addon.sql): funktionerne genskabes som i 20261220120000,
-- 20261220200000 og 20261220235800 (uden tilvalget), derefter fjernes kolonnen og tabellen.
create or replace function private.theory_student(p_school uuid)
returns table (student_id uuid, category text)
language sql stable security definer set search_path = ''
as $$
  select s.id, c.category_code
  from public.students s
  join public.courses c on c.id = s.course_id
  join public.theory_categories tc on tc.code = c.category_code and tc.published
  where s.school_id = p_school and s.user_id = (select auth.uid()) and s.active;
$$;
create or replace function private.theory_student_eu(p_school uuid)
returns table (student_id uuid, category text)
language sql stable security definer set search_path = ''
as $$
  select s.id, x.code
  from public.students s
  join public.courses c on c.id = s.eu_course_id
  cross join lateral (select case when c.kind like 'EU_GODS%' then 'EUG' when c.kind like 'EU_BUS%' then 'EUB' end as code) x
  join public.theory_categories tc on tc.code = x.code and tc.published
  where s.school_id = p_school and s.user_id = (select auth.uid()) and s.active;
$$;
create or replace function private.theory_staff_ok(p_school uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_staff(p_school) and coalesce(public.area_allowed(p_school, 'undervisning'), false);
$$;
alter table public.students drop column theory_category;
drop function if exists private.theory_on(uuid);
drop table if exists public.school_addons;
