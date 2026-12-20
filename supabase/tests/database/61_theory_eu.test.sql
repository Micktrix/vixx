-- EU-stof i Undervisning (20. dec. 2026): EU Gods/Bus med fælles emner; eleven ser kun sit EU-forløbs lektioner, når
-- kategorien vises for eleverne; EU har ingen klasseprøver; kørekort og EU har hver sine numre.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.login(text) to authenticated;

create temporary table ids as
select '00000000-0000-4000-a000-000000000001'::uuid as school,
       '00000000-0000-4000-a100-000000000031'::uuid as emil_user,
       '00000000-0000-4000-a100-000000000033'::uuid as bent_user,
       (select id from public.theory_topics where number = '2.2' and categories = '{EUG}') as gods_topic,
       (select id from public.theory_topics where number = '2.3' and categories = '{EUB}') as bus_topic;
grant select on ids to authenticated;

delete from public.theory_lessons;
update public.theory_categories set published = (code in ('C', 'EUG', 'EUB'));
-- Emil har EU Gods.
update public.students set eu_course_id = (select id from public.courses where school_id = (select school from ids) and kind = 'EU_GODS'), active = true
where user_id = (select emil_user from ids);
with l as (insert into public.theory_lessons (topic_id, published) select gods_topic, true from ids union all select bus_topic, true from ids returning id)
insert into public.theory_lesson_pages (lesson_id, position, heading) select id, 1, 'Side' from l;

select is((select count(*)::int from public.theory_topics where categories <@ array['EUG', 'EUB']), 22, 'EU har 3 afsnit og 19 emner');
select is((select categories from public.theory_topics where number = '1.3a'), '{EUG,EUB}'::text[], 'Fælles emne gælder begge');
select lives_ok($$insert into public.theory_topics (number, title, categories) values ('4', 'Nyt EU-afsnit', '{EUG}')$$,
  'EU har sine egne numre');
select throws_ok($$insert into public.theory_topics (number, title, categories) values ('5', 'Blandet', '{C,EUG}')$$, '23514', null,
  'Et emne kan ikke både være kørekort og EU');
select throws_ok($$insert into public.theory_class_tests (category, title) values ('EUG', 'EU-prøve')$$, '23514', null,
  'EU har ingen klasseprøver');

set local role authenticated;
select pg_temp.login((select emil_user::text from ids));
select is(public.student_theory_eu((select school from ids)) ->> 'code', 'EUG', 'Eleven med EU Gods får EU Gods');
select is(jsonb_array_length(public.student_theory_eu((select school from ids)) -> 'lessons'), 1, 'Eleven ser kun Gods-lektionen');
select throws_ok($$select public.student_theory_lesson((select school from ids), (select bus_topic from ids))$$, '42501', null,
  'Eleven kan ikke åbne en Bus-lektion');

select pg_temp.login((select bent_user::text from ids));
select is(public.student_theory_eu((select school from ids)), null, 'En elev uden EU-forløb ser intet EU');

select * from finish();
rollback;
