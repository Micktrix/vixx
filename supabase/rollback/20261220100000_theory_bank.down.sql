-- Fjerner teoribanken igen (20261220100000_theory_bank.sql). Filerne i bucketten "theory" skal slettes først
-- (Storage tillader ikke at slette en bucket med filer).
drop function if exists public.theory_topic_counts();
drop table if exists public.theory_statements;
drop table if exists public.theory_images;
drop table if exists public.theory_topics;
drop table if exists public.theory_categories;
drop table if exists public.theory_editors;
drop function if exists private.theory_image_moved();
drop function if exists private.theory_statement_topic();
drop function if exists private.check_theory_topic_depth();
drop function if exists private.is_theory_editor();
delete from storage.buckets where id = 'theory';
