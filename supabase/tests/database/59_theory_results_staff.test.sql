-- Lærerens teoriresultater (trin E12 d, 20. dec. 2026): personalet ser pr. elev og den enkelte elevs afleverede prøver
-- og svære emner; prøver i gang vises ikke; elever og andre skoler afvises.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.login(text) to authenticated;

create temporary table ids as
select '00000000-0000-4000-a000-000000000001'::uuid as school,
       '00000000-0000-4000-a000-000000000002'::uuid as other_school,
       '00000000-0000-4000-a100-000000000002'::uuid as ole,
       '00000000-0000-4000-a100-000000000031'::uuid as emil_user,
       '00000000-0000-4000-e700-000000000001'::uuid as topic,
       '00000000-0000-4000-e700-000000000011'::uuid as a1,
       '00000000-0000-4000-e700-000000000012'::uuid as a2,
       '00000000-0000-4000-e700-000000000013'::uuid as a3,
       (select id from public.students where user_id = '00000000-0000-4000-a100-000000000031') as emil;
grant select on ids to authenticated;

delete from public.theory_attempts;
insert into public.theory_topics (id, number, title, categories) select topic, '91', 'Vigepligt-test', '{C}' from ids;
-- To afleverede normalprøver (3 og 6 fejl) og én i gang.
insert into public.theory_attempts (id, school_id, student_id, category, kind, max_errors, questions, started_at, finished_at, errors, passed)
select a1, school, emil, 'C', 'normal', 5, 2, now() - interval '2 days', now() - interval '2 days', 3, true from ids
union all select a2, school, emil, 'C', 'normal', 5, 2, now() - interval '1 day', now() - interval '1 day', 6, false from ids
union all select a3, school, emil, 'C', 'normal', 5, 2, now(), null, null, null from ids;
insert into public.theory_attempt_items (attempt_id, card, position, topic_id, text, correct, explanation, answer)
select a2, 1, 1, topic, 'P1', true, 'F', false from ids
union all select a2, 1, 2, topic, 'P2', false, 'F', false from ids
union all select a3, 1, 1, topic, 'I gang', true, 'F', null from ids;

set local role authenticated;
select pg_temp.login((select ole::text from ids));

select is((select (r ->> 'normal')::int from jsonb_array_elements(public.staff_theory_results((select school from ids))) r
           where r ->> 'student_id' = (select emil::text from ids)), 2, 'Kun afleverede normalprøver tælles');
select is((select (r ->> 'last_errors')::int * 10 + (r ->> 'best_errors')::int
           from jsonb_array_elements(public.staff_theory_results((select school from ids))) r
           where r ->> 'student_id' = (select emil::text from ids)), 63, 'Seneste (6) og bedste (3) normalprøve');
select is((select (r ->> 'normal_passed')::int from jsonb_array_elements(public.staff_theory_results((select school from ids))) r
           where r ->> 'student_id' = (select emil::text from ids)), 1, 'Antal beståede');
select is(jsonb_array_length(public.staff_theory_student((select school from ids), (select emil from ids)) -> 'attempts'), 2,
  'Elevens side viser de afleverede prøver');
select is((public.staff_theory_student((select school from ids), (select emil from ids)) -> 'weak' -> 0 ->> 'wrong')::int, 1,
  'Svære emner tæller forkerte svar i afleverede prøver');
select is((public.staff_theory_attempt((select school from ids), (select a2 from ids)) -> 'items' -> 0 ->> 'correct')::boolean, true,
  'Læreren ser rigtigt svar i en afleveret prøve');
select throws_ok($$select public.staff_theory_attempt((select school from ids), (select a3 from ids))$$, 'P0002', null,
  'En prøve i gang kan ikke åbnes');
select throws_ok($$select public.staff_theory_results((select other_school from ids))$$, '42501', null, 'En anden skole afvises');

select pg_temp.login((select emil_user::text from ids));
select throws_ok($$select public.staff_theory_results((select school from ids))$$, '42501', null, 'Eleven kan ikke se andres resultater');
select throws_ok($$select public.staff_theory_attempt((select school from ids), (select a1 from ids))$$, '42501', null,
  'Eleven kan ikke bruge lærerens funktion');

select * from finish();
rollback;
