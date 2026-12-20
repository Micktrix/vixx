-- Teori som tilvalg pr. skole (trin E12 e): kun platformejeren slår til og fra; uden tilvalget ingen teori for elever
-- eller personale; kontoret kan give en elev uden C-, C/E- eller D-forløb en teorikategori.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.login(text) to authenticated;

create temporary table ids as
select '00000000-0000-4000-a000-000000000001'::uuid as school,
       '00000000-0000-4000-a100-000000000001'::text as owner_user,
       '00000000-0000-4000-a100-000000000002'::text as office_user,
       '00000000-0000-4000-a100-000000000031'::text as emil_user,
       '00000000-0000-4000-a100-000000000033'::text as bent_user,
       '00000000-0000-4000-ad00-000000000033'::uuid as bent;
grant select on ids to authenticated;

update public.theory_categories set published = (code in ('C', 'CE', 'D'));
update public.students set active = true, finished_on = null where user_id in (select emil_user::uuid from ids union all select bent_user::uuid from ids);
insert into public.school_addons (school_id, addon) select school, 'teori' from ids on conflict do nothing;

set local role authenticated;
select pg_temp.login((select office_user from ids));
select is((select count(*)::int from public.school_addons where school_id = (select school from ids)), 1, 'Personalet kan se, at teori er slået til');
delete from public.school_addons;
select is((select count(*)::int from public.school_addons), 1, 'Kontoret kan ikke slå teori fra');
select ok(public.staff_theory_lessons((select school from ids)) is not null, 'Personalet har teori, når den er slået til');

select pg_temp.login((select emil_user from ids));
select is(public.student_theory((select school from ids)) -> 'category' ->> 'code', 'C', 'C-eleven har teori');
select pg_temp.login((select bent_user from ids));
select is(public.student_theory((select school from ids)), null, 'B-eleven har ikke teori uden kategori');

reset role;
update public.students set theory_category = 'C' where id = (select bent from ids);
set local role authenticated;
select is(public.student_theory((select school from ids)) -> 'category' ->> 'code', 'C', 'Kontorets kategori giver B-eleven teori');

-- Platformejeren slår teori fra: ingen teori for elever eller personale.
select pg_temp.login((select owner_user from ids));
delete from public.school_addons where school_id = (select school from ids);
select is((select count(*)::int from public.school_addons where school_id = (select school from ids)), 0, 'Platformejeren slår teori fra');
select pg_temp.login((select emil_user from ids));
select is(public.student_theory((select school from ids)), null, 'Uden tilvalget har eleven ingen teori');
select pg_temp.login((select office_user from ids));
select throws_ok($$select public.staff_theory_lessons((select school from ids))$$, '42501', null, 'Uden tilvalget har personalet ingen teori');

select * from finish();
rollback;
