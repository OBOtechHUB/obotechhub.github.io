-- 26 · Nota spese: dati e modello Excel nel database di OBO Hub (al posto dello script Apps Script NOTA_SPESE)
-- Si esegue una volta sola nel SQL Editor di Supabase. Si può rieseguire: non cancella nulla.
--
-- Cosa fa:
--  1. Una tabella con le versioni della nota spese: «dati» (giornate, spese, km, in JSON) e «modello»
--     (il file BASE_NOTA_SPESE in base64, così il modello aziendale non sta mai nel repository).
--  2. Solo l'amministratore (public.e_admin()) può leggere e aggiungere: l'app si apre già solo
--     con l'accesso da amministratore confermato da Microsoft Authenticator.
--  3. Niente si cancella e niente si modifica: ogni salvataggio è una nuova versione e le vecchie restano (storico).
--     Update, delete e truncate sono bloccati da un controllo, anche per chi ha accesso al database.
-- Il controllo finale in fondo deve rispondere «true» a tutto.

create table if not exists public.app_ns_versione (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('dati', 'modello')),
  creato_at timestamptz not null default now(),
  creato_da uuid default auth.uid(),
  contenuto text not null,            -- dati: JSON della nota spese; modello: file .xltx in base64
  impronta text,                      -- impronta del contenuto (per non salvare due volte lo stesso)
  nome text,                          -- modello: nome del file caricato
  byte integer generated always as (length(contenuto)) stored
);
create index if not exists app_ns_versione_tipo_idx on public.app_ns_versione (tipo, creato_at desc);

-- storico che non si tocca
create or replace function public.app_ns_blocca_modifiche() returns trigger
language plpgsql as $$
begin
  raise exception 'Lo storico della Nota spese non si modifica e non si cancella (ogni salvataggio è una nuova versione).';
end $$;

drop trigger if exists app_ns_versione_blocca on public.app_ns_versione;
create trigger app_ns_versione_blocca before update or delete on public.app_ns_versione
  for each row execute function public.app_ns_blocca_modifiche();
drop trigger if exists app_ns_versione_blocca_t on public.app_ns_versione;
create trigger app_ns_versione_blocca_t before truncate on public.app_ns_versione
  for each statement execute function public.app_ns_blocca_modifiche();

-- permessi: solo l'amministratore, solo leggere e aggiungere
alter table public.app_ns_versione enable row level security;
revoke all on public.app_ns_versione from anon, authenticated;
grant select, insert on public.app_ns_versione to authenticated;

drop policy if exists app_ns_versione_leggi on public.app_ns_versione;
create policy app_ns_versione_leggi on public.app_ns_versione for select to authenticated using (public.e_admin());
drop policy if exists app_ns_versione_aggiungi on public.app_ns_versione;
create policy app_ns_versione_aggiungi on public.app_ns_versione for insert to authenticated with check (public.e_admin());

-- ============ controllo finale ============
select
  (select relrowsecurity from pg_class where oid = 'public.app_ns_versione'::regclass) as rls_ok,
  (select count(*) = 2 from pg_trigger where tgrelid = 'public.app_ns_versione'::regclass and not tgisinternal) as blocchi_ok,
  (select count(*) = 2 from pg_policies where schemaname = 'public' and tablename = 'app_ns_versione') as policy_ok,
  not has_table_privilege('anon', 'public.app_ns_versione', 'select') as anon_escluso_ok,
  not has_table_privilege('authenticated', 'public.app_ns_versione', 'update') as niente_modifiche_ok;
