-- =====================================================================
-- Mappa carichi · SQL 15 · Export CRM: attività sempre uniche (02/12/2026)
-- Richiesta di Marco: «quando caricano il file del CRM verificano che non ci siano doppioni,
-- devono essere sempre valori unici».
-- Cosa c'era: lo stesso file caricato due volte non creava doppioni, ma lo stesso Activity id scritto
-- in modo diverso (maiuscole, graffe {…}, spazi) veniva preso per un'attività nuova.
-- Cosa fa:
--  1. l'Activity id si confronta sempre «pulito» (minuscolo, senza spazi né graffe);
--  2. eventuali doppioni GIÀ presenti NON si cancellano: si segnano con doppione_di = id della prima copia
--     e non si contano più nel Report CRM né nel numero di email delle conversazioni;
--  3. un indice unico del database impedisce per sempre due attività con lo stesso id
--     (anche se due persone caricano il file nello stesso momento);
--  4. l'importazione risponde quante attività nuove, quanti doppioni ignorati e quante righe ripetute nel file.
-- Si esegue dopo SQL 8, 9, 10 e 11. Si può rieseguire.
-- =====================================================================

create or replace function public._crm_id(x text) returns text
language sql immutable as $$ select nullif(lower(btrim(coalesce(x, ''), E' \t\r\n{}')), '') $$;

alter table public.app_crm_attivita add column if not exists doppione_di text;

-- doppioni già presenti: resta valida la prima copia caricata, le altre si segnano (nessuna riga cancellata)
with copie as (
  select id, public._crm_id(id) pulito, first_value(id) over (partition by public._crm_id(id) order by importato_at nulls last, id) prima
  from public.app_crm_attivita where doppione_di is null
)
update public.app_crm_attivita a set doppione_di = c.prima
from copie c where a.id = c.id and c.id <> c.prima;

-- un'attività per Activity id, per sempre
create unique index if not exists app_crm_attivita_id_unico on public.app_crm_attivita (public._crm_id(id)) where doppione_di is null;

create or replace function public.app_crm_attivita_importa(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; inviate int; uniche int; nuove int := 0; completate int := 0; toccate text[];
begin
  s := public._sess(p->>'token');
  if s.role not in ('admin', 'guest') then raise exception 'NON_AUTORIZZATO'; end if; -- admin e colleghi (SQL 11), non i visitatori
  if jsonb_typeof(p->'righe') <> 'array' or jsonb_array_length(p->'righe') > 5000 then raise exception 'DATI_NON_VALIDI'; end if;
  inviate := jsonb_array_length(p->'righe');

  create temp table if not exists _crm_in (id text primary key, quando timestamp, persona text, owner text, oggetto text, tipo text, tema text, pratica text, regarding text, crm_id text) on commit drop;
  truncate _crm_in;
  -- una riga per Activity id «pulito» (le ripetizioni nello stesso file si scartano qui)
  insert into _crm_in
  select distinct on (public._crm_id(left(r->>'id', 80)))
    left(public._crm_id(r->>'id'), 60), (r->>'quando')::timestamp, left(coalesce(r->>'persona', ''), 80), left(coalesce(r->>'owner', ''), 120), left(coalesce(r->>'oggetto', ''), 500),
    case when r->>'tipo' in ('Risposta', 'Inoltro', 'Nuova', 'Task') then r->>'tipo' else 'Nuova' end, left(coalesce(r->>'tema', 'Oggetto generico'), 80),
    left(coalesce(r->>'pratica', ''), 300), left(coalesce(r->>'regarding', ''), 300),
    case when coalesce(r->>'crm_id', '') ~ '^crm-[a-z0-9]{1,20}$' then r->>'crm_id' end
  from jsonb_array_elements(p->'righe') r
  where public._crm_id(r->>'id') is not null and coalesce(r->>'quando', '') ~ '^\d{4}-\d{2}-\d{2}'
  order by public._crm_id(left(r->>'id', 80));
  get diagnostics uniche = row_count;

  -- solo le attività nuove (confronto con l'id pulito; l'indice unico blocca anche due caricamenti contemporanei)
  insert into public.app_crm_attivita (id, quando, persona, owner, oggetto, tipo, tema, pratica, regarding, crm_id)
  select i.id, i.quando, i.persona, i.owner, i.oggetto, i.tipo, i.tema, i.pratica, i.regarding, i.crm_id
  from _crm_in i where not exists (select 1 from public.app_crm_attivita a where public._crm_id(a.id) = i.id)
  on conflict do nothing;
  get diagnostics nuove = row_count;

  -- attività già presenti senza conversazione collegata: si completa solo crm_id (il resto non cambia)
  update public.app_crm_attivita a set crm_id = i.crm_id
  from _crm_in i where public._crm_id(a.id) = i.id and a.doppione_di is null and a.crm_id is null and i.crm_id is not null;
  get diagnostics completate = row_count;

  -- numero di email delle conversazioni toccate = attività presenti, doppioni esclusi
  select coalesce(array_agg(distinct crm_id), '{}') into toccate from _crm_in where crm_id is not null;
  update public.app_offerte o set attivita = greatest(1, c.n)
  from (select crm_id, count(*)::int n from public.app_crm_attivita where crm_id = any(toccate) and doppione_di is null group by crm_id) c
  where o.crm_id = c.crm_id and o.attivita is distinct from greatest(1, c.n);

  return jsonb_build_object('nuove', nuove, 'doppioni', uniche - nuove, 'ripetute_nel_file', inviate - uniche, 'completate', completate);
end $$;

-- Report CRM: le copie segnate come doppione non si vedono
create or replace function public.app_crm_attivita(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions;
begin
  s := public._sess(p->>'token');
  -- lettura per tutti gli utenti collegati (SQL 9); _sess blocca le sessioni non valide; doppioni esclusi (SQL 15)
  return jsonb_build_object('items', (
    select coalesce(jsonb_agg(jsonb_build_array(to_char(quando, 'YYYY-MM-DD HH24:MI'), persona, owner, oggetto, tipo, tema, pratica, regarding) order by quando desc), '[]'::jsonb)
    from public.app_crm_attivita where doppione_di is null));
end $$;

-- conversazioni già toccate da doppioni: numero di email ricalcolato senza le copie
update public.app_offerte o set attivita = greatest(1, c.n)
from (select crm_id, count(*) filter (where doppione_di is null)::int n from public.app_crm_attivita where crm_id is not null group by crm_id
      having count(*) filter (where doppione_di is not null) > 0) c
where o.crm_id = c.crm_id and o.attivita is distinct from greatest(1, c.n);

revoke all on function public.app_crm_attivita(jsonb), public.app_crm_attivita_importa(jsonb) from public;
grant execute on function public.app_crm_attivita(jsonb), public.app_crm_attivita_importa(jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Controllo finale: deve dire «SQL 15 valori unici: fatto».
-- «doppioni_segnati» = copie trovate e messe da parte (0 se non ce n'erano); le righe restano tutte.
-- «conversazioni_doppie» deve essere 0.
-- ---------------------------------------------------------------------
select case when to_regclass('public.app_crm_attivita_id_unico') is not null
             and (select count(*) from (select public._crm_id(id) from public.app_crm_attivita where doppione_di is null group by 1 having count(*) > 1) d) = 0
            then 'SQL 15 valori unici: fatto' else 'SQL 15: MANCA QUALCOSA' end as controllo,
       (select count(*) from public.app_crm_attivita where doppione_di is null) as attivita_uniche,
       (select count(*) from public.app_crm_attivita where doppione_di is not null) as doppioni_segnati,
       (select count(*) from (select crm_id from public.app_offerte where crm_id is not null group by crm_id having count(*) > 1) d) as conversazioni_doppie;
