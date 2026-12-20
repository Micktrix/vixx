-- Klasseprøve i klassen (trin E12 c2, 20. dec. 2026): personale med Undervisning starter en udgivet prøve; elever går
-- ind med koden og får samme spørgsmål i samme rækkefølge; gennemgangen afleverer resten og viser svarfordelingen;
-- en lukket runde kan ikke bruges; andre skoler og elever uden adgang afvises.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.login(text) to authenticated;

create temporary table ids as
select '00000000-0000-4000-a000-000000000001'::uuid as school,
       '00000000-0000-4000-a000-000000000002'::uuid as other_school,
       '00000000-0000-4000-a100-000000000002'::uuid as ole,
       '00000000-0000-4000-a100-000000000031'::uuid as emil_user,
       '00000000-0000-4000-a100-000000000033'::uuid as bent_user,
       '00000000-0000-4000-e600-000000000001'::uuid as topic,
       '00000000-0000-4000-e600-000000000002'::uuid as img,
       '00000000-0000-4000-e600-000000000011'::uuid as s1,
       '00000000-0000-4000-e600-000000000012'::uuid as s2,
       '00000000-0000-4000-e600-000000000013'::uuid as s3,
       '00000000-0000-4000-e600-000000000021'::uuid as test,
       '00000000-0000-4000-e600-000000000022'::uuid as draft;
grant select on ids to authenticated;

create temporary table state (session uuid, code text, emil_attempt uuid, bent_attempt uuid);
insert into state values (null, null, null, null);
grant select, update on state to authenticated;

delete from public.theory_class_tests;
update public.theory_categories set published = (code = 'C');
insert into public.theory_topics (id, number, title, categories) select topic, '81', 'Klasseemne', '{C}' from ids;
insert into public.theory_images (id, topic_id, storage_path) select img, topic, 'topics/' || topic || '/k.jpg' from ids;
insert into public.theory_statements (id, topic_id, image_id, text, correct, explanation) select s1, topic, img, 'Første', true, 'F1' from ids;
insert into public.theory_statements (id, topic_id, image_id, text, correct, explanation) select s2, topic, img, 'Anden', false, 'F2' from ids;
insert into public.theory_statements (id, topic_id, text, correct, explanation) select s3, topic, 'Løs', true, 'F3' from ids;
insert into public.theory_class_tests (id, category, title, published) select test, 'C', 'Klasseprøve 1', true from ids;
insert into public.theory_class_tests (id, category, title) select draft, 'C', 'Kladde' from ids;
with c as (insert into public.theory_class_test_cards (test_id, position, image_id) select test, 2, img from ids returning id)
insert into public.theory_class_test_items (card_id, position, statement_id) select c.id, p, s from c, ids, lateral (values (1, s2), (2, s1)) v(p, s);
with c as (insert into public.theory_class_test_cards (test_id, position) select test, 1 from ids returning id)
insert into public.theory_class_test_items (card_id, statement_id) select c.id, s3 from c, ids;
-- Bent som aktiv elev på skolen (kategori er ligegyldig for klasseprøven).
update public.students set active = true where user_id in (select emil_user from ids union select bent_user from ids);

set local role authenticated;

select pg_temp.login((select ole::text from ids));
select is(jsonb_array_length(public.staff_theory_class_tests((select school from ids)) -> 'tests'), 1, 'Kontoret ser kun udgivne klasseprøver');
select throws_ok($$select public.staff_theory_class_start((select school from ids), (select draft from ids))$$, 'P0002', null,
  'En kladde kan ikke startes');
update state set session = public.staff_theory_class_start((select school from ids), (select test from ids));
update state set code = (select s.code from public.theory_class_sessions s where s.id = (select session from state));
select matches((select code from state), '^[0-9]{6}$', 'Runden får en kode på 6 cifre');
select throws_ok($$select public.staff_theory_class_session((select other_school from ids), (select session from state))$$, '42501', null,
  'En anden skole kan ikke åbne runden');

select pg_temp.login((select emil_user::text from ids));
select throws_ok($$select public.student_theory_class_join((select school from ids), '000000x')$$, 'P0002', null, 'En forkert kode afvises');
update state set emil_attempt = public.student_theory_class_join((select school from ids), (select code from state));
select is(public.student_theory_class_join((select school from ids), (select code from state)),
  (select emil_attempt from state), 'Samme elev får sin egen prøve igen');
select is(
  (select string_agg(i ->> 'text', ',' order by (i ->> 'card')::int, (i ->> 'position')::int)
   from jsonb_array_elements(public.student_theory_attempt((select school from ids), (select emil_attempt from state)) -> 'items') i),
  'Løs,Anden,Første', 'Spørgsmålene kommer i prøvens rækkefølge');
select is((public.student_theory_attempt((select school from ids), (select emil_attempt from state)) -> 'items' -> 0 ->> 'correct'), null,
  'Eleven ser ikke svarene under prøven');
select public.student_theory_answer((select school from ids), (i ->> 'id')::uuid, true)
from jsonb_array_elements(public.student_theory_attempt((select school from ids), (select emil_attempt from state)) -> 'items') i;
select public.student_theory_finish((select school from ids), (select emil_attempt from state));
select is((select errors from public.theory_attempts where id = (select emil_attempt from state)), null,
  'Eleven kan ikke læse prøverne direkte');

select pg_temp.login((select bent_user::text from ids));
update state set bent_attempt = public.student_theory_class_join((select school from ids), (select code from state));

select pg_temp.login((select ole::text from ids));
select is((public.staff_theory_class_session((select school from ids), (select session from state)) ->> 'finished')::int, 1,
  'Storskærmen viser antal, der har afleveret');
select is(jsonb_array_length(public.staff_theory_class_session((select school from ids), (select session from state)) -> 'cards'), 0,
  'Svarene vises ikke, mens prøven kører');
select public.staff_theory_class_status((select school from ids), (select session from state), 'review');
select isnt((select finished_at from public.theory_attempts where id = (select bent_attempt from state)), null,
  'Gennemgangen afleverer de prøver, der ikke er afleveret');
select is(
  (select (s ->> 'yes')::int * 10 + (s ->> 'blank')::int
   from jsonb_array_elements(public.staff_theory_class_session((select school from ids), (select session from state)) -> 'cards') c,
        jsonb_array_elements(c -> 'statements') s
   where s ->> 'text' = 'Anden'),
  11, 'Svarfordelingen tæller ja og ikke besvaret');
select is((select passed from public.theory_attempts where id = (select emil_attempt from state)), null,
  'En kort klasseprøve giver ikke bestået/ikke bestået');

select pg_temp.login((select bent_user::text from ids));
select is(public.student_theory_class_join((select school from ids), (select code from state)),
  (select bent_attempt from state), 'Eleven finder sin prøve under gennemgangen');

select pg_temp.login((select ole::text from ids));
select public.staff_theory_class_status((select school from ids), (select session from state), 'closed');
select pg_temp.login((select emil_user::text from ids));
select throws_ok($$select public.student_theory_class_join((select school from ids), (select code from state))$$,
  'P0002', null, 'En afsluttet runde kan ikke bruges');

select * from finish();
rollback;
