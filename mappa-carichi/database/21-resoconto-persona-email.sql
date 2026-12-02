-- =====================================================================
-- Mappa carichi · SQL 21 · Email mensile per ogni persona, con il riferimento in copia (02/12/2026)
-- Richieste di Marco: «la mail non mi deve comparire sotto da inviare, ma voglio una mail per persona mensile
-- simile alla mia, decente»; «la mandi a lui e il referente in cc».
-- Cosa cambia:
--  · nell'email mensile dell'amministratore non c'è più la parte «Email da mandare alle persone»;
--  · il 1° di ogni mese alle 6:00, insieme al resoconto dell'amministratore, parte UN'EMAIL PER PERSONA, impaginata
--    come quella dell'amministratore ma con i soli numeri suoi (ore, occupazione con confronto mese prima e media,
--    andamento degli ultimi 6 mesi, email del CRM, cosa fare: ore da confermare e daily task mancanti, mese che inizia).
--    Destinatario: l'email della persona (Amministrazione → Mappa carichi → Persone); in copia il suo «Riferimento»
--    (se ha un'email); le risposte vanno all'amministratore. Persone: quelle dei team «nel resoconto» (senza team: tutte
--    quelle nei carichi) che nel mese hanno ore, mail o email nel CRM;
--  · anche il pulsante «Manda» della pagina «Resoconti persone» manda questa email impaginata, con il riferimento in copia.
--  · Ogni invio resta in app_resoconti_persona (niente si cancella).
-- NB: finché il mittente è onboarding@resend.dev, Resend consegna solo all'indirizzo del proprio account: per mandare
-- davvero ai colleghi serve un dominio verificato su Resend (poi email_mittente in Amministrazione → Impostazioni).
-- Si esegue dopo SQL 17, 18, 19 e 20. Si può rieseguire.
-- Prova: select public.app_resoconto_persone_mese_invia(true);
-- =====================================================================

alter table public.app_resoconti_persona add column if not exists cc text not null default '';

-- 1. niente più bozze nell'email dell'amministratore
create or replace function public._mc_bozze_html(d jsonb) returns text
language sql immutable as $$ select ''::text $$;

-- 2. email impaginata della singola persona (d = app_resoconto_dati('mese', mese, array[persona]))
create or replace function public._mc_persona_html(d jsonb, k text, firma text) returns jsonb
language plpgsql immutable as $$
declare e jsonb; p1 jsonb; pm jsonb; c jsonb; pr jsonb; w jsonb; nome text; fir text; mese text := d->'L'->>'r0'; h text; mx numeric := 100; i int := 0; n int;
  th text := 'style="text-align:left;padding:6px 8px;background:#41525D;color:#fff;font-weight:600;font-size:12px"';
  thn text := 'style="text-align:right;padding:6px 8px;background:#41525D;color:#fff;font-weight:600;font-size:12px"';
  tdc text := 'style="padding:6px 8px;border-bottom:1px solid #E4EBED;font-size:13px"';
  tdn text := 'style="padding:6px 8px;border-bottom:1px solid #E4EBED;font-size:13px;text-align:right;white-space:nowrap"';
  senza text; dafare text := ''; riga text;
begin
  e := d->'settimana'->'persone'->k;
  if e is null then return null; end if;
  p1 := d->'prima'->'persone'->k; pm := d->'mese'->'persone'->k; c := d->'crm'->'persone'->k;
  select x into pr from jsonb_array_elements(d->'prossima') x where x->>'persona' = k limit 1;
  nome := split_part(public._mc_nome(k), ' ', 1); if nome = upper(nome) then nome := split_part(public._mc_nome(k), ' ', 2); end if;
  fir := split_part(public._mc_nome(firma), ' ', 1); if fir = upper(fir) then fir := split_part(public._mc_nome(firma), ' ', 2); end if;
  senza := (select string_agg(public._mc_data(y::date), ', ') from jsonb_array_elements_text(coalesce(c->'senza', '[]'::jsonb)) y);
  riga := '<tr><td ' || tdc || '>%s</td><td ' || tdn || '><b>%s</b></td><td ' || tdn || '>%s</td><td ' || tdn || '>%s</td></tr>';

  h := '<table role="presentation" width="640" align="center" cellpadding="0" cellspacing="0" border="0" style="width:640px;max-width:640px;margin:0 auto;border-collapse:collapse"><tr><td style="font-family:Arial,Helvetica,sans-serif;color:#282A31;font-size:13px">'
    || '<div style="border-top:4px solid #F39B00;padding:14px 0 4px"><div style="font-size:11px;letter-spacing:.08em;color:#F39B00;font-weight:700">MAPPA CARICHI · UFFICIO TECNICO</div>'
    || '<h1 style="font-size:22px;margin:4px 0 2px">Il tuo mese di ' || mese || '</h1>'
    || '<div style="color:#41525D;font-size:14px">Ciao ' || public._mc_esc(nome) || ', ecco il riepilogo del tuo mese dalla Mappa carichi, a confronto con il mese prima e con la media degli ultimi mesi.</div></div>'
    -- riquadri
    || '<table role="presentation" style="border-collapse:separate;border-spacing:8px;margin:10px -8px"><tr>'
    || '<td style="background:#E4EBED;border-radius:8px;padding:10px 14px;vertical-align:top"><div style="font-size:22px;font-weight:700">' || public._mc_h((e->>'tot')::numeric) || ' h</div><div style="font-size:12px;color:#41525D">ore impegnate</div>'
    || '<div style="font-size:12px;margin-top:4px">progetti ' || public._mc_h((e->>'prog')::numeric) || ' h · daily task ' || public._mc_h((e->>'daily')::numeric) || ' h</div></td>'
    || '<td style="background:#282A31;color:#fff;border-radius:8px;padding:10px 14px;vertical-align:top"><div style="font-size:22px;font-weight:700;color:#F39B00">' || coalesce((e->>'occ') || '%', '–') || '</div><div style="font-size:12px">occupazione su ' || public._mc_h((e->>'cap')::numeric) || ' h disponibili</div>'
    || '<div style="font-size:12px;margin-top:4px;color:#C5D9DE">mese prima ' || coalesce((p1->>'occ') || '%', '–') || ' · media ' || coalesce((pm->>'occ') || '%', '–') || '</div></td>'
    || '<td style="background:#E4EBED;border-radius:8px;padding:10px 14px;vertical-align:top"><div style="font-size:22px;font-weight:700">' || coalesce(e->>'oltre', '0') || '</div><div style="font-size:12px;color:#41525D">giorni oltre le ore disponibili</div>'
    || case when (e->>'ass')::numeric > 0 then '<div style="font-size:12px;margin-top:4px">assenze ' || public._mc_h((e->>'ass')::numeric) || ' h</div>' else '' end || '</td>'
    || '</tr></table>';

  -- confronto
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">Il tuo mese a confronto</h2><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr>'
    || '<th ' || th || '></th><th ' || thn || '>' || initcap(mese) || '</th><th ' || thn || '>Mese prima</th><th ' || thn || '>Media</th></tr>'
    || format(riga, 'Ore impegnate', public._mc_h((e->>'tot')::numeric) || ' h', coalesce(public._mc_h((p1->>'tot')::numeric) || ' h', '–'), coalesce(public._mc_h((pm->>'tot')::numeric) || ' h', '–'))
    || format(riga, 'Occupazione', coalesce((e->>'occ') || '%', '–'), coalesce((p1->>'occ') || '%', '–'), coalesce((pm->>'occ') || '%', '–'))
    || format(riga, 'Ore disponibili', public._mc_h((e->>'cap')::numeric) || ' h', coalesce(public._mc_h((p1->>'cap')::numeric) || ' h', '–'), coalesce(public._mc_h((pm->>'cap')::numeric) || ' h', '–'))
    || format(riga, 'Mail registrate nei daily task', coalesce(e->>'mail', '–'), coalesce(d->'prima'->'persone'->k->>'mail', '–'), '')
    || case when coalesce((c->>'collegato')::boolean, false) then format(riga, 'Email nel CRM al giorno', coalesce(public._mc_h((c->>'g0')::numeric), '–'), coalesce(public._mc_h((c->>'g1')::numeric), '–'), coalesce(public._mc_h((c->>'gm')::numeric), '–')) else '' end
    || format(riga, 'Ore fatte confermate', case when e->'fatte' is null or e->'fatte' = 'null'::jsonb then 'non confermate' else public._mc_h((e->>'fatte')::numeric) || ' h' end, '', '')
    || '</table><p style="font-size:12px;color:#41525D;margin:4px 0 0">Ore disponibili = 8 h per giorno lavorativo, tolti festivi, chiusure aziendali e le tue assenze.'
    || case when d->'crm'->>'ultimo' is not null then ' Email del CRM contate fino al ' || public._mc_data((d->'crm'->>'ultimo')::date) || ' (ultimo export caricato).' else '' end || '</p>';

  -- andamento 6 mesi
  for w in select * from jsonb_array_elements(d->'andamento') loop mx := greatest(mx, coalesce((w->'team'->>'occ')::numeric, 0)); end loop;
  n := jsonb_array_length(d->'andamento');
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">La tua occupazione negli ultimi mesi</h2><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">';
  for w in select * from jsonb_array_elements(d->'andamento') loop
    i := i + 1;
    if coalesce((w->'team'->>'tot')::numeric, 0) = 0 and i < n then continue; end if;
    h := h || '<tr><td style="padding:4px 8px 4px 0;font-size:12px;white-space:nowrap;width:110px;color:#41525D">' || coalesce(w->>'lab', '') || '</td>'
      || '<td style="padding:4px 0">' || public._mc_barra(round(100 * coalesce((w->'team'->>'occ')::numeric, 0) / mx)::int, case when (w->'team'->>'occ')::numeric > 100 then '#C0392B' when i = n then '#F39B00' else '#7694A4' end) || '</td>'
      || '<td style="padding:4px 0 4px 8px;font-size:12px;text-align:right;white-space:nowrap;width:120px"><b>' || coalesce((w->'team'->>'occ') || '%', '–') || '</b> · ' || public._mc_h((w->'team'->>'tot')::numeric) || ' h</td></tr>';
  end loop;
  h := h || '</table>';

  -- cosa fare
  if (e->'fatte' is null or e->'fatte' = 'null'::jsonb) and (e->>'tot')::numeric > 0 then dafare := dafare || '<li style="margin:3px 0">conferma le ore fatte delle settimane del mese nella sezione <b>«Ore fatte»</b> della Mappa carichi;</li>'; end if;
  if senza is not null then dafare := dafare || '<li style="margin:3px 0">inserisci i <b>daily task</b> dei giorni in cui il CRM ha tue email ma nella Mappa non c''è nulla: ' || senza || ';</li>'; end if;
  if dafare <> '' then h := h || '<div style="margin:14px 0;padding:10px 14px;border-left:4px solid #F39B00;background:#FFF5E6"><b>Da fare</b><ul style="margin:6px 0 0;padding-left:18px">' || dafare || '</ul></div>'; end if;

  -- mese che inizia
  if pr is not null then
    h := h || '<h2 style="font-size:16px;margin:16px 0 6px">' || initcap(public._mc_mese((d->>'prossima_dal')::date)) || '</h2><p style="font-size:13px;margin:0">Hai già pianificato <b>' || public._mc_h((pr->>'tot')::numeric) || ' h</b> di progetti su ' || public._mc_h((pr->>'cap')::numeric) || ' h disponibili'
      || case when (pr->>'occ') is null then '.' when (pr->>'occ')::numeric > 100 then ' (<b style="color:#C0392B">' || (pr->>'occ') || '%: sovraccarico</b>).' when (pr->>'occ')::numeric < 50 then ' (' || (pr->>'occ') || '%: <b style="color:#2E7D32">hai spazio</b>).' else ' (' || (pr->>'occ') || '%).' end
      || ' I daily task si aggiungono giorno per giorno.</p>';
  end if;

  h := h || '<p style="font-size:13px;margin:16px 0 4px">Se qualcosa non torna rispondi a questa email, così sistemiamo i dati.</p><p style="font-size:13px;margin:0 0 12px">Grazie,<br>' || public._mc_esc(fir) || '</p>'
    || '<p style="margin:12px 0 6px"><a href="https://obotechhub.github.io/mappa-carichi/" style="background:#F39B00;color:#fff;text-decoration:none;padding:9px 16px;border-radius:6px;font-weight:700;font-size:14px">Apri la Mappa carichi</a></p>'
    || '<p style="font-size:11px;color:#7694A4;margin-top:16px">Email di OBO Hub · Mappa carichi, il primo giorno di ogni mese.</p></td></tr></table>';
  return jsonb_build_object('oggetto', 'Il tuo mese di ' || mese || ' – Mappa carichi', 'html', h, 'testo', (public._mc_testo_persona(d, k, firma))->>'testo');
end $$;

-- 3. invio di un'email persona (usato dall'invio automatico e dal pulsante della pagina «Resoconti persone»)
create or replace function public._mc_persona_manda(k text, da date, firma text, chi text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t jsonb := public._mc_team(); d jsonb; x jsonb; dest text; cc text; ref text; mitt text; chiave text; rispondi text; req bigint; esito text; corpo jsonb;
begin
  d := public.app_resoconto_dati('mese', da, array[k], '');
  x := public._mc_persona_html(d, k, firma);
  if x is null then return jsonb_build_object('error', 'Nessun dato per ' || public._mc_nome(k) || ' nel mese scelto.'); end if;
  dest := lower(btrim(coalesce(t->'email'->>k, '')));
  ref := coalesce(t->'responsabili'->>k, '');
  cc := case when ref <> '' then lower(btrim(coalesce(t->'email'->>ref, ''))) else '' end;
  if cc = dest then cc := ''; end if;
  if to_regclass('public.impostazioni_admin') is not null then
    begin execute 'select valore from public.impostazioni_admin where chiave = ''email_mittente''' into mitt; exception when others then mitt := null; end;
    begin execute 'select valore from public.impostazioni_admin where chiave = ''email_admin''' into rispondi; exception when others then rispondi := null; end;
  end if;
  mitt := coalesce(nullif(btrim(mitt), ''), 'OBO Hub <onboarding@resend.dev>');
  rispondi := coalesce(nullif(btrim(rispondi), ''), 'lovetere.marco@obo.it');
  begin execute 'select decrypted_secret from vault.decrypted_secrets where name = ''resend_api_key'' limit 1' into chiave; exception when others then chiave := null; end;
  if dest = '' then esito := 'non inviata: manca l''email della persona (Amministrazione → Mappa carichi → Persone)';
  elsif chiave is null then esito := 'non inviata: manca la chiave di Resend nel Vault (resend_api_key)';
  else
    begin
      corpo := jsonb_build_object('from', mitt, 'to', jsonb_build_array(dest), 'reply_to', rispondi, 'subject', x->>'oggetto', 'html', x->>'html', 'text', x->>'testo');
      if cc <> '' then corpo := corpo || jsonb_build_object('cc', jsonb_build_array(cc)); end if;
      execute 'select net.http_post(url := $1, headers := $2, body := $3)' into req
        using 'https://api.resend.com/emails', jsonb_build_object('Authorization', 'Bearer ' || chiave, 'Content-Type', 'application/json'), corpo;
      esito := 'inviata (richiesta ' || req || ')';
    exception when others then esito := 'non inviata: ' || sqlerrm; end;
  end if;
  insert into public.app_resoconti_persona(persona, mese, inviato_da, destinatario, oggetto, testo, esito, cc) values (k, da, chi, dest, x->>'oggetto', coalesce(x->>'testo', ''), esito, cc);
  return jsonb_build_object('esito', esito, 'destinatario', dest, 'cc', cc, 'ok', esito like 'inviata%');
end $$;

-- 4. invio automatico del 1° del mese: un'email per persona (o subito, con forza = true)
create or replace function public.app_resoconto_persone_mese_invia(forza boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare ora timestamp := now() at time zone 'Europe/Rome'; da date; tt jsonb := public._mc_team()->'team'; x jsonb; ppl text[] := '{}'; k text; r jsonb; tutti text := ''; d jsonb; e jsonb; adm text;
begin
  if not forza and (extract(day from ora) <> 1 or extract(hour from ora) <> 6) then return 'non è il primo del mese alle 6 (ora italiana)'; end if;
  da := (date_trunc('month', ora) - interval '1 month')::date;
  for x in select * from jsonb_array_elements(coalesce(tt, '[]'::jsonb)) loop
    if not coalesce((x->>'annullato')::boolean, false) and coalesce((x->>'resoconto')::boolean, true) then
      ppl := ppl || array(select jsonb_array_elements_text(coalesce(x->'persone', '[]'::jsonb)));
    end if;
  end loop;
  if coalesce(array_length(ppl, 1), 0) = 0 then
    ppl := array(select a.name from public.app_people a where not a.is_visitor
      and coalesce(((select value::jsonb from public.app_settings where key = 'carichi_persone')->>a.name)::boolean, true));
  end if;
  adm := coalesce((select name from public.app_people where is_admin order by name limit 1), 'Amministratore');
  for k in select distinct unnest(ppl) order by 1 loop
    if not forza and exists (select 1 from public.app_resoconti_persona z where z.persona = k and z.mese = da and z.inviato_da = 'automatico' and z.esito like 'inviata%') then continue; end if;
    d := public.app_resoconto_dati('mese', da, array[k], '');
    e := d->'settimana'->'persone'->k;
    if e is null or (coalesce((e->>'tot')::numeric, 0) = 0 and coalesce((e->>'mail')::numeric, 0) = 0 and coalesce((d->'crm'->'persone'->k->>'crm')::numeric, 0) = 0) then continue; end if;
    r := public._mc_persona_manda(k, da, adm, 'automatico');
    tutti := tutti || case when tutti = '' then '' else ' | ' end || public._mc_nome(k) || ': ' || coalesce(r->>'esito', r->>'error');
  end loop;
  return coalesce(nullif(tutti, ''), 'nessuna persona con dati nel mese');
end $$;

-- 5. il pulsante della pagina «Resoconti persone» manda l'email impaginata, con il riferimento in copia
create or replace function public.app_resoconto_persona_invia(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; k text := coalesce(p->>'persona', ''); da date; r jsonb;
begin
  s := public._sess(p->>'token');
  if k = '' or not exists (select 1 from public.app_people where name = k) then return jsonb_build_object('error', 'Persona non trovata.'); end if;
  if not public._mc_puo_persona(s, k) then raise exception 'NON_AUTORIZZATO'; end if;
  da := public._mc_mese_richiesto(p->>'mese');
  if da is null then return jsonb_build_object('error', 'Mese non valido.'); end if;
  r := public._mc_persona_manda(k, da, s.name, s.name);
  if coalesce((r->>'ok')::boolean, false) then return jsonb_build_object('ok', true, 'destinatario', r->>'destinatario' || case when coalesce(r->>'cc', '') <> '' then ' (cc ' || (r->>'cc') || ')' else '' end, 'esito', r->>'esito'); end if;
  return jsonb_build_object('error', coalesce(r->>'esito', r->>'error'));
end $$;

-- 6. dopo il resoconto mensile dell'amministratore partono anche quelli delle persone
create or replace function public.app_resoconto_invia_mese_tutti(forza boolean default false) returns text
language sql security definer set search_path = public as $$
  select public.app_resoconto_invia('mese', forza) || ' || persone: ' || public.app_resoconto_persone_mese_invia(forza)
$$;

revoke all on function public._mc_persona_html(jsonb, text, text), public._mc_persona_manda(text, date, text, text), public.app_resoconto_persone_mese_invia(boolean),
  public.app_resoconto_invia_mese_tutti(boolean) from public, anon, authenticated;
revoke all on function public.app_resoconto_persona_invia(jsonb) from public;
grant execute on function public.app_resoconto_persona_invia(jsonb) to anon, authenticated;

-- «Manda adesso il resoconto del mese» in Amministrazione: anche le email delle persone
create or replace function public.app_resoconto_prova(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions;
begin
  s := public._sess(p->>'token');
  if s.role <> 'admin' then raise exception 'NON_AUTORIZZATO'; end if;
  if coalesce(p->>'tipo', '') not in ('settimana', 'mese') then return jsonb_build_object('error', 'Tipo non valido.'); end if;
  if p->>'tipo' = 'mese' then return jsonb_build_object('esito', public.app_resoconto_invia_mese_tutti(true)); end if;
  return jsonb_build_object('esito', public.app_resoconto_invia('settimana', true));
end $$;
revoke all on function public.app_resoconto_prova(jsonb) from public;
grant execute on function public.app_resoconto_prova(jsonb) to anon, authenticated;

-- pianificazione: il 1° del mese alle 6 (ora italiana) parte tutto insieme
do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname in ('resoconto-mese-4', 'resoconto-mese-5');
  perform cron.schedule('resoconto-mese-4', '0 4 1 * *', $c$select public.app_resoconto_invia_mese_tutti(false)$c$);
  perform cron.schedule('resoconto-mese-5', '0 5 1 * *', $c$select public.app_resoconto_invia_mese_tutti(false)$c$);
exception when others then raise notice 'pg_cron non disponibile: %', sqlerrm;
end $$;

-- Controllo finale: deve dire «SQL 21 email persona: fatto»
select case when to_regprocedure('public.app_resoconto_persone_mese_invia(boolean)') is not null
             and (select count(*) from cron.job where jobname in ('resoconto-mese-4', 'resoconto-mese-5') and command like '%mese_tutti%') = 2
            then 'SQL 21 email persona: fatto' else 'SQL 21: MANCA QUALCOSA' end as controllo;
