-- =====================================================================
-- Mappa carichi · SQL 22 · L'export CRM lo importano anche i colleghi: parte delle conversazioni (11/12/2026)
-- Guasto dell'11/12/2026: ai colleghi «Importa» rispondeva «serve l'SQL 11». L'SQL 11 non era mai stato eseguito:
-- delle due funzioni di importazione, quella delle attività (app_crm_attivita_importa) era già stata aperta ai
-- colleghi dall'SQL 15, quella delle conversazioni (app_offerte_importa) era rimasta solo per l'amministratore.
-- Questo SQL cambia SOLO il controllo del ruolo di app_offerte_importa: admin e colleghi sì, visitatori no.
-- Il resto della funzione è identico a quello in uso. Non cancella nulla. Si può rieseguire.
-- NON eseguire più l'SQL 11: riporterebbe app_crm_attivita_importa alla versione precedente all'SQL 15.
-- =====================================================================

create or replace function public.app_offerte_importa(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; r jsonb; nuove int := 0; aggiornate int := 0; vecchia public.app_offerte; g date;
begin
  s := public._sess(p->>'token');
  if s.role not in ('admin', 'guest') then raise exception 'NON_AUTORIZZATO'; end if; -- admin e colleghi (SQL 22), non i visitatori
  if jsonb_typeof(p->'righe') <> 'array' or jsonb_array_length(p->'righe') > 20000 then raise exception 'DATI_NON_VALIDI'; end if;
  for r in select * from jsonb_array_elements(p->'righe') loop
    if coalesce(r->>'crm_id', '') !~ '^crm-[a-z0-9]{1,20}$' or coalesce(trim(r->>'oggetto'), '') = '' then continue; end if;
    g := nullif(r->>'giorno', '')::date;
    select * into vecchia from public.app_offerte where crm_id = r->>'crm_id';
    if vecchia.id is null then
      insert into public.app_offerte (oggetto, stato, famiglia, persone, mese, giorno, tipo, crm_id, regarding, attivita, fonte, importato_at)
      values (left(r->>'oggetto', 500), coalesce(nullif(r->>'stato', ''), 'IN VALUTAZIONE'), coalesce(nullif(r->>'famiglia', ''), 'Non determinabile dall''oggetto'),
        coalesce(array(select jsonb_array_elements_text(r->'persone')), '{}'), nullif(r->>'mese', ''), g, coalesce(nullif(r->>'tipo', ''), 'offerta'),
        r->>'crm_id', left(coalesce(r->>'regarding', ''), 300), greatest(1, coalesce((r->>'attivita')::int, 1)), 'crm', now());
      nuove := nuove + 1;
    else
      insert into public.app_offerte_storico (offerta, riga) values (vecchia.id, to_jsonb(vecchia));
      update public.app_offerte set
        persone = array(select distinct x from unnest(vecchia.persone || coalesce(array(select jsonb_array_elements_text(r->'persone')), '{}')) x order by 1),
        giorno = greatest(vecchia.giorno, g), mese = to_char(greatest(vecchia.giorno, g), 'YYYY-MM'),
        stato = case when r->>'stato' = 'EVASE' then 'EVASE' else vecchia.stato end,
        attivita = greatest(vecchia.attivita, coalesce((r->>'attivita')::int, 1)),
        regarding = case when vecchia.regarding = '' then left(coalesce(r->>'regarding', ''), 300) else vecchia.regarding end,
        importato_at = now()
      where id = vecchia.id;
      aggiornate := aggiornate + 1;
    end if;
    vecchia := null;
  end loop;
  return jsonb_build_object('nuove', nuove, 'aggiornate', aggiornate);
end $$;

revoke all on function public.app_offerte_importa(jsonb) from public;
grant execute on function public.app_offerte_importa(jsonb) to anon, authenticated;

-- controllo: deve dire "admin e colleghi" per tutte e due
select p.proname as funzione,
       case when pg_get_functiondef(p.oid) like '%''admin'', ''guest''%' then 'admin e colleghi' else 'ANCORA SOLO ADMIN' end as chi_importa
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('app_offerte_importa', 'app_crm_attivita_importa');
