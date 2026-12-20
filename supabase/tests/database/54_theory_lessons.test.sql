-- Online teoriundervisning (trin E12 u1, 20. dec. 2026): kun platformejeren og redaktørerne ser og skriver lektioner;
-- én lektion pr. emne; et emne med en lektion kan ikke slettes; udgivelsestidspunktet følger fluebenet; en side kan
-- begrænses til kategorier; billeder ligger under lessons/.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.login(text) to authenticated;

-- Seed: Anne er platformejer, Ole er kontor, Emil er elev.
create temporary table ids as
select '00000000-0000-4000-a100-000000000001'::uuid as anne,
       '00000000-0000-4000-a100-000000000002'::uuid as ole,
       '00000000-0000-4000-a100-000000000031'::uuid as emil,
       '00000000-0000-4000-e200-000000000001'::uuid as topic,
       '00000000-0000-4000-e200-000000000002'::uuid as lesson;
grant select on ids to authenticated;

delete from public.theory_editors;
insert into public.theory_topics (id, number, title, categories) select topic, '99', 'Testemne', '{C,D}' from ids;

set local role authenticated;

select pg_temp.login((select anne::text from ids));
select lives_ok($$insert into public.theory_lessons (id, topic_id) select lesson, topic from ids$$, 'Platformejeren opretter en lektion');
select is((select published_at from public.theory_lessons where id = (select lesson from ids)), null, 'En ny lektion er en kladde');
select throws_ok($$insert into public.theory_lessons (topic_id) select topic from ids$$, '23505', null, 'Kun én lektion pr. emne');
select lives_ok($$insert into public.theory_lesson_pages (lesson_id, heading, body, categories) select lesson, 'Side 1', 'Tekst', '{D}' from ids$$,
  'Platformejeren skriver en side kun for D');
select throws_ok($$insert into public.theory_lesson_pages (lesson_id, heading, categories) select lesson, 'Side 2', '{B}' from ids$$,
  '23514', null, 'En side kan kun begrænses til C, C/E og D');
select throws_ok($$insert into public.theory_lesson_pages (lesson_id, heading, image_path) select lesson, 'Side 3', 'topics/x/a.jpg' from ids$$,
  '23514', null, 'Sidens billede skal ligge under lessons/');
update public.theory_lessons set published = true where id = (select lesson from ids);
select isnt((select published_at from public.theory_lessons where id = (select lesson from ids)), null, 'Udgivet lektion får et tidspunkt');
select throws_ok($$delete from public.theory_topics where id = (select topic from ids)$$, '23503', null, 'Et emne med en lektion kan ikke slettes');

select pg_temp.login((select ole::text from ids));
select is((select count(*)::int from public.theory_lesson_pages), 0, 'Kontoret ser ingen lektionssider');
select throws_ok($$insert into public.theory_lesson_pages (lesson_id, heading) select lesson, 'Ole' from ids$$, '42501', null, 'Kontoret kan ikke skrive sider');

select pg_temp.login((select emil::text from ids));
select is((select count(*)::int from public.theory_lessons), 0, 'Eleven kan ikke læse lektionerne direkte');

-- Platformejeren gør Ole til redaktør; så kan Ole skrive.
select pg_temp.login((select anne::text from ids));
insert into public.theory_editors (user_id) select ole from ids;
select pg_temp.login((select ole::text from ids));
select lives_ok($$insert into public.theory_lesson_pages (lesson_id, heading) select lesson, 'Fra Ole' from ids$$, 'En redaktør skriver sider');

select * from finish();
rollback;
