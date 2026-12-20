-- Online teoriundervisning (trin E12 u1, 20. dec. 2026): én lektion pr. emne med sider (overskrift, tekst, billede,
-- YouTube-video), som i Kurser. Lektionen er en kladde, til den udgives. En side kan begrænses til nogle af emnets
-- kategorier (null = alle). Kun platformejeren og indholdsredaktørerne læser og skriver her; eleverne og lærerne
-- læser senere kun via funktioner (u2, u3). Datamodellen er forberedt til oversættelse og naturlig stemme.
-- Rollback: supabase/rollback/20261220160000_theory_lessons.down.sql

create table public.theory_lessons (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null unique references public.theory_topics (id) on delete restrict,
  published boolean not null default false,
  published_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.theory_lesson_pages (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.theory_lessons (id) on delete cascade,
  position int not null default 0,
  heading text not null check (char_length(btrim(heading)) between 1 and 120),
  body text not null default '' check (char_length(body) <= 5000),   -- ren tekst; afsnit adskilt af tomme linjer
  image_path text check (image_path ~ '^lessons/[0-9a-f-]{36}/'),    -- i fillageret "theory"
  video_id text check (video_id ~ '^[A-Za-z0-9_-]{11}$'),             -- kun YouTube-id'et
  categories text[] check (categories is null or (cardinality(categories) > 0 and categories <@ array['C', 'CE', 'D'])),
  translations jsonb not null default '{}'::jsonb,
  audio_path text,
  audio_text text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index theory_lesson_pages_lesson_idx on public.theory_lesson_pages (lesson_id, position);

-- Udgivelsestidspunktet følger fluebenet; den der retter, gemmes.
create function private.theory_lesson_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  if new.published and (tg_op = 'INSERT' or not old.published) then
    new.published_at := now();
  elsif not new.published then
    new.published_at := null;
  end if;
  return new;
end;
$$;
create trigger stamp before insert or update on public.theory_lessons
  for each row execute function private.theory_lesson_stamp();

create trigger set_updated_at before update on public.theory_lessons
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.theory_lesson_pages
  for each row execute function private.set_updated_at();
create trigger write_audit after insert or update or delete on public.theory_lessons
  for each row execute function private.write_audit();
create trigger write_audit after insert or update or delete on public.theory_lesson_pages
  for each row execute function private.write_audit();

alter table public.theory_lessons enable row level security;
alter table public.theory_lesson_pages enable row level security;
revoke all on public.theory_lessons, public.theory_lesson_pages from anon, authenticated;
grant select, insert, delete on public.theory_lessons to authenticated;
grant update (published) on public.theory_lessons to authenticated;
grant select, insert, update, delete on public.theory_lesson_pages to authenticated;
grant all on public.theory_lessons, public.theory_lesson_pages to service_role;

create policy "Redaktørerne ser lektionerne" on public.theory_lessons
  for select to authenticated using (private.is_theory_editor());
create policy "Redaktørerne opretter lektioner" on public.theory_lessons
  for insert to authenticated with check (private.is_theory_editor());
create policy "Redaktørerne udgiver lektioner" on public.theory_lessons
  for update to authenticated using (private.is_theory_editor()) with check (private.is_theory_editor());
create policy "Redaktørerne sletter lektioner" on public.theory_lessons
  for delete to authenticated using (private.is_theory_editor());

create policy "Redaktørerne ser siderne" on public.theory_lesson_pages
  for select to authenticated using (private.is_theory_editor());
create policy "Redaktørerne skriver sider" on public.theory_lesson_pages
  for insert to authenticated with check (private.is_theory_editor());
create policy "Redaktørerne retter sider" on public.theory_lesson_pages
  for update to authenticated using (private.is_theory_editor()) with check (private.is_theory_editor());
create policy "Redaktørerne sletter sider" on public.theory_lesson_pages
  for delete to authenticated using (private.is_theory_editor());
