-- Online teoriundervisning hos eleven (trin E12 u2, 20. dec. 2026): kun udgivne lektioner i elevens kategori; sider for
-- andre kategorier skjules; kladder kan ikke åbnes; flueben gemmes én gang; andre skoler og B-elever har ingen adgang;
-- personalet ser skolens læste lektioner.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.login(text) to authenticated;

create temporary table ids as
select '00000000-0000-4000-a000-000000000001'::uuid as school,
       '00000000-0000-4000-a100-000000000031'::uuid as emil,
       '00000000-0000-4000-a100-000000000033'::uuid as bent,
       '00000000-0000-4000-a100-000000000002'::uuid as ole,
       '00000000-0000-4000-e300-000000000001'::uuid as t_cd,
       '00000000-0000-4000-e300-000000000002'::uuid as t_d,
       '00000000-0000-4000-e300-000000000003'::uuid as t_draft,
       '00000000-0000-4000-e300-000000000011'::uuid as l_cd,
       '00000000-0000-4000-e300-000000000012'::uuid as l_d,
       '00000000-0000-4000-e300-000000000013'::uuid as l_draft;
grant select on ids to authenticated;

-- Testen starter uden lektioner (alt rulles tilbage bagefter).
delete from public.theory_lessons;
update public.theory_categories set published = (code = 'C');
insert into public.theory_topics (id, number, title, categories) select t_cd, '91', 'Fælles', '{C,D}' from ids;
insert into public.theory_topics (id, number, title, categories) select t_d, '92', 'Kun bus', '{D}' from ids;
insert into public.theory_topics (id, number, title, categories) select t_draft, '93', 'Kladde', '{C}' from ids;
insert into public.theory_lessons (id, topic_id, published) select l_cd, t_cd, true from ids;
insert into public.theory_lessons (id, topic_id, published) select l_d, t_d, true from ids;
insert into public.theory_lessons (id, topic_id, published) select l_draft, t_draft, false from ids;
insert into public.theory_lesson_pages (lesson_id, position, heading) select l_cd, 1, 'For alle' from ids;
insert into public.theory_lesson_pages (lesson_id, position, heading, categories) select l_cd, 2, 'Kun D', '{D}' from ids;
insert into public.theory_lesson_pages (lesson_id, position, heading) select l_d, 1, 'Bus' from ids;
insert into public.theory_lesson_pages (lesson_id, position, heading) select l_draft, 1, 'Ikke klar' from ids;

set local role authenticated;

select pg_temp.login((select emil::text from ids));
select is(jsonb_array_length(public.student_theory_lessons((select school from ids))), 1,
  'C-eleven ser kun den udgivne lektion i sin kategori');
select is((public.student_theory_lessons((select school from ids)) -> 0 ->> 'pages')::int, 1, 'Sider for andre kategorier tælles ikke med');
select is(jsonb_array_length(public.student_theory_lesson((select school from ids), (select t_cd from ids)) -> 'pages'), 1,
  'Siden kun for D vises ikke for en C-elev');
select throws_ok($$select public.student_theory_lesson((select school from ids), (select t_draft from ids))$$, '42501', null,
  'En kladde kan ikke åbnes');
select throws_ok($$select public.student_theory_lesson((select school from ids), (select t_d from ids))$$, '42501', null,
  'En lektion i en anden kategori kan ikke åbnes');
select lives_ok($$select public.student_theory_lesson_read((select school from ids), (select l_cd from ids))$$, 'Eleven har læst lektionen');
select lives_ok($$select public.student_theory_lesson_read((select school from ids), (select l_cd from ids))$$, 'Igen giver ingen fejl');
select is((public.student_theory_lessons((select school from ids)) -> 0 ->> 'read')::boolean, true, 'Lektionen har flueben');
select is((select count(*)::int from public.theory_lesson_reads), 0, 'Eleven kan ikke læse tabellen direkte');

select pg_temp.login((select bent::text from ids));
select is(public.student_theory_lessons((select school from ids)), null, 'En B-elev har ingen teoriundervisning');

select pg_temp.login((select ole::text from ids));
select is((select count(*)::int from public.theory_lesson_reads), 1, 'Kontoret ser skolens læste lektioner');

select * from finish();
rollback;
