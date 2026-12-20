-- Teoribankens emner følger undervisningsplanen (20. dec. 2026): afsnit 0–10 med underafsnit; et nummer kun én gang.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select is((select count(*)::int from public.theory_topics where parent_id is null and categories <@ array['C', 'CE', 'D'] and number ~ '^[0-9]+$' and number::int between 0 and 10), 11,
  'Afsnit 0–10 findes');
select is((select p.number from public.theory_topics t join public.theory_topics p on p.id = t.parent_id where t.number = '7.13'), '7',
  '7.13 ligger under afsnit 7');
select is((select categories from public.theory_topics where number = '7.19'), '{C,D}'::text[], 'Mørke gælder C og D');
select throws_ok($$insert into public.theory_topics (number, title) values ('7', 'Dobbelt')$$, '23505', null, 'Samme nummer kun én gang');

select * from finish();
rollback;
