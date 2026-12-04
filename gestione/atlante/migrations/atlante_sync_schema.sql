-- ATLANTE PHOENIX–OCME: schema di sincronizzazione per account autenticato.
-- Preparazione soltanto: applicare al progetto Supabase autorizzato dopo verifica.
create table if not exists public.atlante_records (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 entity_type text not null check (entity_type in ('subject','topic','source','organization','comprehension','memory','exposition','exercise','attempt','error','review','cicero','session','settings','audio_metadata')),
 entity_id text not null,
 payload jsonb not null default '{}'::jsonb,
 revision bigint not null default 1 check (revision > 0),
 updated_at timestamptz not null default now(),
 deleted_at timestamptz,
 unique(user_id,entity_type,entity_id)
);
create index if not exists atlante_records_owner_modified_idx on public.atlante_records(user_id,updated_at);
alter table public.atlante_records enable row level security;
create policy "atlante_select_own" on public.atlante_records for select to authenticated using ((select auth.uid())=user_id);
create policy "atlante_insert_own" on public.atlante_records for insert to authenticated with check ((select auth.uid())=user_id);
create policy "atlante_update_own" on public.atlante_records for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "atlante_delete_own" on public.atlante_records for delete to authenticated using ((select auth.uid())=user_id);
-- Audio e documenti privati: definire storage policies dedicate prima dell'uso.
-- Sync: usare compare-and-swap revision e idempotency key lato API; non fare blind upsert.
