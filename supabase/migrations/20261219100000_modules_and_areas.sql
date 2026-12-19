-- Moduler og arbejdsområder (Prompt A, 19. dec. 2026). Kun nye tabeller: intet eksisterende ændres eller slettes.
-- Rulles tilbage med supabase/rollback/20261219100000_modules_and_areas.down.sql.
--
-- * school_modules: hvert modul i Undervisning kan slås til/fra pr. skole. Ingen række = slået til.
-- * area_access: hvilke roller må bruge Drift og Undervisning på computeren. Ingen række = adgang.
--   Admin har altid begge områder, så skolen aldrig kan låse sig selv ude.
-- * member_preferences: det område, brugeren sidst brugte (lander der næste gang).

create table public.school_modules (
  school_id uuid not null references public.schools (id) on delete cascade,
  module text not null check (module in ('vidensbank', 'quiz', 'kurser')),
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (school_id, module)
);

create table public.area_access (
  school_id uuid not null references public.schools (id) on delete cascade,
  role public.app_role not null check (role in ('office', 'instructor')),
  area text not null check (area in ('drift', 'undervisning')),
  allowed boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (school_id, role, area)
);

create table public.member_preferences (
  school_id uuid not null references public.schools (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  last_area text not null default 'drift' check (last_area in ('drift', 'undervisning')),
  updated_at timestamptz not null default now(),
  primary key (school_id, user_id)
);

alter table public.school_modules enable row level security;
alter table public.area_access enable row level security;
alter table public.member_preferences enable row level security;

grant select, insert, update on public.school_modules, public.area_access to authenticated;
grant select, insert, update on public.member_preferences to authenticated;
grant all on public.school_modules, public.area_access, public.member_preferences to service_role;

create policy "Personalet ser skolens moduler" on public.school_modules
  for select to authenticated using (private.is_staff(school_id));
create policy "Admin slår moduler til og fra" on public.school_modules
  for insert to authenticated with check (private.is_admin(school_id));
create policy "Admin retter moduler" on public.school_modules
  for update to authenticated using (private.is_admin(school_id)) with check (private.is_admin(school_id));

create policy "Personalet ser adgang til områderne" on public.area_access
  for select to authenticated using (private.is_staff(school_id));
create policy "Admin giver adgang til områder" on public.area_access
  for insert to authenticated with check (private.is_admin(school_id));
create policy "Admin retter adgang til områder" on public.area_access
  for update to authenticated using (private.is_admin(school_id)) with check (private.is_admin(school_id));

create policy "Brugeren ser sit eget valg" on public.member_preferences
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Brugeren gemmer sit eget valg" on public.member_preferences
  for insert to authenticated with check (user_id = (select auth.uid()) and private.is_staff(school_id));
create policy "Brugeren retter sit eget valg" on public.member_preferences
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.is_staff(school_id));

-- Er modulet slået til på skolen? Kan kaldes af skolens personale og elever (elevens app viser "Mine kurser").
create function public.module_enabled(p_school uuid, p_module text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not (private.is_member(p_school) or private.is_student(p_school)) then false
    else coalesce((select m.enabled from public.school_modules m where m.school_id = p_school and m.module = p_module), true)
  end;
$$;
revoke all on function public.module_enabled(uuid, text) from public, anon;
grant execute on function public.module_enabled(uuid, text) to authenticated, service_role;

-- Må den kaldende bruger bruge området på skolen? Admin altid; elever og andre aldrig.
create function public.area_allowed(p_school uuid, p_area text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when private.is_admin(p_school) then true
    when not private.is_staff(p_school) then false
    else coalesce((
      select a.allowed from public.area_access a
      join public.school_members m on m.school_id = a.school_id and m.role = a.role
      where a.school_id = p_school and a.area = p_area and m.user_id = (select auth.uid()) and m.active
    ), true)
  end;
$$;
revoke all on function public.area_allowed(uuid, text) from public, anon;
grant execute on function public.area_allowed(uuid, text) to authenticated, service_role;

create trigger write_audit after insert or update on public.school_modules
  for each row execute function private.write_audit();
create trigger write_audit after insert or update on public.area_access
  for each row execute function private.write_audit();
