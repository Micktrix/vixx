-- Kurser (Prompt B, forenklet 19. dec. 2026): kategorien er kurset med kapitler og øveprøver; holdet bruger indholdet.
-- Kun deltagere ser holdet og læser kapitlerne; låste øveprøver kan ikke startes, og det rigtige svar kommer først efter
-- aflevering; færdigmelding skjuler holdet; kun admin fortryder og retter kategorier; resultater ses kun af skolens
-- personale; en kategori med hold kan ikke slettes; anonymisering efter 3 år.
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

insert into public.schools (id, name) values ('00000000-0000-4000-b000-000000000001', 'Anden Køreskole');
insert into auth.users (id, aud, role, phone)
values ('00000000-0000-4000-b100-000000000001', 'authenticated', 'authenticated', '4530000001');
insert into public.profiles (id, full_name, phone) values ('00000000-0000-4000-b100-000000000001', 'Admin B', '+4530000001');
insert into public.school_members (school_id, user_id, role)
values ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000001', 'admin');

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.login(text) to authenticated;

-- Id'er fra seed: holdet "Taxi uge 51", kapitlet "Lastsikring" og øveprøve 1 (låst op) og 2 (låst).
create temporary table ids as
select '00000000-0000-4000-f200-000000000011'::uuid as run,
       '00000000-0000-4000-f200-000000000021'::uuid as chap,
       '00000000-0000-4000-f200-000000000031'::uuid as t1,
       '00000000-0000-4000-f200-000000000032'::uuid as t2,
       (select id from public.categories where school_id = '00000000-0000-4000-a000-000000000001' and name = 'Taxi') as taxi,
       (select id from public.categories where school_id = '00000000-0000-4000-a000-000000000001' and name = 'Bus') as bus;
grant select on ids to authenticated;
create temporary table scratch (k text primary key, v jsonb);
grant all on scratch to authenticated;

select is((select string_agg(name, ',' order by sort_order) from public.categories
           where school_id = '00000000-0000-4000-b000-000000000001'), 'Taxi,BAB,Varebil,Lastbil,Bus,Trailer',
  'En ny skole får de seks kategorier');

set local role authenticated;

-- ---------------------------------------------------------------------------
-- Eleven på holdet (Emil)
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-4000-a100-000000000031');
insert into scratch select 'mine', public.student_trainings('00000000-0000-4000-a000-000000000001');
select is(jsonb_array_length((select v from scratch where k = 'mine')), 1, 'Emil ser sit hold');
select is((select v from scratch where k = 'mine') -> 0 ->> 'category', 'Taxi', 'Holdet viser kategorien');
select is(jsonb_array_length((select v from scratch where k = 'mine') -> 0 -> 'tests'), 2, 'Emil ser kursets to øveprøver');
select is(((select v from scratch where k = 'mine') -> 0 -> 'tests' -> 1 ->> 'open')::boolean, false, 'Øveprøve 2 er låst');
select is((select count(*)::int from public.training_runs), 0, 'Eleven kan ikke læse holdene direkte');
select is((select count(*)::int from public.training_questions), 0, 'Eleven kan ikke læse spørgsmålene (med svar) direkte');
select is(jsonb_array_length(public.student_training_chapter((select run from ids), (select chap from ids)) -> 'pages'), 2,
  'Emil læser kapitlet med to sider');
select is((public.student_trainings('00000000-0000-4000-a000-000000000001') -> 0 -> 'chapters' -> 0 ->> 'read')::boolean, false,
  'Kapitlet er åbnet, men ikke læst endnu');
select lives_ok(format('select public.student_training_chapter_read(%L, %L)', (select run from ids), (select chap from ids)),
  'Emil når sidste side');
select is((public.student_trainings('00000000-0000-4000-a000-000000000001') -> 0 -> 'chapters' -> 0 ->> 'read')::boolean, true,
  'Kapitlet står som læst');
select throws_ok(format('select public.student_practice_start(%L, %L)', (select run from ids), (select t2 from ids)),
  '42501', 'Øveprøven er ikke låst op endnu.', 'En låst øveprøve kan ikke startes');

insert into scratch select 'start', public.student_practice_start((select run from ids), (select t1 from ids));
select ok(not ((select v from scratch where k = 'start') -> 'questions' -> 0 ? 'correct'),
  'Spørgsmålene kommer uden det rigtige svar');
select is(jsonb_array_length((select v from scratch where k = 'start') -> 'questions'), 2, 'Øveprøve 1 har to spørgsmål');
select ok((select v from scratch where k = 'start') -> 'questions' -> 0 ? 'answer_images', 'Svarbillederne kommer med');
insert into scratch select 'finish', public.student_practice_finish(
  ((select v from scratch where k = 'start') ->> 'attempt_id')::uuid,
  jsonb_build_object('00000000-0000-4000-f200-000000000041', 0, '00000000-0000-4000-f200-000000000042', 2));
select is(((select v from scratch where k = 'finish') ->> 'score')::int, 1, 'Ét rigtigt svar giver 1 point');
select is(((select v from scratch where k = 'finish') -> 'review' -> 0 ->> 'correct')::int, 0,
  'Gennemgangen viser det rigtige svar efter aflevering');
select throws_ok(format('select public.student_practice_finish(%L, ''{}'')', (select v from scratch where k = 'start') ->> 'attempt_id'),
  '23514', 'Forsøget er allerede afleveret.', 'Et forsøg kan kun afleveres én gang');
select is((public.student_trainings('00000000-0000-4000-a000-000000000001') -> 0 -> 'tests' -> 0 ->> 'best_score')::int, 1,
  'Emil ser sin bedste score');

-- ---------------------------------------------------------------------------
-- Elev, der ikke er med (Freja)
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-4000-a100-000000000032');
select is(jsonb_array_length(public.student_trainings('00000000-0000-4000-a000-000000000001')), 0, 'Freja ser ikke holdet');
select throws_ok(format('select public.student_practice_start(%L, %L)', (select run from ids), (select t1 from ids)),
  '42501', 'Øveprøven findes ikke.', 'Freja kan ikke starte øveprøven');
select throws_ok(format('select public.student_training_chapter(%L, %L)', (select run from ids), (select chap from ids)),
  '42501', 'Kapitlet findes ikke.', 'Freja kan ikke læse kapitlet');

-- ---------------------------------------------------------------------------
-- Personalet: indhold, lås op, resultater, kategorier
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-4000-a100-000000000012');
select lives_ok(format('select public.training_unlock(%L, %L, true)', (select run from ids), (select t2 from ids)),
  'Læreren låser øveprøve 2 op for holdet');
select is((select unlocked_by_name from public.training_unlocks where test_id = (select t2 from ids)), 'Mette Hansen',
  'Det gemmes, hvem der låste op');
select is((select count(*)::int from public.practice_attempts where student_id = '00000000-0000-4000-ad00-000000000031'), 1,
  'Personalet ser elevens forsøg');
select throws_ok(
  format($$insert into public.training_questions (school_id, test_id, text, answers, correct, image_path)
    values ('00000000-0000-4000-a000-000000000001', %L, 'Hvad?', array['Ja', 'Nej'], 0, 'andet/billede.png')$$, (select t1 from ids)),
  '23514', 'Billedet hører ikke til kurset.', 'Et billede skal ligge i kursets egen mappe');
select throws_ok($$insert into public.categories (school_id, name) values ('00000000-0000-4000-a000-000000000001', 'Kran')$$,
  '42501', null, 'Læreren kan ikke oprette kategorier');
select throws_ok(format('select public.training_unlock(%L, gen_random_uuid(), true)', (select run from ids)),
  '23514', 'Øveprøven hører ikke til holdets kursus.', 'Kun kursets egne øveprøver kan låses op');

select throws_ok(format($$update public.training_chapter_pages set video_id = 'https://youtu.be/x' where chapter_id = %L$$, (select chap from ids)),
  '23514', null, 'Kun et YouTube-id kan gemmes som video');
select lives_ok(format($$update public.training_chapter_pages set video_id = 'dQw4w9WgXcQ' where chapter_id = %L$$, (select chap from ids)),
  'Læreren sætter en YouTube-video på kapitlets sider');
select pg_temp.login('00000000-0000-4000-a100-000000000031');
select is(public.student_training_chapter((select run from ids), (select chap from ids)) -> 'pages' -> 0 ->> 'video_id', 'dQw4w9WgXcQ',
  'Eleven får videoen med siden');

select pg_temp.login('00000000-0000-4000-a100-000000000001');
select throws_ok(format('delete from public.categories where id = %L', (select taxi from ids)),
  '23503', null, 'En kategori med hold kan ikke slettes');
select lives_ok(format('update public.categories set active = false where id = %L', (select taxi from ids)),
  'Admin skjuler kategorien');
select lives_ok(format('delete from public.categories where id = %L', (select bus from ids)), 'Admin sletter en ubrugt kategori');

select pg_temp.login('00000000-0000-4000-b100-000000000001');
select is((select count(*)::int from public.practice_attempts) + (select count(*)::int from public.training_runs), 0,
  'Admin på en anden skole ser ingen hold eller resultater');

-- ---------------------------------------------------------------------------
-- Meld færdigt og fortryd
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-4000-a100-000000000012');
select lives_ok($$select public.training_finish('00000000-0000-4000-f200-000000000011')$$, 'Læreren melder holdet færdigt');
select throws_ok($$select public.training_reopen('00000000-0000-4000-f200-000000000011')$$,
  '42501', 'Kun admin kan fortryde en færdigmelding.', 'Læreren kan ikke fortryde');

select pg_temp.login('00000000-0000-4000-a100-000000000031');
select is(jsonb_array_length(public.student_trainings('00000000-0000-4000-a000-000000000001')), 0,
  'Holdet forsvinder for eleven, når det er meldt færdigt');

-- Opbevaring: 3 år efter færdigmelding fjernes eleven.
reset role;
update public.training_runs set finished_at = now() - interval '4 years' where id = '00000000-0000-4000-f200-000000000011';
select is(public.training_anonymize(), 1, 'Forsøg på hold, der blev meldt færdige for over 3 år siden, anonymiseres');

select * from finish();
rollback;
