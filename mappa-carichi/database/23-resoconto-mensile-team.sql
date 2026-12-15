-- =====================================================================
-- Mappa carichi · SQL 23 · Resoconto mensile del TEAM per tutto l'ufficio (15/12/2026)
-- Richiesta di Marco: «Il resoconto mensile inviato all'ufficio tecnico non deve rappresentare la singola persona, ma
-- l'intero team, in modo tale da non puntare il dito contro qualcuno, ma cercare di aumentare l'efficienza e la
-- produttività e la proattività delle persone.»
-- Cosa aggiunge (non cambia nulla di quello che c'è):
--  · app_resoconto_team_html(d): l'email del mese con SOLO i numeri del team: niente nomi, niente tabelle per persona,
--    niente «in evidenza», niente elenchi di chi non ha confermato o di chi non ha il daily task. Dentro: come è andato
--    il mese (a confronto con il mese prima e con la media), andamento di 6 mesi, email del CRM del team, consegne
--    (solo quante in tempo e quante in ritardo), il mese che inizia, «cosa è andato bene» e «cosa possiamo fare meglio
--    insieme», scritti da soli in base ai numeri;
--  · app_resoconto_team_invia(forza, a_tutti): prepara e manda un'email per ogni team «nel resoconto» (senza team: tutti).
--    Per ora va SOLO all'amministratore (anteprima): a_tutti = true la manda alle persone del team (le email di
--    Amministrazione → Mappa carichi → Persone), risposte all'amministratore. Non è pianificata: si pianifica dopo l'ok
--    del general manager e quando c'è un mittente aziendale verificato (con onboarding@resend.dev arriva solo a Marco).
--  · «Invia statistiche ora» del Cruscotto: tipo «mese-team» = anteprima a te.
-- Ogni invio resta in app_riepiloghi (tipo 'mese-team'), con i soli dati del team. Si esegue dopo l'SQL 21. Si può rieseguire.
-- Prova: select public.app_resoconto_team_invia(true, false);
-- =====================================================================

-- solo i numeri del team: dai dati del resoconto si tolgono le persone (anche quelli salvati nello storico)
create or replace function public._mc_solo_team(d jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare c jsonb := coalesce(d->'crm', '{}'::jsonb); g0 numeric := 0; g1 numeric := 0; gm numeric := 0; crm numeric := 0; v jsonb; n int := 0;
  ptot numeric := 0; pcap numeric := 0; cons int := 0; rit int := 0; nonconf int := 0; npers int := 0;
begin
  for v in select value from jsonb_each(coalesce(c->'persone', '{}'::jsonb)) loop
    if coalesce((v->>'collegato')::boolean, false) then
      n := n + 1; crm := crm + coalesce((v->>'crm')::numeric, 0);
      g0 := g0 + coalesce((v->>'g0')::numeric, 0); g1 := g1 + coalesce((v->>'g1')::numeric, 0); gm := gm + coalesce((v->>'gm')::numeric, 0);
    end if;
  end loop;
  select coalesce(sum((x->>'tot')::numeric), 0), coalesce(sum((x->>'cap')::numeric), 0) into ptot, pcap from jsonb_array_elements(coalesce(d->'prossima', '[]'::jsonb)) x;
  select count(*), count(*) filter (where coalesce((x->>'ritardo')::boolean, false)) into cons, rit
    from jsonb_array_elements(coalesce(d->'consegne', '[]'::jsonb)) x where (x->>'consegna')::date between (d->>'dal')::date and (d->>'al')::date or coalesce((x->>'ritardo')::boolean, false);
  nonconf := jsonb_array_length(coalesce(d->'non_confermate', '[]'::jsonb));
  select count(*) into npers from jsonb_object_keys(coalesce(d->'settimana'->'persone', '{}'::jsonb));
  return jsonb_build_object('tipo', 'mese-team', 'team', coalesce(d->>'team', ''), 'L', d->'L', 'dal', d->'dal', 'al', d->'al',
    'mese', d->'settimana'->'team', 'prima', case when coalesce((d->'prima'->'team'->>'tot')::numeric, 0) > 0 then d->'prima'->'team' end, 'media', d->'mese'->'team',
    'andamento', (select coalesce(jsonb_agg(jsonb_build_object('lab', a->>'lab', 'dal', a->'dal', 'team', a->'team')), '[]'::jsonb) from jsonb_array_elements(coalesce(d->'andamento', '[]'::jsonb)) a),
    'crm', jsonb_build_object('ultimo', c->'ultimo', 'manca', coalesce(c->'manca', '[]'::jsonb), 'giorni', c->'giorni', 'collegati', n, 'email', crm,
       'g0', case when n > 0 then round(g0, 1) end, 'g1', case when n > 0 and coalesce((d->'prima'->'team'->>'tot')::numeric, 0) > 0 then round(g1, 1) end, 'gm', case when n > 0 then round(gm, 1) end,
       'senza', coalesce((c->>'senza_tot')::int, 0)),
    'prossima_dal', d->'prossima_dal', 'prossima_al', d->'prossima_al',
    'prossima', jsonb_build_object('tot', round(ptot, 1), 'cap', round(pcap, 1), 'occ', case when pcap > 0 then round(100 * ptot / pcap) end),
    'consegne', jsonb_build_object('tot', cons, 'ritardo', rit), 'persone', npers, 'non_confermate', nonconf);
end $$;

-- numero con unità, «–» se non c'è il dato (mese prima senza dati)
create or replace function public._mc_hn(x numeric, u text default '') returns text
language sql immutable set search_path = public as $$ select case when x is null then '–' else public._mc_h(x) || u end $$;

create or replace function public.app_resoconto_team_html(t jsonb) returns text
language plpgsql immutable set search_path = public as $$
declare h text; m jsonb := t->'mese'; p jsonb := nullif(t->'prima', 'null'::jsonb); md jsonb := t->'media'; c jsonb := t->'crm'; w jsonb; mx numeric := 100; i int := 0;
  bene text[] := '{}'; meglio text[] := '{}'; x text; libere numeric;
  th text := 'style="text-align:left;padding:6px 8px;background:#41525D;color:#fff;font-weight:600;font-size:12px"';
  thn text := 'style="text-align:right;padding:6px 8px;background:#41525D;color:#fff;font-weight:600;font-size:12px"';
  tdc text := 'style="padding:6px 8px;border-bottom:1px solid #E4EBED;font-size:13px"';
  tdn text := 'style="padding:6px 8px;border-bottom:1px solid #E4EBED;font-size:13px;text-align:right;white-space:nowrap"';
  link text := 'https://obotechhub.github.io/mappa-carichi/';
  occ0 numeric := (m->>'occ')::numeric; occ1 numeric := (p->>'occ')::numeric; occn numeric := (t->'prossima'->>'occ')::numeric;
begin
  -- cosa è andato bene / cosa possiamo fare meglio insieme: frasi sul team, mai su una persona
  if occ0 is not null and occ1 is not null and occ1 > 0 and occ0 > occ1 then bene := bene || ('l''occupazione del team è salita dal ' || occ1 || '% al ' || occ0 || '%: il lavoro pianificato nella Mappa racconta meglio quello che facciamo'); end if;
  if coalesce((t->'consegne'->>'tot')::int, 0) > 0 and coalesce((t->'consegne'->>'ritardo')::int, 0) = 0 then bene := bene || case when (t->'consegne'->>'tot')::int = 1 then 'la consegna del periodo è pianificata in tempo' else 'tutte le ' || (t->'consegne'->>'tot') || ' consegne del periodo sono pianificate in tempo' end; end if;
  if c->>'ultimo' is not null and coalesce((c->>'senza')::int, 0) = 0 then bene := bene || 'ogni giorno con email nel CRM ha il suo daily task nella Mappa'::text; end if;
  if coalesce((m->>'oltre')::numeric, 0) = 0 and coalesce((m->>'tot')::numeric, 0) > 0 then bene := bene || 'nessuna giornata oltre le ore disponibili: il carico è stato distribuito bene'::text; end if;
  if (c->>'g0') is not null and (c->>'g1') is not null and (c->>'g1')::numeric > 0 and (c->>'g0')::numeric > (c->>'g1')::numeric then bene := bene || ('le email del CRM gestite dal team sono salite a ' || public._mc_h((c->>'g0')::numeric) || ' al giorno'); end if;

  if coalesce((c->>'senza')::int, 0) > 0 then meglio := meglio || ('<b>Daily task tutti i giorni.</b> Nel mese ci sono ' || (c->>'senza') || ' giornate con email nel CRM ma senza daily task nella Mappa: inserirlo a fine giornata rende vero il carico del team e fa vedere il lavoro che si fa'); end if;
  if coalesce((m->>'oltre')::numeric, 0) > 0 then meglio := meglio || ('<b>Chiedere una mano prima.</b> Nel mese ci sono state ' || public._mc_h((m->>'oltre')::numeric) || ' giornate oltre le ore disponibili: quando un giorno si riempie troppo, spostiamo un''attività o ci aiutiamo tra colleghi'); end if;
  if coalesce((t->'consegne'->>'ritardo')::int, 0) > 0 then meglio := meglio || ('<b>Segnalare presto i ritardi.</b> ' || (t->'consegne'->>'ritardo') || ' consegne risultano in ritardo: aggiornare le date nella Mappa appena qualcosa cambia aiuta tutti a organizzarsi'); end if;
  if coalesce((t->>'non_confermate')::int, 0) > 0 then meglio := meglio || '<b>Confermare le ore fatte.</b> Le ore fatte del mese non sono confermate per tutto il team: bastano due minuti il venerdì, così il confronto tra pianificato e fatto è affidabile'::text; end if;
  if occ0 is not null and occ0 < 60 and coalesce((m->>'tot')::numeric, 0) > 0 then meglio := meglio || ('<b>Pianificare tutto il lavoro.</b> L''occupazione è al ' || occ0 || '%: mettiamo nella Mappa anche offerte, supporto ai colleghi e formazione, così si vede dove c''è davvero spazio'); end if;
  if occn is not null and occn < 50 then meglio := meglio || ('<b>Guardare avanti.</b> Il mese che inizia è pianificato al ' || occn || '%: inserire per tempo i progetti in arrivo aiuta a distribuire meglio il lavoro'); end if;
  if jsonb_array_length(coalesce(c->'manca', '[]'::jsonb)) > 0 or c->>'ultimo' is null then meglio := meglio || '<b>Export del CRM ogni lunedì.</b> Caricare l''export «Closed Activities» in Report CRM tiene aggiornati i numeri di tutti'::text; end if;

  h := '<table role="presentation" width="640" align="center" cellpadding="0" cellspacing="0" border="0" style="width:640px;max-width:640px;margin:0 auto;border-collapse:collapse"><tr><td style="font-family:Arial,Helvetica,sans-serif;color:#282A31;font-size:13px;line-height:1.45">'
    || '<div style="border-top:4px solid #F39B00;padding:14px 0 4px"><div style="font-size:11px;letter-spacing:.08em;color:#F39B00;font-weight:700">MAPPA CARICHI · ' || public._mc_esc(upper(coalesce(nullif(t->>'team', ''), 'Ufficio tecnico'))) || '</div>'
    || '<h1 style="font-size:22px;margin:4px 0 2px">Il mese del team: ' || public._mc_esc(t->'L'->>'r0') || '</h1>'
    || '<div style="color:#41525D;font-size:14px">I numeri di tutto il team, a confronto con ' || public._mc_esc(t->'L'->>'r1') || ' e con la media degli ultimi 3 mesi. Non ci sono nomi: servono a capire insieme dove migliorare. I numeri di ognuno restano solo nel suo resoconto personale.</div></div>'
    || '<table role="presentation" style="border-collapse:separate;border-spacing:8px;margin:10px -8px"><tr>'
    || '<td style="background:#E4EBED;border-radius:8px;padding:10px 14px;vertical-align:top"><div style="font-size:22px;font-weight:700">' || public._mc_h((m->>'tot')::numeric) || ' h</div><div style="font-size:12px;color:#41525D">ore di lavoro del team</div>'
    || '<div style="font-size:12px;margin-top:4px">' || case when p is null then 'nessun dato il mese prima' else public._mc_var((m->>'tot')::numeric, (p->>'tot')::numeric) || ' mese prima' end || '</div></td>'
    || '<td style="background:#282A31;color:#fff;border-radius:8px;padding:10px 14px;vertical-align:top"><div style="font-size:22px;font-weight:700;color:#F39B00">' || coalesce(occ0 || '%', '–') || '</div><div style="font-size:12px">occupazione del team</div>'
    || '<div style="font-size:12px;margin-top:4px;color:#C5D9DE">mese prima ' || coalesce(occ1 || '%', '–') || ' · media ' || coalesce((md->>'occ') || '%', '–') || '</div></td>'
    || '<td style="background:#E4EBED;border-radius:8px;padding:10px 14px;vertical-align:top"><div style="font-size:22px;font-weight:700">' || public._mc_hn((c->>'g0')::numeric) || '</div><div style="font-size:12px;color:#41525D">email del CRM al giorno (team)</div>'
    || '<div style="font-size:12px;margin-top:4px">' || case when c->>'g1' is null then 'nessun dato il mese prima' else public._mc_var((c->>'g0')::numeric, (c->>'g1')::numeric) || ' mese prima' end || '</div></td>'
    || '</tr></table>';
  -- cosa è andato bene
  if coalesce(array_length(bene, 1), 0) > 0 then
    h := h || '<div style="margin:14px 0;padding:10px 14px;border-left:4px solid #2E7D32;background:#EEF7EF"><b>Cosa è andato bene</b><ul style="margin:6px 0 0 18px;padding:0">';
    foreach x in array bene loop h := h || '<li style="margin:3px 0">' || initcap(left(x, 1)) || substr(x, 2) || '.</li>'; end loop;
    h := h || '</ul></div>';
  end if;
  -- come è andato il mese
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">Come è andato il mese</h2><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr><th ' || th || '>Team</th>'
    || '<th ' || thn || '>' || public._mc_esc(t->'L'->>'r0') || '</th><th ' || thn || '>' || public._mc_esc(t->'L'->>'r1') || '</th><th ' || thn || '>Media</th></tr>'
    || '<tr><td ' || tdc || '>Ore di lavoro</td><td ' || tdn || '><b>' || public._mc_h((m->>'tot')::numeric) || ' h</b></td><td ' || tdn || '>' || public._mc_hn((p->>'tot')::numeric, ' h') || case when p is null then '' else '<br><span style="font-size:11px">' || public._mc_var((m->>'tot')::numeric, (p->>'tot')::numeric) || '</span>' end || '</td><td ' || tdn || '>' || public._mc_hn((md->>'tot')::numeric, ' h') || '</td></tr>'
    || '<tr><td ' || tdc || '>di cui daily task</td><td ' || tdn || '><b>' || public._mc_h((m->>'daily')::numeric) || ' h</b></td><td ' || tdn || '>' || public._mc_hn((p->>'daily')::numeric, ' h') || '</td><td ' || tdn || '>' || public._mc_hn((md->>'daily')::numeric, ' h') || '</td></tr>'
    || '<tr><td ' || tdc || '>Ore disponibili</td><td ' || tdn || '><b>' || public._mc_h((m->>'cap')::numeric) || ' h</b></td><td ' || tdn || '>' || public._mc_hn((p->>'cap')::numeric, ' h') || '</td><td ' || tdn || '>' || public._mc_hn((md->>'cap')::numeric, ' h') || '</td></tr>'
    || '<tr><td ' || tdc || '>Occupazione</td><td ' || tdn || '><b>' || coalesce(occ0 || '%', '–') || '</b></td><td ' || tdn || '>' || coalesce(occ1 || '%', '–') || case when p is null then '' else '<br><span style="font-size:11px">' || public._mc_var(occ0, occ1, true) || '</span>' end || '</td><td ' || tdn || '>' || coalesce((md->>'occ') || '%', '–') || '</td></tr>'
    || '<tr><td ' || tdc || '>Assenze</td><td ' || tdn || '><b>' || public._mc_h((m->>'ass')::numeric) || ' h</b></td><td ' || tdn || '>' || public._mc_hn((p->>'ass')::numeric, ' h') || '</td><td ' || tdn || '>' || public._mc_hn((md->>'ass')::numeric, ' h') || '</td></tr>'
    || '<tr><td ' || tdc || '>Giornate oltre le ore disponibili</td><td ' || tdn || '><b>' || public._mc_h((m->>'oltre')::numeric) || '</b></td><td ' || tdn || '>' || public._mc_hn((p->>'oltre')::numeric) || '</td><td ' || tdn || '>' || public._mc_hn((md->>'oltre')::numeric) || '</td></tr>'
    || '<tr><td ' || tdc || '>Mail dei daily task</td><td ' || tdn || '><b>' || coalesce(public._mc_h((m->>'mail')::numeric), '–') || '</b></td><td ' || tdn || '>' || coalesce(public._mc_hn((p->>'mail')::numeric), '–') || '</td><td ' || tdn || '>' || coalesce(public._mc_hn((md->>'mail')::numeric), '–') || '</td></tr>'
    || '<tr><td ' || tdc || '>Email del CRM al giorno</td><td ' || tdn || '><b>' || public._mc_hn((c->>'g0')::numeric) || '</b></td><td ' || tdn || '>' || public._mc_hn((c->>'g1')::numeric) || '</td><td ' || tdn || '>' || public._mc_hn((c->>'gm')::numeric) || '</td></tr>'
    || '<tr><td ' || tdc || '>Giornate senza daily task (con email nel CRM)</td><td ' || tdn || '><b>' || coalesce(c->>'senza', '0') || '</b></td><td ' || tdn || '>–</td><td ' || tdn || '>–</td></tr>'
    || '</table><p style="font-size:12px;color:#41525D;margin:4px 0 0">Ore disponibili = 8 h per giorno lavorativo di ogni persona del team, tolti festivi, chiusure aziendali e assenze. Media = ultimi 3 mesi con dati.</p>';
  -- andamento
  for w in select * from jsonb_array_elements(coalesce(t->'andamento', '[]'::jsonb)) loop mx := greatest(mx, coalesce((w->'team'->>'occ')::numeric, 0)); end loop;
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">Andamento degli ultimi 6 mesi (occupazione del team)</h2><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">';
  for w in select * from jsonb_array_elements(coalesce(t->'andamento', '[]'::jsonb)) loop
    i := i + 1;
    h := h || '<tr><td style="padding:4px 8px 4px 0;font-size:12px;white-space:nowrap;width:110px;color:#41525D">' || public._mc_esc(w->>'lab') || '</td>'
      || '<td style="padding:4px 0">' || public._mc_barra(round(100 * coalesce((w->'team'->>'occ')::numeric, 0) / mx)::int, case when (w->'team'->>'occ')::numeric > 100 then '#C0392B' when i = jsonb_array_length(t->'andamento') then '#F39B00' else '#7694A4' end) || '</td>'
      || '<td style="padding:4px 0 4px 8px;font-size:12px;text-align:right;white-space:nowrap;width:120px"><b>' || coalesce((w->'team'->>'occ') || '%', '–') || '</b> · ' || public._mc_h((w->'team'->>'tot')::numeric) || ' h</td></tr>';
  end loop;
  h := h || '</table>';
  -- consegne e mese che inizia (solo numeri del team)
  libere := greatest(0, coalesce((t->'prossima'->>'cap')::numeric, 0) - coalesce((t->'prossima'->>'tot')::numeric, 0));
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">Consegne</h2><p style="font-size:13px;margin:0">'
    || case when coalesce((t->'consegne'->>'tot')::int, 0) = 0 then 'Nessuna consegna con data nel mese.'
            else (t->'consegne'->>'tot') || case when (t->'consegne'->>'tot')::int = 1 then ' consegna' else ' consegne' end || ' nel periodo: ' || ((t->'consegne'->>'tot')::int - (t->'consegne'->>'ritardo')::int) || ' in tempo, ' || (t->'consegne'->>'ritardo') || ' in ritardo.' end || '</p>'
    || '<h2 style="font-size:16px;margin:16px 0 6px">Il mese che inizia (' || public._mc_data((t->>'prossima_dal')::date) || ' – ' || public._mc_data((t->>'prossima_al')::date) || ')</h2><p style="font-size:13px;margin:0">'
    || 'Già pianificato: <b>' || public._mc_h((t->'prossima'->>'tot')::numeric) || ' h</b> su ' || public._mc_h((t->'prossima'->>'cap')::numeric) || ' h disponibili (' || coalesce(occn || '%', '–') || '). Restano circa '
    || public._mc_h(libere) || ' h da pianificare.</p>';
  -- cosa possiamo fare meglio insieme
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">Cosa possiamo fare meglio insieme</h2>';
  if coalesce(array_length(meglio, 1), 0) = 0 then h := h || '<p style="font-size:13px;margin:0">Nessun punto da migliorare questo mese: continuiamo così.</p>';
  else
    h := h || '<ol style="margin:0 0 0 18px;padding:0">';
    foreach x in array meglio loop h := h || '<li style="margin:6px 0">' || x || '.</li>'; end loop;
    h := h || '</ol>';
  end if;
  h := h || '<p style="margin:18px 0 6px"><a href="' || link || '" style="background:#F39B00;color:#fff;text-decoration:none;padding:9px 16px;border-radius:6px;font-weight:700;font-size:14px">Apri la Mappa carichi</a></p>'
    || '<p style="font-size:11px;color:#7694A4;margin-top:16px">Email automatica di OBO Hub · Mappa carichi. Riepilogo del team: per i tuoi numeri guarda il tuo resoconto personale o la Mappa.</p></td></tr></table>';
  return h;
end $$;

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
  begin select valore into adm from public.impostazioni_admin where chiave = 'email_admin'; exception when others then adm := ''; end;
  begin select valore into mitt from public.impostazioni_admin where chiave = 'email_mittente'; exception when others then mitt := null; end;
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

revoke all on function public._mc_hn(numeric, text), public._mc_solo_team(jsonb), public.app_resoconto_team_html(jsonb), public.app_resoconto_team_invia(boolean, boolean) from public, anon, authenticated;

-- «Invia statistiche ora» del Cruscotto: in più l'anteprima del mese del team (solo all'amministratore)
create or replace function public.app_resoconto_prova(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions;
begin
  s := public._sess(p->>'token');
  if s.role <> 'admin' then raise exception 'NON_AUTORIZZATO'; end if;
  if coalesce(p->>'tipo', '') not in ('settimana', 'mese', 'mese-team') then return jsonb_build_object('error', 'Tipo non valido.'); end if;
  if p->>'tipo' = 'mese-team' then return jsonb_build_object('esito', public.app_resoconto_team_invia(true, false)); end if;
  if p->>'tipo' = 'mese' then return jsonb_build_object('esito', public.app_resoconto_invia_mese_tutti(true)); end if;
  return jsonb_build_object('esito', public.app_resoconto_invia('settimana', true));
end $$;
revoke all on function public.app_resoconto_prova(jsonb) from public;
grant execute on function public.app_resoconto_prova(jsonb) to anon, authenticated;

-- Controllo finale: deve dire «SQL 23 mese del team: fatto» e mostrare che nell'email del team non c'è nessun nome
select case when to_regprocedure('public.app_resoconto_team_invia(boolean,boolean)') is not null then 'SQL 23 mese del team: fatto' else 'SQL 23: MANCA' end as controllo,
  (select case when count(*) = 0 then 'nessun nome nell''email del team' else count(*) || ' nomi trovati: NON VA' end
     from (select public.app_resoconto_team_html(public._mc_solo_team(public.app_resoconto_dati('mese', (date_trunc('month', now()) - interval '1 month')::date, null, ''))) html) z,
          lateral jsonb_object_keys(coalesce(public._mc_team()->'email', '{}'::jsonb)) k
     where lower(z.html) ~ ('\m' || regexp_replace(lower(btrim(k)), '([^a-z0-9àèéìòù ])', '\\\1', 'g') || '\M')) as privacy;
