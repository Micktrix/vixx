-- Elevens teoriprøver (trin E12b, 20. dec. 2026): kun elever med et forløb i en kategori, der vises for eleverne;
-- prøven trækkes efter kategoriens opbygning; svar og forklaring skjules til aflevering; ubesvarede tæller som fejl;
-- en afleveret prøve kan ikke ændres; en anden elev kan hverken se eller svare; tiden afleverer prøven; personalet
-- ser skolens prøver; prøven er en kopi, så rettelser i banken ikke ændrer den.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.login(text) to authenticated;

-- Seed: Emil og Freja er C-elever, Bent er B-elev, Ole er kontor. Skolen er Testkøreskolen.
create temporary table ids as
select '00000000-0000-4000-a000-000000000001'::uuid as school,
       '00000000-0000-4000-a100-000000000031'::uuid as emil,
       '00000000-0000-4000-a100-000000000032'::uuid as freja,
       '00000000-0000-4000-a100-000000000033'::uuid as bent,
       '00000000-0000-4000-a100-000000000002'::uuid as ole,
       '00000000-0000-4000-e100-000000000001'::uuid as topic,
       '00000000-0000-4000-e100-000000000002'::uuid as img,
       '00000000-0000-4000-e100-000000000011'::uuid as s1;
grant select on ids to authenticated;
create temporary table scratch (k text primary key, v uuid);
grant all on scratch to authenticated;

-- Testen starter med en tom bank (alt rulles tilbage bagefter).
delete from public.theory_attempts;
update public.theory_categories set published = false;
delete from public.theory_class_tests;
delete from public.theory_lessons;
delete from public.theory_statements;
delete from public.theory_images;
delete from public.theory_topics where parent_id is not null;
delete from public.theory_topics;

-- Banken: ét emne for C med et billede (3 påstande) og 2 påstande uden billede.
insert into public.theory_topics (id, number, title, categories) select topic, '3', 'Vigepligt', '{C}' from ids;
insert into public.theory_images (id, topic_id, storage_path) select img, topic, 'topics/' || topic || '/a.jpg' from ids;
insert into public.theory_statements (id, topic_id, image_id, text, correct) select s1, topic, img, 'Påstand A', true from ids;
insert into public.theory_statements (topic_id, image_id, text, correct) select topic, img, 'Påstand B', false from ids;
insert into public.theory_statements (topic_id, image_id, text, correct) select topic, img, 'Påstand C', true from ids;
insert into public.theory_statements (topic_id, text, correct, explanation) select topic, 'Løs 1', true, 'Fordi' from ids;
insert into public.theory_statements (topic_id, text, correct) select topic, 'Løs 2', false from ids;
update public.theory_categories set test_images = 3, statements_min = 2, statements_max = 2, max_errors = 1, time_minutes = null
where code = 'C';

set local role authenticated;

select pg_temp.login((select emil::text from ids));
select is(public.student_theory((select school from ids)), null, 'Ingen adgang, før kategorien vises for eleverne');

reset role;
update public.theory_categories set published = true where code = 'C';
set local role authenticated;

select pg_temp.login((select bent::text from ids));
select is(public.student_theory((select school from ids)), null, 'En B-elev har ikke adgang til C-teori');
select throws_ok($$select public.student_theory_start((select school from ids))$$, '42501', null, 'En B-elev kan ikke starte en prøve');

select pg_temp.login((select emil::text from ids));
select is(public.student_theory((select school from ids)) -> 'category' ->> 'code', 'C', 'C-eleven har adgang til C-teori');
select lives_ok($$insert into scratch select 'a1', public.student_theory_start((select school from ids))$$, 'Eleven starter en normalprøve');
select is((public.student_theory_attempt((select school from ids), (select v from scratch where k = 'a1')) ->> 'questions')::int,
  4, 'Prøven har 3 kort: billedet med 2 påstande og 2 påstande uden billede');
select is((select count(*)::int from jsonb_array_elements(public.student_theory_attempt((select school from ids), (select v from scratch where k = 'a1')) -> 'items') e
           where e ? 'correct' and e -> 'correct' <> 'null'::jsonb), 0, 'Det rigtige svar sendes ikke før aflevering');
select is((select count(*)::int from public.theory_attempts), 0, 'Eleven kan ikke læse tabellerne direkte');

select lives_ok($$select public.student_theory_flag((select school from ids), (select v from scratch where k = 'a1'), 2, true)$$, 'Eleven markerer et spørgsmål');
select is(public.student_theory_attempt((select school from ids), (select v from scratch where k = 'a1')) -> 'flagged', '[2]'::jsonb, 'Flaget gemmes på prøven');

-- Freja kan hverken se eller svare på Emils prøve.
select pg_temp.login((select freja::text from ids));
select throws_ok($$select public.student_theory_attempt((select school from ids), (select v from scratch where k = 'a1'))$$,
  '42501', null, 'En anden elev kan ikke se prøven');
select throws_ok($$select public.student_theory_flag((select school from ids), (select v from scratch where k = 'a1'), 1, true)$$,
  '42501', null, 'En anden elev kan ikke markere spørgsmål i prøven');
select throws_ok($$select public.student_theory_answer((select school from ids),
  (select (e ->> 'id')::uuid from scratch, jsonb_array_elements(public.student_theory_attempt((select school from ids), v) -> 'items') e where k = 'a1' limit 1), true)$$,
  '42501', null, 'En anden elev kan ikke svare');

-- Emil svarer rigtigt på alt undtagen én (ubesvaret) og afleverer.
select pg_temp.login((select emil::text from ids));
reset role;
insert into scratch select 'last', id from public.theory_attempt_items where attempt_id = (select v from scratch where k = 'a1') order by card desc, position desc limit 1;
create temporary table to_answer as
  select id, correct from public.theory_attempt_items
  where attempt_id = (select v from scratch where k = 'a1') and id <> (select v from scratch where k = 'last');
grant select on to_answer to authenticated;
set local role authenticated;
select lives_ok($$select count(public.student_theory_answer((select school from ids), id, correct)) from to_answer$$, 'Eleven svarer');
select lives_ok($$select public.student_theory_finish((select school from ids), (select v from scratch where k = 'a1'))$$, 'Eleven afleverer');
select is((public.student_theory_attempt((select school from ids), (select v from scratch where k = 'a1')) ->> 'errors')::int, 1,
  'En ubesvaret påstand tæller som fejl');
select is((public.student_theory_attempt((select school from ids), (select v from scratch where k = 'a1')) ->> 'passed')::boolean, true,
  'Bestået med højst max fejl');
select is((select count(*)::int from jsonb_array_elements(public.student_theory_attempt((select school from ids), (select v from scratch where k = 'a1')) -> 'items') e
           where e -> 'correct' <> 'null'::jsonb), 4, 'Efter aflevering ses de rigtige svar');
select throws_ok($$select public.student_theory_answer((select school from ids), (select v from scratch where k = 'last'), true)$$,
  '23514', null, 'En afleveret prøve kan ikke ændres');

-- Emneprøve og tid.
select lives_ok($$insert into scratch select 'a2', public.student_theory_start((select school from ids), (select topic from ids))$$,
  'Eleven starter en emneprøve');
reset role;
update public.theory_attempts set deadline = now() - interval '1 minute' where id = (select v from scratch where k = 'a2');
update public.theory_statements set text = 'Rettet bagefter' where id = (select s1 from ids);
set local role authenticated;
select ok((public.student_theory_attempt((select school from ids), (select v from scratch where k = 'a2')) ->> 'finished_at') is not null,
  'Når tiden er gået, afleveres prøven');

-- Personalet ser skolens prøver; prøven er en kopi.
select pg_temp.login((select ole::text from ids));
select is((select count(*)::int from public.theory_attempts where student_id = (select id from public.students where user_id = (select emil from ids))),
  2, 'Kontoret ser elevens prøver');
select is((select count(*)::int from public.theory_attempt_items where statement_id = (select s1 from ids) and text = 'Rettet bagefter'),
  0, 'En rettelse i banken ændrer ikke en prøve, der er trukket');

select * from finish();
rollback;
