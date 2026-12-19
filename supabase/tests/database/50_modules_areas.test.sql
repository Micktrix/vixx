-- Moduler og arbejdsområder (19. dec. 2026): admin slår moduler til/fra og styrer adgang til områderne,
-- andre kan ikke; elever har aldrig adgang til områderne; hver bruger gemmer kun sit eget sidste område.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into public.schools (id, name) values ('00000000-0000-4000-b000-000000000001', 'Anden Køreskole');

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.login(text) to authenticated;

set local role authenticated;

-- Standard: alt er slået til, og alle roller har begge områder.
select pg_temp.login('00000000-0000-4000-a100-000000000011');
select ok(public.module_enabled('00000000-0000-4000-a000-000000000001', 'kurser'), 'Moduler er slået til uden en række');
select ok(public.area_allowed('00000000-0000-4000-a000-000000000001', 'undervisning'), 'Læreren har Undervisning fra start');
select ok(not public.module_enabled('00000000-0000-4000-b000-000000000001', 'quiz'), 'Intet svar om en anden skoles moduler');

-- Kun admin slår moduler fra og styrer adgang.
select throws_ok(
  $$insert into public.school_modules (school_id, module, enabled) values ('00000000-0000-4000-a000-000000000001', 'quiz', false)$$,
  '42501', null, 'Læreren kan ikke slå et modul fra');
select pg_temp.login('00000000-0000-4000-a100-000000000002');
select throws_ok(
  $$insert into public.area_access (school_id, role, area, allowed) values ('00000000-0000-4000-a000-000000000001', 'office', 'drift', false)$$,
  '42501', null, 'Kontoret kan ikke ændre adgang');

select pg_temp.login('00000000-0000-4000-a100-000000000001');
select lives_ok(
  $$insert into public.school_modules (school_id, module, enabled) values ('00000000-0000-4000-a000-000000000001', 'quiz', false)$$,
  'Admin slår quiz fra');
select lives_ok(
  $$insert into public.area_access (school_id, role, area, allowed) values ('00000000-0000-4000-a000-000000000001', 'instructor', 'undervisning', false)$$,
  'Admin fjerner lærernes adgang til Undervisning');
select throws_ok(
  $$insert into public.area_access (school_id, role, area, allowed) values ('00000000-0000-4000-a000-000000000001', 'admin', 'drift', false)$$,
  '23514', null, 'Admin kan ikke låse admin ude');
select throws_ok(
  $$insert into public.school_modules (school_id, module, enabled) values ('00000000-0000-4000-b000-000000000001', 'quiz', false)$$,
  '42501', null, 'Admin kan ikke slå moduler fra på en anden skole');
select ok(public.area_allowed('00000000-0000-4000-a000-000000000001', 'undervisning'), 'Admin har altid Undervisning');

select pg_temp.login('00000000-0000-4000-a100-000000000011');
select ok(not public.module_enabled('00000000-0000-4000-a000-000000000001', 'quiz'), 'Quiz er nu slået fra');
select ok(not public.area_allowed('00000000-0000-4000-a000-000000000001', 'undervisning'), 'Læreren har ikke længere Undervisning');
select pg_temp.login('00000000-0000-4000-a100-000000000002');
select ok(public.area_allowed('00000000-0000-4000-a000-000000000001', 'undervisning'), 'Kontoret har stadig Undervisning');

-- Elever: ser om et modul er slået til, men har aldrig adgang til områderne.
select pg_temp.login('00000000-0000-4000-a100-000000000033');
select ok(not public.area_allowed('00000000-0000-4000-a000-000000000001', 'drift'), 'Eleven har ikke adgang til Drift');

-- Sidste område: kun ens eget.
select pg_temp.login('00000000-0000-4000-a100-000000000011');
select lives_ok(
  $$insert into public.member_preferences (school_id, user_id, last_area) values ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a100-000000000011', 'undervisning')$$,
  'Læreren gemmer sit sidste område');
select throws_ok(
  $$insert into public.member_preferences (school_id, user_id, last_area) values ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a100-000000000012', 'undervisning')$$,
  '42501', null, 'Man kan ikke gemme en andens område');

select * from finish();
rollback;
