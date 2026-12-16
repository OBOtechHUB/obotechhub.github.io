-- 25 · Progetti in area: dati cifrati, sincronizzati tra i dispositivi dell'amministratore
-- Si esegue una volta sola nel SQL Editor di Supabase. Si può rieseguire: non cancella nulla.
--
-- Cosa fa:
--  1. Due tabelle che contengono SOLO testo cifrato nel browser (AES-256-GCM, la password dei dati non arriva mai qui):
--     nemmeno chi guarda il database vede progetti, aziende o contatti.
--  2. Solo l'amministratore (public.e_admin()) può leggere e scrivere.
--  3. Niente si cancella e niente si modifica: ogni salvataggio è una nuova versione e le vecchie restano (storico).
--     Update, delete e truncate sono bloccati da un controllo, anche per chi ha accesso al database.
-- Il controllo finale in fondo deve rispondere «ok» a tutto.

create table if not exists public.app_pa_versione (
  id uuid primary key,
  tipo text not null check (tipo in ('dati', 'rubrica')),
  creato_at timestamptz not null default now(),
  creato_da uuid default auth.uid(),
  n_pezzi integer not null check (n_pezzi > 0),
  byte integer not null default 0,
  sale text not null,                 -- sale per ricavare la chiave dalla password (non è segreto)
  iterazioni integer not null default 250000,
  impronta text,                      -- impronta del contenuto in chiaro (per non salvare due volte lo stesso)
  nota text
);
create index if not exists app_pa_versione_tipo_idx on public.app_pa_versione (tipo, creato_at desc);

create table if not exists public.app_pa_pezzo (
  versione_id uuid not null references public.app_pa_versione(id),
  n integer not null,
  dati text not null,                 -- testo cifrato (base64)
  primary key (versione_id, n)
);

-- storico che non si tocca
create or replace function public.app_pa_blocca_modifiche() returns trigger
language plpgsql as $$
begin
  raise exception 'Lo storico di Progetti in area non si modifica e non si cancella (ogni salvataggio è una nuova versione).';
end $$;

drop trigger if exists app_pa_versione_blocca on public.app_pa_versione;
create trigger app_pa_versione_blocca before update or delete on public.app_pa_versione
  for each row execute function public.app_pa_blocca_modifiche();
drop trigger if exists app_pa_pezzo_blocca on public.app_pa_pezzo;
create trigger app_pa_pezzo_blocca before update or delete on public.app_pa_pezzo
  for each row execute function public.app_pa_blocca_modifiche();
drop trigger if exists app_pa_versione_blocca_t on public.app_pa_versione;
create trigger app_pa_versione_blocca_t before truncate on public.app_pa_versione
  for each statement execute function public.app_pa_blocca_modifiche();
drop trigger if exists app_pa_pezzo_blocca_t on public.app_pa_pezzo;
create trigger app_pa_pezzo_blocca_t before truncate on public.app_pa_pezzo
  for each statement execute function public.app_pa_blocca_modifiche();

-- permessi: solo l'amministratore, solo leggere e aggiungere
alter table public.app_pa_versione enable row level security;
alter table public.app_pa_pezzo enable row level security;
revoke all on public.app_pa_versione, public.app_pa_pezzo from anon, authenticated;
grant select, insert on public.app_pa_versione, public.app_pa_pezzo to authenticated;

drop policy if exists app_pa_versione_leggi on public.app_pa_versione;
create policy app_pa_versione_leggi on public.app_pa_versione for select to authenticated using (public.e_admin());
drop policy if exists app_pa_versione_aggiungi on public.app_pa_versione;
create policy app_pa_versione_aggiungi on public.app_pa_versione for insert to authenticated with check (public.e_admin());
drop policy if exists app_pa_pezzo_leggi on public.app_pa_pezzo;
create policy app_pa_pezzo_leggi on public.app_pa_pezzo for select to authenticated using (public.e_admin());
drop policy if exists app_pa_pezzo_aggiungi on public.app_pa_pezzo;
create policy app_pa_pezzo_aggiungi on public.app_pa_pezzo for insert to authenticated with check (public.e_admin());

-- ============ controllo finale ============
select
  (select relrowsecurity from pg_class where oid = 'public.app_pa_versione'::regclass) as rls_versione_ok,
  (select relrowsecurity from pg_class where oid = 'public.app_pa_pezzo'::regclass) as rls_pezzo_ok,
  (select count(*) = 4 from pg_trigger where tgrelid in ('public.app_pa_versione'::regclass, 'public.app_pa_pezzo'::regclass) and not tgisinternal) as blocchi_ok,
  (select count(*) = 4 from pg_policies where schemaname = 'public' and tablename in ('app_pa_versione', 'app_pa_pezzo')) as policy_ok,
  not has_table_privilege('anon', 'public.app_pa_versione', 'select') as anon_escluso_ok;
