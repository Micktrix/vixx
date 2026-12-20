-- Teori som tilvalg pr. skole (trin E12 e, 20. dec. 2026, Michael): kun platformejeren slår teori til og fra under
-- Platform (en række = slået til; fra som standard). Kørekortelever på C, C/E og D og EU-elever får adgang automatisk,
-- når teori er slået til; kontoret kan give en elev uden C-, C/E- eller D-forløb en teorikategori (students.theory_category),
-- som gælder, til forløbet afsluttes. Personalets teori (storskærm, klasseprøver) kræver også tilvalget.
-- Rollback: supabase/rollback/20261220235900_theory_addon.down.sql

create table public.school_addons (
  school_id uuid not null references public.schools (id) on delete cascade,
  addon text not null check (addon in ('teori')),
  enabled_at timestamptz not null default now(),
  enabled_by uuid default auth.uid() references public.profiles (id) on delete set null,
  primary key (school_id, addon)
);
alter table public.school_addons enable row level security;
grant select, insert, delete on public.school_addons to authenticated;
grant all on public.school_addons to service_role;

create policy "Skolen og platformejeren ser tilvalg" on public.school_addons
  for select to authenticated using (private.is_member(school_id) or private.is_student(school_id) or private.is_platform_owner());
create policy "Platformejeren slår tilvalg til" on public.school_addons
  for insert to authenticated with check (private.is_platform_owner());
create policy "Platformejeren slår tilvalg fra" on public.school_addons
  for delete to authenticated using (private.is_platform_owner());
create trigger write_audit after insert or delete on public.school_addons
  for each row execute function private.write_audit();

create function private.theory_on(p_school uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.school_addons a where a.school_id = p_school and a.addon = 'teori');
$$;
revoke all on function private.theory_on(uuid) from public, anon;
grant execute on function private.theory_on(uuid) to authenticated, service_role;

-- Teorikategori givet af kontoret til en elev uden C-, C/E- eller D-forløb.
alter table public.students add column theory_category text check (theory_category in ('C', 'CE', 'D'));

-- Elevens kategori: forløbets (C, C/E, D) ellers kontorets valg; kun med tilvalget og når kategorien vises.
create or replace function private.theory_student(p_school uuid)
returns table (student_id uuid, category text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, tc.code
  from public.students s
  left join public.courses c on c.id = s.course_id
  join public.theory_categories tc
    on tc.code = coalesce(case when c.category_code in ('C', 'CE', 'D') then c.category_code end, s.theory_category)
   and tc.published and tc.has_tests
  where s.school_id = p_school and s.user_id = (select auth.uid()) and s.active and private.theory_on(p_school);
$$;

create or replace function private.theory_student_eu(p_school uuid)
returns table (student_id uuid, category text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, x.code
  from public.students s
  join public.courses c on c.id = s.eu_course_id
  cross join lateral (select case when c.kind like 'EU_GODS%' then 'EUG' when c.kind like 'EU_BUS%' then 'EUB' end as code) x
  join public.theory_categories tc on tc.code = x.code and tc.published
  where s.school_id = p_school and s.user_id = (select auth.uid()) and s.active and private.theory_on(p_school);
$$;

create or replace function private.theory_staff_ok(p_school uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff(p_school) and coalesce(public.area_allowed(p_school, 'undervisning'), false) and private.theory_on(p_school);
$$;
