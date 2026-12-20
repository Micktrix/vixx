-- Fjerner de faste klasseprøver igen (20261220220000_theory_class_tests.sql).
drop trigger if exists keep_class_test_explanation on public.theory_statements;
drop table if exists public.theory_class_test_items;
drop table if exists public.theory_class_test_cards;
drop table if exists public.theory_class_tests;
drop function if exists private.keep_class_test_explanation();
drop function if exists private.check_class_test_item();
