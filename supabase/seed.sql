-- Testdata til lokal udvikling. Køres automatisk af `npm run db:reset`.
-- Kun opdigtede personer og testpriser. Alle testbrugere har koden: Test1234!
-- Datoer er relative til i dag, så kalenderen altid har noget at vise.
--
-- Faste id'er (bruges også af tests i supabase/tests):
--   skole            00000000-0000-4000-a000-000000000001
--   brugere          00000000-0000-4000-a100-0000000000NN  (01 admin, 02 kontor, 11–19 lærere)
--   lærere           00000000-0000-4000-a200-0000000000NN  (01 og 11–19, samme NN som brugeren;
--                    Anne Admin er både admin og lærer, og platform-ejer)
--   elever           brugere 31–32; elev-id'er 00000000-0000-4000-ad00-0000000000NN, hold …ac00-…01,
--                    forløb …ab00-…11 (C)

-- ---------------------------------------------------------------------------
-- Brugere (auth) og profiler
-- ---------------------------------------------------------------------------
create temporary table seed_people (nn text, full_name text, phone text, role public.app_role);
insert into seed_people values
  ('01', 'Anne Admin',        '+4520000001', 'admin'),
  ('02', 'Ole Kontor',        '+4520000002', 'office'),
  ('11', 'Lars Jensen',       '+4520000011', 'instructor'),
  ('12', 'Mette Hansen',      '+4520000012', 'instructor'),
  ('13', 'Søren Nielsen',     '+4520000013', 'instructor'),
  ('14', 'Pia Andersen',      '+4520000014', 'instructor'),
  ('15', 'Jens Pedersen',     '+4520000015', 'instructor'),
  ('16', 'Hanne Christensen', '+4520000016', 'instructor'),
  ('17', 'Mads Larsen',       '+4520000017', 'instructor'),
  ('18', 'Karin Sørensen',    '+4520000018', 'instructor'),
  ('19', 'Bo Rasmussen',      '+4520000019', 'instructor'),
  -- Elever (ingen rolle på skolen; de ligger i tabellen students).
  ('31', 'Emil Elev',         '+4520000031', null),
  ('32', 'Freja Elev',        '+4520000032', null),
  ('33', 'Bent Elev',         '+4520000033', null);

-- Login sker med telefon + kode via en intern adresse (se src/lib/auth/login-identity.ts):
-- +4520000011 -> 4520000011@login.vixx.dk. Telefonnummeret gemmes også, så SMS-kode kan slås til senere.
insert into auth.users (
  instance_id, id, aud, role, email, email_confirmed_at, phone, phone_confirmed_at, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000',
  ('00000000-0000-4000-a100-0000000000' || nn)::uuid,
  'authenticated', 'authenticated',
  substr(phone, 2) || '@login.vixx.dk', now(),
  substr(phone, 2), now(),                            -- auth gemmer telefon uden "+"
  extensions.crypt('Test1234!', extensions.gen_salt('bf')),
  '{"provider": "email", "providers": ["email", "phone"]}', '{}',
  now(), now(), '', '', '', ''
from seed_people;

insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
select
  ('00000000-0000-4000-a100-0000000000' || nn),
  ('00000000-0000-4000-a100-0000000000' || nn)::uuid,
  jsonb_build_object(
    'sub', '00000000-0000-4000-a100-0000000000' || nn,
    'email', substr(phone, 2) || '@login.vixx.dk',
    'email_verified', true
  ),
  'email', now(), now()
from seed_people;

insert into public.profiles (id, full_name, phone, must_change_password)
select ('00000000-0000-4000-a100-0000000000' || nn)::uuid, full_name, phone, false
from seed_people;

-- ---------------------------------------------------------------------------
-- Skole og medlemskaber
-- ---------------------------------------------------------------------------
insert into public.schools (id, name, lesson_minutes, pay_period_start_day, contact_phone, cvr, address)
values ('00000000-0000-4000-a000-000000000001', 'Testkøreskolen', 45, 21, '+4570000000', '12345678', 'Testvej 1, 8000 Aarhus C');

insert into public.school_members (school_id, user_id, role)
select '00000000-0000-4000-a000-000000000001', ('00000000-0000-4000-a100-0000000000' || nn)::uuid, role
from seed_people
where role is not null;

-- ---------------------------------------------------------------------------
-- Ydelser (navn, sats og løndel)
-- ---------------------------------------------------------------------------
-- (id-endelse, navn, løndel, testsats i kr.)
-- Løndele er pladsholdere, indtil vi har skolens Dataløn-importfil.
create temporary table seed_services (nn text, name text, payroll text, kr int);
insert into seed_services values
  ('01', 'Amu C',          'TEST-101', 260),
  ('02', 'Amu CE',         'TEST-101', 280),
  ('03', 'Aften Amu C/E',  'TEST-101', 310),
  ('04', 'Amu teori C',    'TEST-102', 230),
  ('05', 'B teori',        'TEST-103', 180),
  ('06', 'B privat',       'TEST-104', 220),
  ('07', 'C privat',       'TEST-104', 250),
  ('08', 'Manøvre B',      'TEST-105', 200),
  ('09', 'Glatbane B',     'TEST-105', 240),
  ('10', 'Køreprøve B',    'TEST-105', 220),
  ('11', 'Rybners C',      'TEST-105', 260);

insert into public.services (id, school_id, name, payroll_code)
select
  ('00000000-0000-4000-a500-0000000000' || nn)::uuid,
  '00000000-0000-4000-a000-000000000001',
  name,
  payroll
from seed_services;

-- Sats gældende fra 1. januar i år, og en stigning fra næste måned på B privat.
insert into public.service_prices (school_id, service_id, valid_from, amount_ore)
select
  '00000000-0000-4000-a000-000000000001',
  ('00000000-0000-4000-a500-0000000000' || nn)::uuid,
  date_trunc('year', current_date)::date,
  kr * 100
from seed_services;

insert into public.service_prices (school_id, service_id, valid_from, amount_ore)
values (
  '00000000-0000-4000-a000-000000000001',
  '00000000-0000-4000-a500-000000000006',
  (date_trunc('month', current_date) + interval '1 month')::date,
  23500
);

-- ---------------------------------------------------------------------------
-- Lærere
-- ---------------------------------------------------------------------------
insert into public.instructors (
  id, school_id, user_id, employee_number, is_guest, guest_company, availability,
  city, employed_from, instructor_license_expires
)
select
  ('00000000-0000-4000-a200-0000000000' || nn)::uuid,
  '00000000-0000-4000-a000-000000000001',
  ('00000000-0000-4000-a100-0000000000' || nn)::uuid,
  case when nn = '19' then null else '1' || nn end,
  nn = '19',
  case when nn = '19' then 'Rasmussen Kørsel ApS' end,
  case when nn = '18' then 'on_request' else 'fixed' end::public.availability_mode,
  'Testby',
  date '2020-01-01' + (nn::int * 37),
  current_date + (nn::int * 40)
from seed_people
where role = 'instructor' or nn = '01';  -- Anne Admin underviser også (flere roller)

-- Lars har egen sats på Amu C.
insert into public.instructor_prices (school_id, instructor_id, service_id, amount_ore)
values ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a200-000000000011', '00000000-0000-4000-a500-000000000001', 27000);

-- ---------------------------------------------------------------------------
-- Lokaler og køretøjer
-- ---------------------------------------------------------------------------
insert into public.resources (id, school_id, kind, name) values
  ('00000000-0000-4000-a600-000000000001', '00000000-0000-4000-a000-000000000001', 'room',    'Lokale 1'),
  ('00000000-0000-4000-a600-000000000002', '00000000-0000-4000-a000-000000000001', 'room',    'Lokale 2'),
  ('00000000-0000-4000-a600-000000000003', '00000000-0000-4000-a000-000000000001', 'vehicle', 'Personbil 1'),
  ('00000000-0000-4000-a600-000000000004', '00000000-0000-4000-a000-000000000001', 'vehicle', 'Lastbil 1'),
  ('00000000-0000-4000-a600-000000000005', '00000000-0000-4000-a000-000000000001', 'vehicle', 'Lastbil med trailer');

-- ---------------------------------------------------------------------------
-- Lønperioder (21.–20.): to tilbage, nuværende og næste. Kun den ældste er låst, så "i går" og de seneste uger
-- aldrig ligger i en låst periode (ellers fejler testene i dagene efter den 21.).
-- ---------------------------------------------------------------------------
insert into public.pay_periods (school_id, starts_on, ends_on, locked, locked_at)
select
  '00000000-0000-4000-a000-000000000001',
  p.starts_on,
  (p.starts_on + interval '1 month' - interval '1 day')::date,
  p.offset_months < -1,
  case when p.offset_months < -1 then now() end
from (
  select
    o as offset_months,
    (date_trunc('month', current_date - 20) + make_interval(months => o) + interval '20 days')::date as starts_on
  from generate_series(-2, 1) o
) p;

-- ---------------------------------------------------------------------------
-- Lektioner, registreringer, fravær, ferie og "Kan arbejde"
-- ---------------------------------------------------------------------------
insert into public.scheduled_lessons (school_id, instructor_id, service_id, lesson_date, start_time, lesson_count, student_name, origin) values
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a200-000000000011', '00000000-0000-4000-a500-000000000001', current_date - 2, '08:00', 3, 'Test Elev A', 'office'),
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a200-000000000011', '00000000-0000-4000-a500-000000000001', current_date - 1, '08:00', 4, 'Test Elev A', 'office'),
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a200-000000000011', '00000000-0000-4000-a500-000000000002', current_date,     '08:00', 3, 'Test Elev B', 'office'),
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a200-000000000011', '00000000-0000-4000-a500-000000000001', current_date + 1, '10:00', 2, null,          'instructor'),
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a200-000000000012', '00000000-0000-4000-a500-000000000006', current_date - 1, '08:00', 2, 'Test Elev C', 'office'),
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a200-000000000012', '00000000-0000-4000-a500-000000000008', current_date,     '12:00', 2, 'Test Elev D', 'office'),
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a200-000000000013', '00000000-0000-4000-a500-000000000011', current_date + 2, '08:00', 4, null,          'office');

-- Registreringer: godkendt (med låst pris), afventer, afvist og en uplanlagt.
insert into public.registrations (
  school_id, instructor_id, service_id, scheduled_lesson_id, lesson_date, start_time, lesson_count,
  student_name, status, decision_comment, decided_by, decided_at, locked_unit_price_ore
)
select
  '00000000-0000-4000-a000-000000000001', l.instructor_id, l.service_id, l.id, l.lesson_date, l.start_time,
  l.lesson_count, l.student_name, 'approved', null,
  '00000000-0000-4000-a100-000000000002', now(), 27000
from public.scheduled_lessons l
where l.instructor_id = '00000000-0000-4000-a200-000000000011' and l.lesson_date = current_date - 2;

insert into public.registrations (
  school_id, instructor_id, service_id, scheduled_lesson_id, lesson_date, start_time, lesson_count, student_name
)
select
  '00000000-0000-4000-a000-000000000001', l.instructor_id, l.service_id, l.id, l.lesson_date, l.start_time,
  l.lesson_count - 1, l.student_name                  -- afvigelse: planlagt 4, registreret 3
from public.scheduled_lessons l
where l.instructor_id = '00000000-0000-4000-a200-000000000011' and l.lesson_date = current_date - 1;

insert into public.registrations (
  school_id, instructor_id, service_id, scheduled_lesson_id, lesson_date, start_time, lesson_count,
  student_name, status, decision_comment, decided_by, decided_at
)
select
  '00000000-0000-4000-a000-000000000001', l.instructor_id, l.service_id, l.id, l.lesson_date, l.start_time,
  l.lesson_count, l.student_name, 'rejected', 'Forkert ydelse – skal være Manøvre B.',
  '00000000-0000-4000-a100-000000000002', now()
from public.scheduled_lessons l
where l.instructor_id = '00000000-0000-4000-a200-000000000012' and l.lesson_date = current_date - 1;

insert into public.registrations (school_id, instructor_id, service_id, lesson_date, start_time, lesson_count, note)
values ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a200-000000000014', '00000000-0000-4000-a500-000000000005',
        current_date - 1, '16:00', 2, 'Uplanlagt teori');

insert into public.absences (school_id, instructor_id, absence_date, start_time, hours, reason, note)
values ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a200-000000000015', current_date, '08:00', 8, 'sick', null);

insert into public.holidays (school_id, instructor_id, from_date, to_date, note, status) values
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a200-000000000016', current_date + 14, current_date + 18, 'Efterårsferie', 'pending'),
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a200-000000000017', current_date + 30, current_date + 34, null, 'approved');

insert into public.availability (school_id, instructor_id, available_date, start_time, end_time) values
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a200-000000000018', current_date + 1, '08:00', '14:00'),
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a200-000000000018', current_date + 3, '12:00', '18:00');

insert into public.bookings (school_id, resource_id, booking_date, start_time, minutes, title, instructor_id)
values ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a600-000000000001', current_date + 1, '17:00', 180, 'Teoriaften', '00000000-0000-4000-a200-000000000014');

insert into public.messages (school_id, recipient_instructor_id, body, sent_by) values
  ('00000000-0000-4000-a000-000000000001', null, 'Velkommen til Vixx. Husk at registrere dine lektioner samme dag.', '00000000-0000-4000-a100-000000000002'),
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a200-000000000012', 'Din registrering fra i går er afvist – se kommentaren.', '00000000-0000-4000-a100-000000000002');

-- Anne Admin er også platform-ejer (kan oprette nye skoler under /platform).
insert into public.platform_owners (user_id) values ('00000000-0000-4000-a100-000000000001');

-- Seed skal ikke fremstå som ændringer i loggen.
truncate public.audit_log;

drop table seed_people, seed_services;

-- ---------------------------------------------------------------------------
-- Elevdelen: et C-forløb (modulplan), et hold og to elever
-- ---------------------------------------------------------------------------
-- Skolen har de faste forløb B, C, C/E, D (Færdselsstyrelsens plan 1.1), EU og Taxa; de oprettes automatisk med
-- skolen (ombygningen 21. nov. 2026).

-- Lars har tegnet sin underskrift (trin E8: den sættes på modulplanen).
insert into public.instructor_signatures (school_id, user_id, strokes)
values ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a100-000000000011',
        'M 40 140 L 70 60 L 100 140 L 130 80 L 160 130 L 200 70 L 230 120 L 260 90 L 300 130 L 340 80 L 380 120 L 420 100 L 480 110 M 60 165 L 500 150');

-- Bent er B-elev på modulplanen (uden hold). Lars har talt modul 1 og 2 op (trin E8, del 3).
insert into public.students (id, school_id, user_id, course_id, service_id)
select '00000000-0000-4000-ad00-000000000033', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a100-000000000033',
       c.id, '00000000-0000-4000-a500-000000000001'
from public.courses c where c.name = 'B' and c.school_id = '00000000-0000-4000-a000-000000000001';
update public.students set address = 'Elevvej 7, 8000 Aarhus C' where id = '00000000-0000-4000-ad00-000000000033';
insert into public.module_signoffs (school_id, student_id, course_module_id, kind, lesson_count, dark, instructor_id, instructor_name, signed_by, lesson_date)
select '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-ad00-000000000033', m.id, v.kind::public.course_lesson_kind, v.n, false,
       '00000000-0000-4000-a200-000000000011', 'Lars Jensen', '00000000-0000-4000-a100-000000000011', current_date - v.days_ago
from (values (1, 'theory', 4, 10), (1, 'theory', 3, 8), (2, 'theory', 2, 3), (2, 'driving', 2, 1)) v (module, kind, n, days_ago)
join public.course_modules m on m.number = v.module
join public.courses c on c.id = m.course_id and c.name = 'B' and c.school_id = '00000000-0000-4000-a000-000000000001';

-- Bent er med i forsøgsordningen med manuelt gear (kode 78); kørslen i modul 2 var i manuelt gear (del 5).
update public.students set manual_gear = true where id = '00000000-0000-4000-ad00-000000000033';
update public.module_signoffs set manual_gear = true
where student_id = '00000000-0000-4000-ad00-000000000033' and kind = 'driving';

-- Lars har afsluttet Bents modul 1 (trin E8, del 4).
insert into public.module_completions (school_id, student_id, course_module_id, completed_on, instructor_id, instructor_name, completed_by, declaration)
select '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-ad00-000000000033', m.id, current_date - 8,
       '00000000-0000-4000-a200-000000000011', 'Lars Jensen', '00000000-0000-4000-a100-000000000011', true
from public.course_modules m join public.courses c on c.id = m.course_id
where c.name = 'B' and c.school_id = '00000000-0000-4000-a000-000000000001' and m.number = 1;

insert into public.teams (id, school_id, name, course_id, starts_on)
values ('00000000-0000-4000-ac00-000000000001', '00000000-0000-4000-a000-000000000001', 'C-hold uge 48',
        (select id from public.courses where kind = 'C' and school_id = '00000000-0000-4000-a000-000000000001'), current_date - 3);
-- Lars er undervisende kørelærer på C-holdet (kommer øverst på elevernes modulplan).
insert into public.plan_teachers (school_id, team_id, instructor_id)
values ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-ac00-000000000001', '00000000-0000-4000-a200-000000000011');

insert into public.students (id, school_id, user_id, team_id, course_id, service_id) values
  ('00000000-0000-4000-ad00-000000000031', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a100-000000000031',
   '00000000-0000-4000-ac00-000000000001', (select id from public.courses where kind = 'C' and school_id = '00000000-0000-4000-a000-000000000001'), '00000000-0000-4000-a500-000000000001'),
  ('00000000-0000-4000-ad00-000000000032', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a100-000000000032',
   '00000000-0000-4000-ac00-000000000001', (select id from public.courses where kind = 'C' and school_id = '00000000-0000-4000-a000-000000000001'), '00000000-0000-4000-a500-000000000001');

-- Emil har Lars som fast lærer og må selv anmode om kørelektioner (trin E5). Freja har ingen.
update public.students set can_request = true where id = '00000000-0000-4000-ad00-000000000031';
-- Emil tager også EU Gods (trin E9).
update public.students set eu_course_id = (
  select id from public.courses where kind = 'EU_GODS' and school_id = '00000000-0000-4000-a000-000000000001')
where id = '00000000-0000-4000-ad00-000000000031';
insert into public.student_instructors (school_id, student_id, instructor_id)
values ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-ad00-000000000031', '00000000-0000-4000-a200-000000000011');

-- ---------------------------------------------------------------------------
-- Kursusmodul (Prompt B, trin 1): Taxi-kursus med et dokument og to øveprøver. Emil er med, Freja er ikke.
-- Id'er: mappe/materiale/quiz …f100-…, skabelon/forløb …f200-…
-- ---------------------------------------------------------------------------
insert into public.material_folders (id, school_id, name)
values ('00000000-0000-4000-f100-000000000001', '00000000-0000-4000-a000-000000000001', 'Taxi');
insert into public.materials (id, school_id, owner_id, owner_name, folder_id, title, kind, url, ready)
values ('00000000-0000-4000-f100-000000000011', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a100-000000000011',
        'Lars Jensen', '00000000-0000-4000-f100-000000000001', 'Teori: Færdselsregler for taxi', 'link',
        'https://www.retsinformation.dk/', true);
insert into public.quizzes (id, school_id, owner_id, owner_name, shared, title) values
  ('00000000-0000-4000-f100-000000000021', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a100-000000000011',
   'Lars Jensen', true, 'Taxi øveprøve 1'),
  ('00000000-0000-4000-f100-000000000022', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a100-000000000011',
   'Lars Jensen', true, 'Taxi øveprøve 2');
insert into public.quiz_questions (id, school_id, quiz_id, position, text, answers, correct) values
  ('00000000-0000-4000-f100-000000000031', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-f100-000000000021', 1,
   'Hvornår må taxameteret startes?', array['Når kunden sætter sig ind', 'Når turen er bestilt', 'Når bilen holder ved adressen'], 0),
  ('00000000-0000-4000-f100-000000000032', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-f100-000000000021', 2,
   'Skal kunden altid tilbydes en kvittering?', array['Ja', 'Nej', 'Kun ved kortbetaling'], 0),
  ('00000000-0000-4000-f100-000000000033', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-f100-000000000022', 1,
   'Må en taxi holde i et busstoppested for at sætte en kunde af?', array['Ja, kortvarigt', 'Nej, aldrig'], 0);

insert into public.training_templates (id, school_id, name, category_id, description, days)
select '00000000-0000-4000-f200-000000000001', '00000000-0000-4000-a000-000000000001', 'Taxi – grundkursus', c.id,
       'Tre dage med teori og øveprøver før den endelige prøve.', 3
from public.categories c where c.school_id = '00000000-0000-4000-a000-000000000001' and c.name = 'Taxi';
-- Kapitlet "Lastsikring" er skrevet i Vixx (to sider) og ligger først i kurset.
insert into public.training_chapters (id, school_id, title, category_id, created_by)
select '00000000-0000-4000-f200-000000000021', '00000000-0000-4000-a000-000000000001', 'Lastsikring', c.id,
       '00000000-0000-4000-a100-000000000011'
from public.categories c where c.school_id = '00000000-0000-4000-a000-000000000001' and c.name = 'Taxi';
insert into public.training_chapter_pages (school_id, chapter_id, position, heading, body) values
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-f200-000000000021', 1, 'Grundregler for bagage',
   E'Tung bagage placeres nederst og så tæt på bagsædet som muligt.\n\nLøse genstande må ikke kunne flytte sig ved en hård opbremsning.'),
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-f200-000000000021', 2, 'Kørestole og hjælpemidler',
   E'Kørestole fastgøres med de fire seler i bilens skinner.\n\nPassageren bruger altid sin egen sikkerhedssele.');
insert into public.training_template_items (school_id, template_id, kind, chapter_id, position, day)
values ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-f200-000000000001', 'chapter',
        '00000000-0000-4000-f200-000000000021', 0, 1);
insert into public.training_template_items (school_id, template_id, kind, material_id, quiz_id, position, day) values
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-f200-000000000001', 'document', '00000000-0000-4000-f100-000000000011', null, 1, 1),
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-f200-000000000001', 'practice', null, '00000000-0000-4000-f100-000000000021', 2, 1),
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-f200-000000000001', 'practice', null, '00000000-0000-4000-f100-000000000022', 3, 2);

insert into public.training_runs (id, school_id, template_id, name, starts_on, ends_on, created_by)
values ('00000000-0000-4000-f200-000000000011', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-f200-000000000001',
        'Taxi uge 51', current_date, current_date + 2, '00000000-0000-4000-a100-000000000011');
insert into public.training_participants (school_id, run_id, student_id, added_by)
values ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-f200-000000000011', '00000000-0000-4000-ad00-000000000031',
        '00000000-0000-4000-a100-000000000011');
-- Lars har låst øveprøve 1 op for holdet.
update public.training_run_items
set unlocked_at = now(), unlocked_by = '00000000-0000-4000-a100-000000000011', unlocked_by_name = 'Lars Jensen'
where run_id = '00000000-0000-4000-f200-000000000011' and quiz_id = '00000000-0000-4000-f100-000000000021';
