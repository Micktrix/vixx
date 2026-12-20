-- Fjerner undervisningsplanens afsnit igen (20261220235500_theory_plan_topics.sql). Det slettede testindhold kommer
-- ikke tilbage. Afsnit med indhold kan ikke slettes (fremmednøgler), så indholdet skal slettes først.
drop index if exists public.theory_topics_number_idx;
delete from public.theory_topics where parent_id is not null and created_at <= (select min(created_at) from public.theory_topics where number = '0') + interval '1 minute';
delete from public.theory_topics where parent_id is null and created_at <= (select min(created_at) from public.theory_topics where number = '0') + interval '1 minute';
