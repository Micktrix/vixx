-- Teoribanken (trin E12a, 20. dec. 2026): platformens fælles bank til teoritræning for kørekortelever (C først).
-- Banken er platformens, ikke skolens, og har derfor ingen school_id. Kun platformejeren og rollen
-- "Indholdsredaktør" (theory_editors) læser og skriver i den. Elevdelen (prøver) og skolernes tilvalg kommer senere.
-- Rulles tilbage med supabase/rollback/20261220100000_theory_bank.down.sql.
--
-- * theory_categories: kategorierne (C, C/E, D) med prøvens opbygning, som platformejeren indstiller.
-- * theory_topics: emner efter Færdselsstyrelsens afsnit med ét niveau underemner. Et emne gælder for én eller flere
--   kategorier, så fælles stof kun skrives én gang.
-- * theory_images: billeder (fotos og tegninger) i et emne. Filerne ligger i den private bucket "theory", som kun
--   serveren tilgår.
-- * theory_statements: ja/nej-påstande, som regel til et billede (så følger emnet billedet), ellers direkte på et emne.
--   Valgfri forklaring. Forberedt til oversættelser (translations) og en naturlig stemme (audio_path/audio_text).

-- ---------------------------------------------------------------------------
-- Indholdsredaktører
-- ---------------------------------------------------------------------------
create table public.theory_editors (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create function private.is_theory_editor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_platform_owner())
      or exists (select 1 from public.theory_editors e where e.user_id = (select auth.uid()));
$$;

-- ---------------------------------------------------------------------------
-- Kategorier og prøvens opbygning
-- ---------------------------------------------------------------------------
create table public.theory_categories (
  code text primary key check (code ~ '^[A-Z]{1,3}$'),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  sort_order int not null default 0,
  published boolean not null default false,
  test_images int not null default 25 check (test_images between 1 and 100),
  statements_min int not null default 2 check (statements_min between 1 and 6),
  statements_max int not null default 4 check (statements_max between 1 and 6),
  time_minutes int check (time_minutes between 1 and 180),
  max_errors int not null default 5 check (max_errors between 0 and 100),
  updated_at timestamptz not null default now(),
  check (statements_max >= statements_min)
);

insert into public.theory_categories (code, name, sort_order) values
  ('C', 'C · Lastbil', 1),
  ('CE', 'C/E · Lastbil med påhængskøretøj', 2),
  ('D', 'D · Bus', 3);

-- ---------------------------------------------------------------------------
-- Emner (afsnit) og underemner
-- ---------------------------------------------------------------------------
create table public.theory_topics (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.theory_topics (id) on delete restrict,
  number text check (number ~ '^[0-9]{1,3}(\.[0-9]{1,3}){0,2}$'),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  categories text[] not null default '{C}' check (cardinality(categories) >= 1 and categories <@ array['C', 'CE', 'D']),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (parent_id is distinct from id)
);
create index theory_topics_parent_idx on public.theory_topics (parent_id);

-- Kun ét niveau underemner: et underemne kan ikke have underemner, og et emne med underemner kan ikke flyttes ind under et andet.
create function private.check_theory_topic_depth()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.parent_id is not null and (
    exists (select 1 from public.theory_topics p where p.id = new.parent_id and p.parent_id is not null)
    or exists (select 1 from public.theory_topics c where c.parent_id = new.id)
  ) then
    raise exception 'Et underemne kan ikke have underemner.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger check_depth before insert or update of parent_id on public.theory_topics
  for each row execute function private.check_theory_topic_depth();

-- ---------------------------------------------------------------------------
-- Billeder og påstande
-- ---------------------------------------------------------------------------
create table public.theory_images (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.theory_topics (id) on delete restrict,
  storage_path text not null unique check (storage_path ~ '^topics/[0-9a-f-]{36}/'),
  note text check (char_length(note) <= 200),
  active boolean not null default true,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index theory_images_topic_idx on public.theory_images (topic_id);

create table public.theory_statements (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.theory_topics (id) on delete restrict,
  image_id uuid references public.theory_images (id) on delete cascade,
  text text not null check (char_length(btrim(text)) between 3 and 300),
  correct boolean not null,
  explanation text check (char_length(explanation) <= 600),
  translations jsonb not null default '{}' check (jsonb_typeof(translations) = 'object'),
  audio_path text,
  audio_text text,
  active boolean not null default true,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index theory_statements_topic_idx on public.theory_statements (topic_id);
create index theory_statements_image_idx on public.theory_statements (image_id);

-- En påstand på et billede hører altid til billedets emne.
create function private.theory_statement_topic()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.image_id is not null then
    select i.topic_id into new.topic_id from public.theory_images i where i.id = new.image_id;
  end if;
  new.updated_by := coalesce((select auth.uid()), new.updated_by);
  return new;
end;
$$;
create trigger statement_topic before insert or update on public.theory_statements
  for each row execute function private.theory_statement_topic();

-- Flyttes et billede til et andet emne, følger påstandene med.
create function private.theory_image_moved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.theory_statements set topic_id = new.topic_id where image_id = new.id;
  return null;
end;
$$;
create trigger image_moved after update of topic_id on public.theory_images
  for each row when (old.topic_id is distinct from new.topic_id) execute function private.theory_image_moved();

create trigger set_updated_at before update on public.theory_categories
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.theory_topics
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.theory_images
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.theory_statements
  for each row execute function private.set_updated_at();

create trigger write_audit after insert or update or delete on public.theory_editors
  for each row execute function private.write_audit();
create trigger write_audit after insert or update or delete on public.theory_categories
  for each row execute function private.write_audit();
create trigger write_audit after insert or update or delete on public.theory_topics
  for each row execute function private.write_audit();
create trigger write_audit after insert or update or delete on public.theory_images
  for each row execute function private.write_audit();
create trigger write_audit after insert or update or delete on public.theory_statements
  for each row execute function private.write_audit();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.theory_editors enable row level security;
alter table public.theory_categories enable row level security;
alter table public.theory_topics enable row level security;
alter table public.theory_images enable row level security;
alter table public.theory_statements enable row level security;

revoke all on public.theory_editors, public.theory_categories, public.theory_topics, public.theory_images,
  public.theory_statements from anon, authenticated;
grant select, insert, delete on public.theory_editors to authenticated;
grant select on public.theory_categories to authenticated;
grant update (published, test_images, statements_min, statements_max, time_minutes, max_errors)
  on public.theory_categories to authenticated;
grant select, insert, update, delete on public.theory_topics, public.theory_images, public.theory_statements to authenticated;
grant all on public.theory_editors, public.theory_categories, public.theory_topics, public.theory_images,
  public.theory_statements to service_role;

create policy "Redaktørerne ser redaktørerne" on public.theory_editors
  for select to authenticated using (private.is_theory_editor());
create policy "Platformejeren tilføjer redaktører" on public.theory_editors
  for insert to authenticated with check (private.is_platform_owner());
create policy "Platformejeren fjerner redaktører" on public.theory_editors
  for delete to authenticated using (private.is_platform_owner());

create policy "Redaktørerne ser kategorierne" on public.theory_categories
  for select to authenticated using (private.is_theory_editor());
create policy "Platformejeren indstiller prøverne" on public.theory_categories
  for update to authenticated using (private.is_platform_owner()) with check (private.is_platform_owner());

create policy "Redaktørerne ser emnerne" on public.theory_topics
  for select to authenticated using (private.is_theory_editor());
create policy "Redaktørerne opretter emner" on public.theory_topics
  for insert to authenticated with check (private.is_theory_editor());
create policy "Redaktørerne retter emner" on public.theory_topics
  for update to authenticated using (private.is_theory_editor()) with check (private.is_theory_editor());
create policy "Redaktørerne sletter tomme emner" on public.theory_topics
  for delete to authenticated using (private.is_theory_editor());

create policy "Redaktørerne ser billederne" on public.theory_images
  for select to authenticated using (private.is_theory_editor());
create policy "Redaktørerne lægger billeder op" on public.theory_images
  for insert to authenticated with check (private.is_theory_editor());
create policy "Redaktørerne retter billeder" on public.theory_images
  for update to authenticated using (private.is_theory_editor()) with check (private.is_theory_editor());
create policy "Redaktørerne sletter billeder" on public.theory_images
  for delete to authenticated using (private.is_theory_editor());

create policy "Redaktørerne ser påstandene" on public.theory_statements
  for select to authenticated using (private.is_theory_editor());
create policy "Redaktørerne skriver påstande" on public.theory_statements
  for insert to authenticated with check (private.is_theory_editor());
create policy "Redaktørerne retter påstande" on public.theory_statements
  for update to authenticated using (private.is_theory_editor()) with check (private.is_theory_editor());
create policy "Redaktørerne sletter påstande" on public.theory_statements
  for delete to authenticated using (private.is_theory_editor());

-- Antal billeder og påstande pr. emne til oversigten (uden at hente alle rækker).
create function public.theory_topic_counts()
returns table (topic_id uuid, images int, statements int, explained int)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id,
    (select count(*)::int from public.theory_images i where i.topic_id = t.id),
    (select count(*)::int from public.theory_statements s where s.topic_id = t.id),
    (select count(*)::int from public.theory_statements s where s.topic_id = t.id and s.explanation is not null)
  from public.theory_topics t
  where (select private.is_theory_editor());
$$;
revoke all on function public.theory_topic_counts() from public, anon;
grant execute on function public.theory_topic_counts() to authenticated, service_role;

-- Fillageret: privat bucket, kun serveren læser og skriver. Højst 10 MB pr. billede, kun billeder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('theory', 'theory', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
