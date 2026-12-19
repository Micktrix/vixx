-- Ruller 20261219100000_modules_and_areas.sql tilbage. Fjerner kun de nye tabeller og funktioner;
-- eksisterende data røres ikke. Kør manuelt (fx i SQL-editoren) og slet derefter rækken i
-- supabase_migrations.schema_migrations med version '20261219100000'.
begin;
drop function if exists public.area_allowed(uuid, text);
drop function if exists public.module_enabled(uuid, text);
drop table if exists public.member_preferences;
drop table if exists public.area_access;
drop table if exists public.school_modules;
delete from supabase_migrations.schema_migrations where version = '20261219100000';
commit;
