-- Kursusmodul (Prompt B, trin 1, 19. dec. 2026): kun deltagere ser kurset og læser kapitlerne; låste øveprøver kan ikke startes,
-- og det rigtige svar kommer først efter aflevering; færdigmelding skjuler kurset; kun admin fortryder;
-- resultater ses kun af skolens personale; kun delt indhold i skabeloner; anonymisering efter 3 år.
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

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

-- Id'er fra seed: forløbet "Taxi uge 51" og dets indhold.
create temporary table ids as
select
  (select id from public.training_run_items where run_id = '00000000-0000-4000-f200-000000000011' and kind = 'chapter') as chap,
  (select id from public.training_run_items where run_id = '00000000-0000-4000-f200-000000000011' and kind = 'document') as doc,
  (select id from public.training_run_items where run_id = '00000000-0000-4000-f200-000000000011' and quiz_id = '00000000-0000-4000-f100-000000000021') as p1,
  (select id from public.training_run_items where run_id = '00000000-0000-4000-f200-000000000011' and quiz_id = '00000000-0000-4000-f100-000000000022') as p2;
grant select on ids to authenticated;
create temporary table scratch (k text primary key, v jsonb);
grant all on scratch to authenticated;

select is((select count(*)::int from public.categories where school_id = '00000000-0000-4000-b000-000000000001'), 5,
  'En ny skole får de fem kategorier');
select is((select count(*)::int from public.training_run_items where run_id = '00000000-0000-4000-f200-000000000011'), 4,
  'Forløbet fik en kopi af skabelonens indhold');
select is((select locked from public.training_run_items where id = (select p2 from ids)), true, 'Øveprøver er låst fra start');
select is((select locked from public.training_run_items where id = (select doc from ids)), false, 'Dokumenter er åbne fra start');

set local role authenticated;

-- ---------------------------------------------------------------------------
-- Eleven på forløbet (Emil)
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-4000-a100-000000000031');
select is(jsonb_array_length(public.student_trainings('00000000-0000-4000-a000-000000000001')), 1, 'Emil ser sit kursus');
select is((select count(*)::int from public.training_runs), 0, 'Eleven kan ikke læse forløbene direkte');
select is((select count(*)::int from public.practice_attempts), 0, 'Eleven kan ikke læse forsøgene direkte');
select is(jsonb_array_length(public.student_training_chapter((select chap from ids)) -> 'pages'), 2,
  'Emil læser kapitlet med to sider');
select is((public.student_trainings('00000000-0000-4000-a000-000000000001') -> 0 -> 'items' -> 0 ->> 'read')::boolean, false,
  'Kapitlet er åbnet, men ikke læst endnu');
select lives_ok(format('select public.student_training_chapter_read(%L)', (select chap from ids)), 'Emil når sidste side');
select is((public.student_trainings('00000000-0000-4000-a000-000000000001') -> 0 -> 'items' -> 0 ->> 'read')::boolean, true,
  'Kapitlet står som læst');
select is(public.student_training_open((select doc from ids)) ->> 'title', 'Teori: Færdselsregler for taxi', 'Emil åbner dokumentet');
select throws_ok(format('select public.student_practice_start(%L)', (select p2 from ids)),
  '42501', 'Øveprøven er ikke låst op endnu.', 'En låst øveprøve kan ikke startes');

insert into scratch select 'start', public.student_practice_start((select p1 from ids));
select ok(not ((select v from scratch where k = 'start') -> 'questions' -> 0 ? 'correct'),
  'Spørgsmålene kommer uden det rigtige svar');
select is(jsonb_array_length((select v from scratch where k = 'start') -> 'questions'), 2, 'Øveprøve 1 har to spørgsmål');
select ok((select v from scratch where k = 'start') -> 'questions' -> 0 ? 'answer_images', 'Svarbillederne kommer med');
insert into scratch select 'finish', public.student_practice_finish(
  ((select v from scratch where k = 'start') ->> 'attempt_id')::uuid,
  jsonb_build_object('00000000-0000-4000-f100-000000000031', 0, '00000000-0000-4000-f100-000000000032', 2));
select is(((select v from scratch where k = 'finish') ->> 'score')::int, 1, 'Ét rigtigt svar giver 1 point');
select is(((select v from scratch where k = 'finish') -> 'review' -> 0 ->> 'correct')::int, 0,
  'Gennemgangen viser det rigtige svar efter aflevering');
select throws_ok(format('select public.student_practice_finish(%L, ''{}'')', (select v from scratch where k = 'start') ->> 'attempt_id'),
  '23514', 'Forsøget er allerede afleveret.', 'Et forsøg kan kun afleveres én gang');
select is((public.student_trainings('00000000-0000-4000-a000-000000000001') -> 0 -> 'items' -> 2 ->> 'best_score')::int, 1,
  'Emil ser sin bedste score');

-- ---------------------------------------------------------------------------
-- Elev, der ikke er med (Freja)
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-4000-a100-000000000032');
select is(jsonb_array_length(public.student_trainings('00000000-0000-4000-a000-000000000001')), 0, 'Freja ser ikke kurset');
select throws_ok(format('select public.student_practice_start(%L)', (select p1 from ids)),
  '42501', 'Øveprøven findes ikke.', 'Freja kan ikke starte øveprøven');
select throws_ok(format('select public.student_training_open(%L)', (select doc from ids)),
  '42501', 'Dokumentet findes ikke.', 'Freja kan ikke åbne dokumentet');
select throws_ok(format('select public.student_training_chapter(%L)', (select chap from ids)),
  '42501', 'Kapitlet findes ikke.', 'Freja kan ikke læse kapitlet');

-- ---------------------------------------------------------------------------
-- Personalet: lås op, resultater, skabeloner
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-4000-a100-000000000012');
select lives_ok(format('select public.training_unlock(%L, true)', (select p2 from ids)), 'Læreren låser øveprøve 2 op for holdet');
select is((select unlocked_by_name from public.training_run_items where id = (select p2 from ids)), 'Mette Hansen',
  'Det gemmes, hvem der låste op');
select is((select count(*)::int from public.practice_attempts where student_id = '00000000-0000-4000-ad00-000000000031'), 1,
  'Personalet ser elevens forsøg');
insert into public.quizzes (id, school_id, title)
values ('00000000-0000-4000-f100-000000000029', '00000000-0000-4000-a000-000000000001', 'Mettes egen quiz');
select throws_ok(
  $$insert into public.training_template_items (school_id, template_id, kind, quiz_id)
    values ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-f200-000000000001', 'practice', '00000000-0000-4000-f100-000000000029')$$,
  '23514', 'Vælg en quiz, der er delt med de andre lærere.', 'En privat quiz kan ikke bruges i en skabelon');
select pg_temp.login('00000000-0000-4000-a100-000000000011');
select throws_ok($$delete from public.quizzes where id = '00000000-0000-4000-f100-000000000021'$$,
  '23503', null, 'Ejeren kan ikke slette en quiz, der bruges i et kursus');

select pg_temp.login('00000000-0000-4000-b100-000000000001');
select is((select count(*)::int from public.practice_attempts), 0, 'Admin på en anden skole ser ingen resultater');
select is((select count(*)::int from public.training_runs), 0, 'Admin på en anden skole ser ingen forløb');

-- ---------------------------------------------------------------------------
-- Meld færdigt og fortryd
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-4000-a100-000000000012');
select lives_ok($$select public.training_finish('00000000-0000-4000-f200-000000000011')$$, 'Læreren melder kurset færdigt');
select throws_ok($$update public.training_runs set finished_at = null where id = '00000000-0000-4000-f200-000000000011'$$,
  '42501', null, 'Færdigmeldingen kan ikke rettes direkte');
select throws_ok($$select public.training_reopen('00000000-0000-4000-f200-000000000011')$$,
  '42501', 'Kun admin kan fortryde en færdigmelding.', 'Læreren kan ikke fortryde');

select pg_temp.login('00000000-0000-4000-a100-000000000031');
select is(jsonb_array_length(public.student_trainings('00000000-0000-4000-a000-000000000001')), 0,
  'Kurset forsvinder for eleven, når det er meldt færdigt');

select pg_temp.login('00000000-0000-4000-a100-000000000001');
select lives_ok($$select public.training_reopen('00000000-0000-4000-f200-000000000011')$$, 'Admin fortryder færdigmeldingen');

-- Opbevaring: 3 år efter færdigmelding fjernes eleven.
reset role;
update public.training_runs set finished_at = now() - interval '4 years' where id = '00000000-0000-4000-f200-000000000011';
select is(public.training_anonymize(), 1, 'Forsøg på forløb, der blev meldt færdige for over 3 år siden, anonymiseres');
select is((select count(*)::int from public.training_participants where run_id = '00000000-0000-4000-f200-000000000011'), 0,
  'Deltagerlisten fjernes efter 3 år');

select * from finish();
rollback;
