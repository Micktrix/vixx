-- Teoribanken (trin E12a, 20. dec. 2026): kun platformejeren og indholdsredaktører læser og skriver i banken;
-- skolernes personale og elever ser intet; kun platformejeren tilføjer redaktører og indstiller prøverne;
-- kun ét niveau underemner; en påstand på et billede følger billedets emne; ukendte kategorier afvises.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.login(text) to authenticated;

-- Seed: Anne Admin (01) er platformejer, Ole Kontor (02) er kontor, Emil (31) er elev.
create temporary table ids as
select '00000000-0000-4000-a100-000000000001'::uuid as owner,
       '00000000-0000-4000-a100-000000000002'::uuid as ole,
       '00000000-0000-4000-a100-000000000031'::uuid as emil;
grant select on ids to authenticated;
create temporary table scratch (k text primary key, v uuid);
grant all on scratch to authenticated;

-- Testen starter uden redaktører (alt rulles tilbage bagefter).
delete from public.theory_editors;

select is((select string_agg(code, ',' order by sort_order) from public.theory_categories where has_tests), 'C,CE,D',
  'Kategorierne C, C/E og D findes fra start');

set local role authenticated;

-- ---------------------------------------------------------------------------
-- Skolens personale og elever ser intet
-- ---------------------------------------------------------------------------
select pg_temp.login((select ole::text from ids));
select is((select count(*)::int from public.theory_categories), 0, 'Kontoret ser ikke teoribanken');
select throws_ok($$insert into public.theory_topics (title) values ('Vigepligt')$$, '42501', null,
  'Kontoret kan ikke oprette emner');

select pg_temp.login((select emil::text from ids));
select is((select count(*)::int from public.theory_topics), 0, 'Eleven ser ikke teoribanken');

-- ---------------------------------------------------------------------------
-- Platformejeren
-- ---------------------------------------------------------------------------
select pg_temp.login((select owner::text from ids));
select lives_ok($$
  with t as (insert into public.theory_topics (number, title, categories) values ('93', 'Vigepligt', '{C,CE,D}') returning id)
  insert into scratch select 'main', id from t
$$, 'Platformejeren opretter et emne');
select lives_ok($$
  with t as (insert into public.theory_topics (parent_id, number, title) select v, '93.2', 'Højresving' from scratch where k = 'main' returning id)
  insert into scratch select 'sub', id from t
$$, 'Platformejeren opretter et underemne');
select throws_ok($$insert into public.theory_topics (parent_id, title) select v, 'For dybt' from scratch where k = 'sub'$$,
  '23514', null, 'Et underemne kan ikke have underemner');
select throws_ok($$insert into public.theory_topics (title, categories) values ('Forkert', '{X}')$$,
  '23514', null, 'Ukendte kategorier afvises');
select lives_ok($$update public.theory_categories set test_images = 20, max_errors = 4 where code = 'C'$$,
  'Platformejeren indstiller prøven');
select is((select test_images from public.theory_categories where code = 'C'), 20, 'Prøvens antal billeder er gemt');
select lives_ok($$insert into public.theory_editors (user_id) select ole from ids$$, 'Platformejeren gør Ole til redaktør');

-- ---------------------------------------------------------------------------
-- Indholdsredaktøren (Ole)
-- ---------------------------------------------------------------------------
select pg_temp.login((select ole::text from ids));
select lives_ok($$
  with i as (insert into public.theory_images (topic_id, storage_path)
             select v, 'topics/' || v || '/billede.jpg' from scratch where k = 'sub' returning id)
  insert into scratch select 'img', id from i
$$, 'Redaktøren lægger et billede op');
select lives_ok($$
  with s as (insert into public.theory_statements (topic_id, image_id, text, correct)
             select (select v from scratch where k = 'main'), v, 'Du har vigepligt for cyklisten.', true from scratch where k = 'img'
             returning id)
  insert into scratch select 'st', id from s
$$, 'Redaktøren skriver en påstand');
select is((select topic_id from public.theory_statements where id = (select v from scratch where k = 'st')),
  (select v from scratch where k = 'sub'), 'Påstanden følger billedets emne');
select lives_ok($$update public.theory_images set topic_id = (select v from scratch where k = 'main') where id = (select v from scratch where k = 'img')$$,
  'Redaktøren flytter billedet');
select is((select topic_id from public.theory_statements where id = (select v from scratch where k = 'st')),
  (select v from scratch where k = 'main'), 'Påstanden flytter med billedet');
select is((select count(*)::int from public.theory_categories where code = 'C' and test_images = 20), 1,
  'Redaktøren ser kategorierne');
update public.theory_categories set test_images = 99 where code = 'C';
select throws_ok($$insert into public.theory_editors (user_id) select emil from ids$$, '42501', null,
  'Redaktøren kan ikke tilføje redaktører');

-- Uden redaktørrollen ser Ole intet igen.
select pg_temp.login((select owner::text from ids));
delete from public.theory_editors where user_id = (select ole from ids);
select is((select test_images from public.theory_categories where code = 'C'), 20,
  'Redaktøren kan ikke indstille prøven');
select pg_temp.login((select ole::text from ids));
select is((select count(*)::int from public.theory_statements), 0, 'Uden redaktørrollen ser Ole intet');

select * from finish();
rollback;
