-- Teorilektioner i klassen (trin E12 u3, 20. dec. 2026): personalet med adgang til Undervisning ser udgivne lektioner
-- i kategorier, der vises for eleverne; kladder og skjulte kategorier kan ikke åbnes; elever og personale uden
-- Undervisning har ingen adgang; sider for andre kategorier skjules.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.login(text) to authenticated;

create temporary table ids as
select '00000000-0000-4000-a000-000000000001'::uuid as school,
       '00000000-0000-4000-a100-000000000002'::uuid as ole,
       '00000000-0000-4000-a100-000000000031'::uuid as emil,
       '00000000-0000-4000-e400-000000000001'::uuid as t_cd,
       '00000000-0000-4000-e400-000000000002'::uuid as t_draft,
       '00000000-0000-4000-e400-000000000011'::uuid as l_cd,
       '00000000-0000-4000-e400-000000000012'::uuid as l_draft;
grant select on ids to authenticated;

delete from public.theory_lessons;
update public.theory_categories set published = (code = 'C');
insert into public.theory_topics (id, number, title, categories) select t_cd, '81', 'Fælles', '{C,D}' from ids;
insert into public.theory_topics (id, number, title, categories) select t_draft, '82', 'Kladde', '{C}' from ids;
insert into public.theory_lessons (id, topic_id, published) select l_cd, t_cd, true from ids;
insert into public.theory_lessons (id, topic_id, published) select l_draft, t_draft, false from ids;
insert into public.theory_lesson_pages (lesson_id, position, heading) select l_cd, 1, 'For alle' from ids;
insert into public.theory_lesson_pages (lesson_id, position, heading, categories) select l_cd, 2, 'Kun D', '{D}' from ids;
insert into public.theory_lesson_pages (lesson_id, position, heading) select l_draft, 1, 'Ikke klar' from ids;

set local role authenticated;

select pg_temp.login((select ole::text from ids));
select is(jsonb_array_length(public.staff_theory_lessons((select school from ids))), 1, 'Kontoret ser kun kategorier, der vises for eleverne');
select is(jsonb_array_length(public.staff_theory_lessons((select school from ids)) -> 0 -> 'lessons'), 1, 'Kladder er ikke med');
select is(jsonb_array_length(public.staff_theory_lesson((select school from ids), (select t_cd from ids), 'C') -> 'pages'), 1,
  'Siden kun for D vises ikke i C');
select throws_ok($$select public.staff_theory_lesson((select school from ids), (select t_cd from ids), 'D')$$, '42501', null,
  'En kategori, der ikke vises for eleverne, kan ikke åbnes');
select throws_ok($$select public.staff_theory_lesson((select school from ids), (select t_draft from ids), 'C')$$, '42501', null,
  'En kladde kan ikke åbnes');

select pg_temp.login((select emil::text from ids));
select throws_ok($$select public.staff_theory_lessons((select school from ids))$$, '42501', null, 'En elev har ikke lærerens visning');

-- Admin lukker Undervisning for kontoret.
reset role;
insert into public.area_access (school_id, role, area, allowed) select school, 'office', 'undervisning', false from ids
on conflict (school_id, role, area) do update set allowed = false;
set local role authenticated;
select pg_temp.login((select ole::text from ids));
select throws_ok($$select public.staff_theory_lessons((select school from ids))$$, '42501', null, 'Uden adgang til Undervisning ingen lektioner');
select throws_ok($$select public.staff_theory_lesson((select school from ids), (select t_cd from ids), 'C')$$, '42501', null,
  'Uden adgang til Undervisning kan en lektion ikke åbnes');

select * from finish();
rollback;
