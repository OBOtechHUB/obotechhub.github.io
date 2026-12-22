-- SQL 35 – OBO Hub (22/12/2026): tutto chiuso di partenza
-- 1. Chiude «app_resoconto_dati» (dati di attività e ore per persona): l'SQL 24 l'aveva ricreata e la funzione era tornata
--    chiamabile anche senza accesso. La usano solo le altre funzioni del database, che continuano a funzionare.
-- 2. Chiude una funzione di servizio che non serve chiamare da fuori.
-- 3. D'ora in poi ogni funzione nuova nasce chiusa: si apre solo quella che serve, con un «grant» scritto apposta.
-- Non cambia e non cancella nessun dato. Si può eseguire più volte.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as firma from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('app_resoconto_dati', '_mc_dati_base', '_mc_stat_p', 'rls_auto_enable') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.firma);
  end loop;
end $$;

alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;

-- controllo finale: due righe, tutte e due con «a posto»
select 'app_resoconto_dati chiusa' as controllo,
       case when bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) then 'DA CONTROLLARE' else 'a posto' end as esito
from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('app_resoconto_dati', '_mc_dati_base')
union all
select 'funzioni nuove chiuse di partenza',
       case when exists (select 1 from pg_default_acl where defaclobjtype = 'f' and defaclnamespace = 0 and defaclrole = 'postgres'::regrole and defaclacl::text not like '%{=X%' and defaclacl::text not like '%,=X%') then 'a posto' else 'DA CONTROLLARE' end;
