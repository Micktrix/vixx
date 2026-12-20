-- Faste klasseprøver (trin E12 c1, 20. dec. 2026): kun redaktører; kun påstande med forklaring, fra kortets billede og
-- i prøvens kategori; et kort uden billede har én påstand; samme billede kun én gang; brugte billeder og påstande kan
-- ikke slettes, og forklaringen kan ikke fjernes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.login(text) to authenticated;

create temporary table ids as
select '00000000-0000-4000-a100-000000000001'::uuid as anne,
       '00000000-0000-4000-a100-000000000002'::uuid as ole,
       '00000000-0000-4000-e500-000000000001'::uuid as topic_c,
       '00000000-0000-4000-e500-000000000002'::uuid as topic_d,
       '00000000-0000-4000-e500-000000000003'::uuid as img,
       '00000000-0000-4000-e500-000000000004'::uuid as img_d,
       '00000000-0000-4000-e500-000000000011'::uuid as s_ok,
       '00000000-0000-4000-e500-000000000012'::uuid as s_bare,
       '00000000-0000-4000-e500-000000000013'::uuid as s_loose,
       '00000000-0000-4000-e500-000000000014'::uuid as s_loose2,
       '00000000-0000-4000-e500-000000000015'::uuid as s_d,
       '00000000-0000-4000-e500-000000000021'::uuid as test,
       '00000000-0000-4000-e500-000000000031'::uuid as card,
       '00000000-0000-4000-e500-000000000032'::uuid as card_loose;
grant select on ids to authenticated;

delete from public.theory_editors;
delete from public.theory_class_tests;
insert into public.theory_topics (id, number, title, categories) select topic_c, '71', 'C-emne', '{C}' from ids;
insert into public.theory_topics (id, number, title, categories) select topic_d, '72', 'D-emne', '{D}' from ids;
insert into public.theory_images (id, topic_id, storage_path) select img, topic_c, 'topics/' || topic_c || '/a.jpg' from ids;
insert into public.theory_images (id, topic_id, storage_path) select img_d, topic_d, 'topics/' || topic_d || '/b.jpg' from ids;
insert into public.theory_statements (id, topic_id, image_id, text, correct, explanation) select s_ok, topic_c, img, 'Med forklaring', true, 'Fordi' from ids;
insert into public.theory_statements (id, topic_id, image_id, text, correct) select s_bare, topic_c, img, 'Uden forklaring', false from ids;
insert into public.theory_statements (id, topic_id, text, correct, explanation) select s_loose, topic_c, 'Løs', true, 'Fordi' from ids;
insert into public.theory_statements (id, topic_id, text, correct, explanation) select s_loose2, topic_c, 'Løs 2', false, 'Fordi' from ids;
insert into public.theory_statements (id, topic_id, image_id, text, correct, explanation) select s_d, topic_d, img_d, 'Bus', true, 'Fordi' from ids;

set local role authenticated;

select pg_temp.login((select anne::text from ids));
select lives_ok($$insert into public.theory_class_tests (id, category, title) select test, 'C', 'Klasseprøve 1' from ids$$, 'Platformejeren opretter en klasseprøve');
select lives_ok($$insert into public.theory_class_test_cards (id, test_id, position, image_id) select card, test, 1, img from ids$$, 'Et billede lægges i prøven');
select lives_ok($$insert into public.theory_class_test_items (card_id, statement_id) select card, s_ok from ids$$, 'En påstand med forklaring vælges');
select throws_ok($$insert into public.theory_class_test_items (card_id, statement_id) select card, s_bare from ids$$, '23514', null,
  'En påstand uden forklaring kan ikke vælges');
select throws_ok($$insert into public.theory_class_test_items (card_id, statement_id) select card, s_loose from ids$$, '23514', null,
  'En påstand fra et andet billede kan ikke vælges');
select throws_ok($$insert into public.theory_class_test_cards (test_id, image_id) select test, img from ids$$, '23505', null,
  'Samme billede kun én gang i prøven');
insert into public.theory_class_test_cards (id, test_id, position) select card_loose, test, 2 from ids;
insert into public.theory_class_test_items (card_id, statement_id) select card_loose, s_loose from ids;
select throws_ok($$insert into public.theory_class_test_items (card_id, statement_id) select card_loose, s_loose2 from ids$$, '23514', null,
  'Et kort uden billede har én påstand');
select throws_ok($$with c as (insert into public.theory_class_test_cards (test_id, image_id) select test, img_d from ids returning id)
  insert into public.theory_class_test_items (card_id, statement_id) select c.id, (select s_d from ids) from c$$, '23514', null,
  'En påstand fra en anden kategori kan ikke vælges');
select throws_ok($$update public.theory_statements set explanation = null where id = (select s_ok from ids)$$, '23514', null,
  'Forklaringen kan ikke fjernes fra en påstand i en klasseprøve');
select throws_ok($$delete from public.theory_images where id = (select img from ids)$$, '23503', null,
  'Et billede i en klasseprøve kan ikke slettes');

select pg_temp.login((select ole::text from ids));
select is((select count(*)::int from public.theory_class_tests), 0, 'Kontoret ser ikke klasseprøverne i banken');
select throws_ok($$insert into public.theory_class_tests (category, title) values ('C', 'Ole')$$, '42501', null, 'Kontoret kan ikke oprette klasseprøver');

select * from finish();
rollback;
