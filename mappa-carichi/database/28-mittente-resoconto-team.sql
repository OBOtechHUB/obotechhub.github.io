-- SQL 36 · OBO Hub · Resoconto mensile del team: legge davvero il mittente e il destinatario scritti nelle impostazioni
-- ------------------------------------------------------------------------------------------------------------------
-- Trovato il 22/12/2026 controllando tutte le funzioni. In app_resoconto_team_invia (SQL 23) la parola «chiave» era
-- insieme il nome di una colonna e di una variabile: la lettura delle impostazioni falliva in silenzio e l'email
-- partiva sempre dal mittente di prova, anche con un mittente aziendale già inserito.
-- Non cancella e non cambia nessun dato, non manda email. Si può eseguire più volte.
-- ------------------------------------------------------------------------------------------------------------------

create or replace function public.app_resoconto_team_invia(forza boolean default false, a_tutti boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare ora timestamp := now() at time zone 'Europe/Rome'; da date; tt jsonb; x jsonb; ppl text[]; tnome text; d jsonb; t jsonb; corpo text; ogg text;
  adm text := ''; mitt text; chiave text; req bigint; esito text; tutti text := ''; elenco jsonb := '[]'::jsonb; dest jsonb; em jsonb; k text;
begin
  if not forza and (extract(day from ora) <> 1 or extract(hour from ora) <> 6) then return 'non è il primo del mese alle 6 (ora italiana)'; end if;
  da := (date_trunc('month', ora) - interval '1 month')::date;
  tt := public._mc_team()->'team'; em := coalesce(public._mc_team()->'email', '{}'::jsonb);
  for x in select * from jsonb_array_elements(coalesce(tt, '[]'::jsonb)) loop
    if not coalesce((x->>'annullato')::boolean, false) and coalesce((x->>'resoconto')::boolean, true) and jsonb_array_length(coalesce(x->'persone', '[]'::jsonb)) > 0 then elenco := elenco || jsonb_build_array(x); end if;
  end loop;
  if jsonb_array_length(elenco) = 0 then elenco := jsonb_build_array(jsonb_build_object('nome', '')); end if;
  begin select valore into adm from public.impostazioni_admin i where i.chiave = 'email_admin'; exception when others then adm := ''; end;
  begin select valore into mitt from public.impostazioni_admin i where i.chiave = 'email_mittente'; exception when others then mitt := null; end;
  adm := coalesce(nullif(btrim(adm), ''), 'lovetere.marco@obo.it');
  mitt := coalesce(nullif(btrim(mitt), ''), 'OBO Hub <onboarding@resend.dev>');
  begin execute 'select decrypted_secret from vault.decrypted_secrets where name = ''resend_api_key'' limit 1' into chiave; exception when others then chiave := null; end;
  for x in select * from jsonb_array_elements(elenco) loop
    tnome := coalesce(x->>'nome', '');
    ppl := case when jsonb_typeof(x->'persone') = 'array' then array(select jsonb_array_elements_text(x->'persone')) else null end;
    if not forza and exists (select 1 from public.app_riepiloghi r where r.settimana = da and r.tipo = 'mese-team' and r.team = tnome and not r.prova) then
      tutti := tutti || case when tutti = '' then '' else ' | ' end || coalesce(nullif(tnome, ''), 'tutti') || ': già preparato'; continue;
    end if;
    d := public.app_resoconto_dati('mese', da, ppl, tnome);
    t := public._mc_solo_team(d);
    corpo := public.app_resoconto_team_html(t);
    ogg := 'Mappa carichi' || case when tnome <> '' then ' · ' || tnome else '' end || ': il mese del team, ' || public._mc_mese(da);
    -- destinatari: per ora l'amministratore; con a_tutti le persone del team che hanno un'email (Amministrazione → Mappa carichi → Persone)
    dest := jsonb_build_array(adm);
    if a_tutti then
      dest := '[]'::jsonb;
      for k in select jsonb_object_keys(coalesce(d->'settimana'->'persone', '{}'::jsonb)) loop
        if coalesce(em->>k, '') ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and not dest ? lower(em->>k) then dest := dest || to_jsonb(lower(em->>k)); end if;
      end loop;
      if jsonb_array_length(dest) = 0 then dest := jsonb_build_array(adm); end if;
    end if;
    if chiave is null then esito := 'non inviata: manca la chiave di Resend nel Vault (resend_api_key)';
    else
      begin
        execute 'select net.http_post(url := $1, headers := $2, body := $3)' into req
          using 'https://api.resend.com/emails', jsonb_build_object('Authorization', 'Bearer ' || chiave, 'Content-Type', 'application/json'),
                jsonb_build_object('from', mitt, 'to', dest, 'reply_to', adm, 'subject', ogg, 'html', corpo);
        esito := 'inviata (richiesta ' || req || ')';
      exception when others then esito := 'non inviata: ' || sqlerrm; end;
    end if;
    insert into public.app_riepiloghi(settimana, prova, destinatario, oggetto, html, dati, esito, tipo, team)
    values (da, forza or not a_tutti, (select string_agg(v, ', ') from jsonb_array_elements_text(dest) v), ogg, corpo, t, esito, 'mese-team', tnome);
    tutti := tutti || case when tutti = '' then '' else ' | ' end || coalesce(nullif(tnome, ''), 'tutti') || ': ' || esito || ' → ' || (select string_agg(v, ', ') from jsonb_array_elements_text(dest) v);
  end loop;
  return tutti;
end $$;

-- Resta chiusa: la chiama solo il database (o l'amministratore dalla Mappa carichi).
revoke all on function public.app_resoconto_team_invia(boolean, boolean) from public, anon, authenticated;

-- Controllo finale: due righe «a posto».
select 'lettura delle impostazioni' as controllo,
       case when pg_get_functiondef('public.app_resoconto_team_invia(boolean,boolean)'::regprocedure) like '%i.chiave = ''email_mittente''%' then 'a posto' else 'DA RIVEDERE' end as esito
union all
select 'funzione chiusa a chi non è il database',
       case when has_function_privilege('anon', 'public.app_resoconto_team_invia(boolean,boolean)', 'execute')
              or has_function_privilege('authenticated', 'public.app_resoconto_team_invia(boolean,boolean)', 'execute') then 'DA RIVEDERE' else 'a posto' end;
