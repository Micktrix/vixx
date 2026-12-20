-- Teoribankens emner = Færdselsstyrelsens undervisningsplan (20. dec. 2026, Michael): én liste til både Undervisning
-- og Prøvebank. Afsnit 0–10 med de underafsnit, modulplanerne for C, C/E og D nævner; redaktørerne kan tilføje flere
-- underafsnit. Så kan elevens undervisning vises pr. modul (afsnittene står i modulplanen).
-- Det hidtidige indhold var testdata (Michael: "Slet dem, det er testdata"), så teoriens indhold og prøver slettes
-- først. Teorien er ikke i drift, så i drift sletter det intet. Billedfilerne i bucketten "theory" bliver liggende.
-- Rollback: supabase/rollback/20261220235500_theory_plan_topics.down.sql

delete from public.theory_attempts;
delete from public.theory_class_tests;
delete from public.theory_lessons;
delete from public.theory_statements;
delete from public.theory_images;
delete from public.theory_topics where parent_id is not null;
delete from public.theory_topics;

-- Samme nummer kun én gang.
create unique index theory_topics_number_idx on public.theory_topics (number) where number is not null;

insert into public.theory_topics (number, title, categories)
select v.number, v.title, '{C,CE,D}'
from (values
  ('0', 'Indledning'),
  ('1', 'Køretøjets indretning, udstyr og dokumenter'),
  ('2', 'Indledende øvelser på vej'),
  ('3', 'Køretøjers manøvreegenskaber'),
  ('4', 'Trafikantadfærd'),
  ('5', 'Vejforhold'),
  ('6', 'Grundregler for færdsel'),
  ('7', 'Udvidede øvelser på vej'),
  ('8', 'Særlige risikoforhold i trafikken'),
  ('9', 'Manøvrer på køreteknisk anlæg'),
  ('10', 'Regler og retningslinjer for kørekort')
) v(number, title);

insert into public.theory_topics (parent_id, number, title, categories)
select p.id, v.number, v.title, case when v.number = '7.19' then '{C,D}'::text[] else '{C,CE,D}'::text[] end
from (values
  ('7', '7.1', 'Igangsætning og standsning ved kørebanekant'),
  ('7', '7.2', 'Placering under ligeudkørsel'),
  ('7', '7.3', 'Hastighed under ligeudkørsel'),
  ('7', '7.4', 'Vognbaneskift og sammenfletning'),
  ('7', '7.5', 'Vending og baglænskørsel'),
  ('7', '7.6', 'Kørsel forbi holdende køretøjer, gående mv.'),
  ('7', '7.7', 'Møde'),
  ('7', '7.8', 'Kørsel foran eller efter andre'),
  ('7', '7.9', 'Overhaling'),
  ('7', '7.10', 'Kørsel i trafiksanerede områder'),
  ('7', '7.11', 'Fremkørsel mod kryds'),
  ('7', '7.12', 'Ligeudkørsel i kryds'),
  ('7', '7.13', 'Højresving i kryds'),
  ('7', '7.14', 'Venstresving i kryds'),
  ('7', '7.15', 'Kørsel i rundkørsel'),
  ('7', '7.16', 'Kørsel på motorvej'),
  ('7', '7.17', 'Kørsel ved siden af andre'),
  ('7', '7.18', 'Standsning og parkering'),
  ('7', '7.19', 'Kørsel i mørke og i lygtetændingstiden i øvrigt'),
  ('7', '7.20', 'Kørsel i tunnel'),
  ('7', '7.21', 'Kørsel ved letbane'),
  ('10', '10.1.1', 'Køreundervisning mv.'),
  ('10', '10.1.2', 'Indstilling til køreprøve'),
  ('10', '10.2', 'Køreprøvens gennemførelse'),
  ('10', '10.3', 'Lovbestemmelser om kørekort')
) v(parent, number, title)
join public.theory_topics p on p.number = v.parent and p.parent_id is null;
