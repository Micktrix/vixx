-- Faste klasseprøver (trin E12 c1, 20. dec. 2026): platformejeren/redaktørerne sammensætter 10–15 faste prøver pr.
-- kategori af billeder fra Prøvebanken og de påstande, der hører til hvert billede (eller enkelte påstande uden
-- billede). Kun påstande med forklaring kan bruges, og påstanden skal høre til et emne i prøvens kategori. Prøven er
-- den samme hver gang. Kun redaktører her; runden i klassen kommer i c2.
-- Rollback: supabase/rollback/20261220220000_theory_class_tests.down.sql

create table public.theory_class_tests (
  id uuid primary key default gen_random_uuid(),
  category text not null references public.theory_categories (code),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  published boolean not null default false,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Et kort i prøven: et billede (med flere påstande) eller en påstand uden billede.
create table public.theory_class_test_cards (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.theory_class_tests (id) on delete cascade,
  position int not null default 0,
  image_id uuid references public.theory_images (id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (test_id, image_id)
);
create index theory_class_test_cards_test_idx on public.theory_class_test_cards (test_id, position);

create table public.theory_class_test_items (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.theory_class_test_cards (id) on delete cascade,
  position int not null default 0,
  statement_id uuid not null references public.theory_statements (id) on delete restrict,
  unique (card_id, statement_id)
);

-- Påstanden skal have forklaring, høre til kortets billede (eller være uden billede på et kort uden billede) og
-- ligge i et emne i prøvens kategori.
create function private.check_class_test_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_card public.theory_class_test_cards;
  v_statement public.theory_statements;
  v_category text;
begin
  select * into v_card from public.theory_class_test_cards where id = new.card_id;
  select * into v_statement from public.theory_statements where id = new.statement_id;
  select category into v_category from public.theory_class_tests where id = v_card.test_id;
  if coalesce(btrim(v_statement.explanation), '') = '' then
    raise exception 'Påstanden har ingen forklaring.' using errcode = 'check_violation';
  end if;
  if v_statement.image_id is distinct from v_card.image_id then
    raise exception 'Påstanden hører ikke til billedet.' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.theory_topics t where t.id = v_statement.topic_id and t.categories @> array[v_category]) then
    raise exception 'Påstanden er ikke i prøvens kategori.' using errcode = 'check_violation';
  end if;
  if v_card.image_id is null and exists (select 1 from public.theory_class_test_items i where i.card_id = new.card_id and i.id <> new.id) then
    raise exception 'Et kort uden billede har én påstand.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger check_item before insert or update on public.theory_class_test_items
  for each row execute function private.check_class_test_item();

-- En påstand i en klasseprøve skal beholde sin forklaring.
create function private.keep_class_test_explanation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(btrim(new.explanation), '') = '' and exists (select 1 from public.theory_class_test_items i where i.statement_id = new.id) then
    raise exception 'Påstanden bruges i en klasseprøve og skal have en forklaring.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger keep_class_test_explanation before update of explanation on public.theory_statements
  for each row execute function private.keep_class_test_explanation();

create trigger set_updated_at before update on public.theory_class_tests
  for each row execute function private.set_updated_at();
create trigger write_audit after insert or update or delete on public.theory_class_tests
  for each row execute function private.write_audit();
create trigger write_audit after insert or update or delete on public.theory_class_test_cards
  for each row execute function private.write_audit();
create trigger write_audit after insert or update or delete on public.theory_class_test_items
  for each row execute function private.write_audit();

alter table public.theory_class_tests enable row level security;
alter table public.theory_class_test_cards enable row level security;
alter table public.theory_class_test_items enable row level security;
revoke all on public.theory_class_tests, public.theory_class_test_cards, public.theory_class_test_items from anon, authenticated;
grant select, insert, update, delete on public.theory_class_tests, public.theory_class_test_cards, public.theory_class_test_items to authenticated;
grant all on public.theory_class_tests, public.theory_class_test_cards, public.theory_class_test_items to service_role;

create policy "Redaktørerne ser klasseprøverne" on public.theory_class_tests
  for select to authenticated using (private.is_theory_editor());
create policy "Redaktørerne opretter klasseprøver" on public.theory_class_tests
  for insert to authenticated with check (private.is_theory_editor());
create policy "Redaktørerne retter klasseprøver" on public.theory_class_tests
  for update to authenticated using (private.is_theory_editor()) with check (private.is_theory_editor());
create policy "Redaktørerne sletter klasseprøver" on public.theory_class_tests
  for delete to authenticated using (private.is_theory_editor());
create policy "Redaktørerne ser kortene" on public.theory_class_test_cards
  for select to authenticated using (private.is_theory_editor());
create policy "Redaktørerne lægger kort i prøverne" on public.theory_class_test_cards
  for insert to authenticated with check (private.is_theory_editor());
create policy "Redaktørerne flytter kort" on public.theory_class_test_cards
  for update to authenticated using (private.is_theory_editor()) with check (private.is_theory_editor());
create policy "Redaktørerne fjerner kort" on public.theory_class_test_cards
  for delete to authenticated using (private.is_theory_editor());
create policy "Redaktørerne ser påstandene i prøverne" on public.theory_class_test_items
  for select to authenticated using (private.is_theory_editor());
create policy "Redaktørerne vælger påstande" on public.theory_class_test_items
  for insert to authenticated with check (private.is_theory_editor());
create policy "Redaktørerne retter påstandene i prøverne" on public.theory_class_test_items
  for update to authenticated using (private.is_theory_editor()) with check (private.is_theory_editor());
create policy "Redaktørerne fjerner påstande" on public.theory_class_test_items
  for delete to authenticated using (private.is_theory_editor());
