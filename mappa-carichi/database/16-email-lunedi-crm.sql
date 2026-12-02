-- =====================================================================
-- Mappa carichi · SQL 16 · Email del lunedì: giusta anche in Outlook, con i dati del CRM (02/12/2026)
-- Richiesta di Marco: «arriva ma sembra enorme; se nella mappa carichi mancano dei dati dal file CRM
-- segnalalo e fai vedere dati che tengono conto delle mancanze; i dati devono essere al giorno che hai i dati».
-- Cambia solo come si prepara l'email (SQL 14):
--  · larghezza fissa di 640 px (Outlook allargava le tabelle a tutto lo schermo) e barre che Outlook mostra;
--  · nuova parte «Email del CRM e daily task»: ultimo giorno con i dati del CRM e giorni che mancano,
--    email per persona contate SOLO nei giorni con i dati (al giorno: settimana precedente, settimana prima, mese),
--    giorni in cui il CRM ha email della persona ma nella Mappa manca il daily task;
--  · «In evidenza»: chi ha più ore, più mail, più email nel CRM al giorno, occupazione più alta entro il 100%.
-- Si esegue dopo SQL 14 (e 15 se c'è). Si può rieseguire. Nessun dato cambiato o cancellato.
-- Prova: select public.app_riepilogo_invia(true);
-- =====================================================================

-- barra orizzontale fatta con celle di tabella (le div con larghezza in % non si vedono in Outlook)
create or replace function public._mc_barra(pct int, colore text) returns text
language sql immutable as $$
  select '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr>'
    || case when greatest(0, least(100, coalesce(pct, 0))) > 0 then '<td width="' || greatest(1, least(100, pct)) || '%" bgcolor="' || colore || '" style="background:' || colore || ';height:14px;font-size:0;line-height:0">&nbsp;</td>' else '' end
    || case when coalesce(pct, 0) < 100 then '<td bgcolor="#E4EBED" style="background:#E4EBED;height:14px;font-size:0;line-height:0">&nbsp;</td>' else '' end
    || '</tr></table>'
$$;

-- attività del CRM valide (senza le copie segnate dall'SQL 15, se c'è)
create or replace function public._mc_crm_righe(da date, a date) returns table(persona text, giorno date, n bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if to_regclass('public.app_crm_attivita') is null then return; end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'app_crm_attivita' and column_name = 'doppione_di') then
    return query execute 'select persona, quando::date, count(*) from public.app_crm_attivita where doppione_di is null and quando::date between $1 and $2 group by 1, 2' using da, a;
  else
    return query execute 'select persona, quando::date, count(*) from public.app_crm_attivita where quando::date between $1 and $2 group by 1, 2' using da, a;
  end if;
end $$;

create or replace function public._mc_crm_ultimo() returns date
language plpgsql stable security definer set search_path = public as $$
declare u date;
begin
  if to_regclass('public.app_crm_attivita') is null then return null; end if;
  execute 'select max(quando)::date from public.app_crm_attivita' into u;
  return u;
end $$;

-- persona della Mappa ↔ responsabile del CRM (il cognome è una delle parole del nome, come nell'app)
create or replace function public._mc_crm_di(persona text, crm text) returns boolean
language sql immutable as $$ select coalesce(crm, '') <> '' and lower(crm) = any(regexp_split_to_array(lower(coalesce(persona, '')), '[\s,]+')) $$;

-- CRM di una settimana (lun–ven): solo fino all'ultimo giorno con i dati
create or replace function public._mc_crm_sett(lun date, ultimo date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cal jsonb := public._mc_cal(); fd date := least(lun + 4, coalesce(ultimo, lun - 1)); gg int := 0; d date; per jsonb := '{}'::jsonb; pp record;
begin
  d := lun; while d <= fd loop if public._mc_lavorativo(d, cal) then gg := gg + 1; end if; d := d + 1; end loop;
  for pp in select name from public.app_people where not is_visitor loop
    per := per || jsonb_build_object(pp.name, (
      select jsonb_build_object('crm', coalesce(sum(c.n), 0), 'collegato', count(*) > 0,
        'senza', coalesce(jsonb_agg(to_char(c.giorno, 'YYYY-MM-DD') order by c.giorno) filter (where not exists (
            select 1 from public.app_daily dd where dd.person = pp.name and dd.day = c.giorno and not dd.annullata and (coalesce(dd.n, 0) > 0 or coalesce(dd.ore, 0) > 0))), '[]'::jsonb))
      from public._mc_crm_righe(lun, fd) c where public._mc_crm_di(pp.name, c.persona)));
  end loop;
  return jsonb_build_object('dal', lun, 'fino', case when fd >= lun then fd end, 'giorni', gg, 'persone', per);
end $$;

-- CRM per il resoconto: settimana precedente, settimana prima, 4 settimane; giorni mancanti; daily task mancanti
create or replace function public._mc_crm(lun date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cal jsonb := public._mc_cal(); u date := public._mc_crm_ultimo(); s0 jsonb; s1 jsonb; s2 jsonb; s3 jsonb; manca jsonb := '[]'::jsonb; d date; k text; per jsonb := '{}'::jsonb;
  tm numeric; gm int; tot int := 0; testo text := '';
begin
  if u is null then return jsonb_build_object('ultimo', null); end if;
  d := greatest(lun, u + 1); while d <= lun + 4 loop if public._mc_lavorativo(d, cal) then manca := manca || to_jsonb(to_char(d, 'YYYY-MM-DD')); end if; d := d + 1; end loop;
  s0 := public._mc_crm_sett(lun, u); s1 := public._mc_crm_sett(lun - 7, u); s2 := public._mc_crm_sett(lun - 14, u); s3 := public._mc_crm_sett(lun - 21, u);
  gm := (s0->>'giorni')::int + (s1->>'giorni')::int + (s2->>'giorni')::int + (s3->>'giorni')::int;
  for k in select jsonb_object_keys(s0->'persone') loop
    tm := coalesce((s0->'persone'->k->>'crm')::numeric, 0) + coalesce((s1->'persone'->k->>'crm')::numeric, 0) + coalesce((s2->'persone'->k->>'crm')::numeric, 0) + coalesce((s3->'persone'->k->>'crm')::numeric, 0);
    per := per || jsonb_build_object(k, jsonb_build_object(
      'crm', (s0->'persone'->k->>'crm')::numeric,
      'g0', case when (s0->>'giorni')::int > 0 then round((s0->'persone'->k->>'crm')::numeric / (s0->>'giorni')::int, 1) end,
      'g1', case when (s1->>'giorni')::int > 0 then round((s1->'persone'->k->>'crm')::numeric / (s1->>'giorni')::int, 1) end,
      'gm', case when gm > 0 then round(tm / gm, 1) end,
      'collegato', coalesce((s0->'persone'->k->>'collegato')::boolean, false) or coalesce((s1->'persone'->k->>'collegato')::boolean, false) or tm > 0,
      'senza', s0->'persone'->k->'senza'));
    if jsonb_array_length(coalesce(s0->'persone'->k->'senza', '[]'::jsonb)) > 0 then
      tot := tot + jsonb_array_length(s0->'persone'->k->'senza');
      testo := testo || case when testo = '' then '' else '; ' end || public._mc_esc(public._mc_nome(k)) || ' ('
        || (select string_agg(public._mc_data(x::date), ', ') from jsonb_array_elements_text(s0->'persone'->k->'senza') x) || ')';
    end if;
  end loop;
  return jsonb_build_object('ultimo', u, 'manca', manca, 'fino', s0->>'fino', 'giorni', s0->'giorni', 'giorni_prima', s1->'giorni', 'giorni_mese', gm, 'persone', per,
    'senza_tot', tot, 'senza_testo', case when testo = '' then '' else 'il CRM ha email ma nella Mappa non c''è il daily task: ' || testo || '. Il carico di quei giorni è più basso del vero finché non si inserisce.' end);
end $$;

-- parte dell'email: «In evidenza» + «Email del CRM e daily task»
create or replace function public._mc_crm_html(d jsonb) returns text
language plpgsql immutable as $$
declare c jsonb := d->'crm'; h text := ''; e jsonb; k text; ev text := '';
  th text := 'style="text-align:left;padding:6px 8px;background:#41525D;color:#fff;font-weight:600;font-size:12px"';
  thn text := 'style="text-align:right;padding:6px 8px;background:#41525D;color:#fff;font-weight:600;font-size:12px"';
  tdc text := 'style="padding:6px 8px;border-bottom:1px solid #E4EBED;font-size:13px"';
  tdn text := 'style="padding:6px 8px;border-bottom:1px solid #E4EBED;font-size:13px;text-align:right;white-space:nowrap"';
  bt text; bo text; bm text; bc text; vt numeric := 0; vo numeric := 0; vm numeric := 0; vc numeric := 0;
begin
  -- in evidenza (settimana precedente)
  for k, e in select key, value from jsonb_each(d->'settimana'->'persone') loop
    if (e->>'tot')::numeric > vt then vt := (e->>'tot')::numeric; bt := k; end if;
    if (e->>'occ') is not null and (e->>'occ')::numeric <= 100 and (e->>'occ')::numeric > vo then vo := (e->>'occ')::numeric; bo := k; end if;
    if coalesce((e->>'mail')::numeric, 0) > vm then vm := (e->>'mail')::numeric; bm := k; end if;
    if coalesce((c->'persone'->k->>'g0')::numeric, 0) > vc then vc := (c->'persone'->k->>'g0')::numeric; bc := k; end if;
  end loop;
  if bt is not null then ev := ev || 'Più ore impegnate: <b>' || public._mc_esc(public._mc_nome(bt)) || '</b> (' || public._mc_h(vt) || ' h)'; end if;
  if bo is not null then ev := ev || ' · Occupazione più alta entro il 100%: <b>' || public._mc_esc(public._mc_nome(bo)) || '</b> (' || vo || '%)'; end if;
  if bm is not null then ev := ev || ' · Più mail nei daily task: <b>' || public._mc_esc(public._mc_nome(bm)) || '</b> (' || vm || ')'; end if;
  if bc is not null then ev := ev || ' · Più email nel CRM al giorno: <b>' || public._mc_esc(public._mc_nome(bc)) || '</b> (' || public._mc_h(vc) || ')'; end if;
  if ev <> '' then h := h || '<h2 style="font-size:16px;margin:16px 0 6px">In evidenza nella settimana</h2><p style="font-size:13px;margin:0;line-height:1.6">' || ev || '</p>'; end if;
  -- CRM
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">Email del CRM e daily task</h2>';
  if c->>'ultimo' is null then return h || '<p style="font-size:13px;color:#41525D">Nessuna attività del CRM caricata: importa l''export «Closed Activities» in Report CRM.</p>'; end if;
  if jsonb_array_length(coalesce(c->'manca', '[]'::jsonb)) > 0 then
    h := h || '<div style="margin:0 0 8px;padding:10px 14px;border-left:4px solid #F39B00;background:#FFF5E6;font-size:13px"><b>Dati del CRM fino a ' || public._mc_data((c->>'ultimo')::date) || '.</b> Mancano '
      || (select string_agg(public._mc_data(x::date), ', ') from jsonb_array_elements_text(c->'manca') x) || ': importa l''ultimo export in Report CRM. Le email sono contate solo nei giorni con i dati e confrontate al giorno.</div>';
  else
    h := h || '<p style="font-size:12px;color:#41525D;margin:0 0 6px">Dati del CRM completi (ultimo giorno: ' || public._mc_data((c->>'ultimo')::date) || '). Email confrontate al giorno.</p>';
  end if;
  h := h || '<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr><th ' || th || '>Persona</th><th ' || thn || '>Email CRM<br><span style="font-weight:400">' || coalesce((c->>'giorni'), '0') || ' giorni</span></th><th ' || thn || '>Al giorno</th><th ' || thn || '>Sett. prima<br><span style="font-weight:400">al giorno</span></th><th ' || thn || '>Mese<br><span style="font-weight:400">al giorno</span></th><th ' || th || '>Senza daily task</th></tr>';
  for k, e in select key, value from jsonb_each(c->'persone') order by coalesce((value->>'g0')::numeric, -1) desc loop
    if not coalesce((e->>'collegato')::boolean, false) then continue; end if;
    h := h || '<tr><td ' || tdc || '>' || public._mc_esc(public._mc_nome(k)) || '</td><td ' || tdn || '>' || coalesce(e->>'crm', '0') || '</td><td ' || tdn || '><b>' || coalesce(public._mc_h((e->>'g0')::numeric), '–') || '</b></td>'
      || '<td ' || tdn || '>' || coalesce(public._mc_h((e->>'g1')::numeric), '–') || '<br><span style="font-size:11px">' || public._mc_var((e->>'g0')::numeric, (e->>'g1')::numeric) || '</span></td>'
      || '<td ' || tdn || '>' || coalesce(public._mc_h((e->>'gm')::numeric), '–') || '<br><span style="font-size:11px">' || public._mc_var((e->>'g0')::numeric, (e->>'gm')::numeric) || '</span></td>'
      || '<td ' || tdc || '>' || case when jsonb_array_length(coalesce(e->'senza', '[]'::jsonb)) = 0 then '<span style="color:#2E7D32">nessuno</span>' else '<b style="color:#C0392B">' || (select string_agg(public._mc_data(x::date), ', ') from jsonb_array_elements_text(e->'senza') x) || '</b>' end || '</td></tr>';
  end loop;
  return h || '</table>';
end $$;

create or replace function public.app_riepilogo_dati(lun date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare crm_d jsonb; s0 jsonb; s1 jsonb; s2 jsonb; s3 jsonb; plun date := lun + 7; pven date := lun + 11; prossima jsonb; cons jsonb := '[]'::jsonb; nonconf jsonb := '[]'::jsonb;
begin
  s0 := public._mc_stat(lun); s1 := public._mc_stat(lun - 7); s2 := public._mc_stat(lun - 14); s3 := public._mc_stat(lun - 21);
  if to_regclass('public.app_consuntivi') is not null then
    select coalesce(jsonb_agg(k order by k), '[]'::jsonb) into nonconf from jsonb_each(s0->'persone') e(k, v) where v->'fatte' = 'null'::jsonb and (v->>'tot')::numeric > 0;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('persona', person, 'tot', tot, 'cap', cap, 'occ', case when cap > 0 then round(100 * tot / cap) else null end) order by tot desc), '[]'::jsonb)
    into prossima
  from (select person, sum(prog + daily) tot, sum(cap) cap from public._mc_carico(plun, pven) group by person) t;
  if to_regclass('public.app_progetti_extra') is not null then
    select coalesce(jsonb_agg(jsonb_build_object('progetto', nome, 'crm', crm, 'persona', person, 'consegna', to_char(consegna, 'YYYY-MM-DD'),
             'fine', to_char(fine, 'YYYY-MM-DD'), 'ritardo', fine > consegna) order by consegna), '[]'::jsonb) into cons
    from (
      select p.name nome, p.crm, p.person, e.consegna,
        (select max(gg) from (
           select k::date gg from jsonb_object_keys(case when jsonb_typeof(p.dates) = 'object' then p.dates else '{}'::jsonb end) k
           union all select public._mc_fine(p.start_date, p.days) where p.dates is null) z) fine
      from public.app_progetti_extra e join public.app_projects p on p.id = e.id
      where e.consegna is not null) t
    where consegna between lun - 7 and pven + 7 or (fine > consegna and fine >= lun);
  end if;
  crm_d := public._mc_crm(lun);
  return jsonb_build_object('crm', crm_d, 'dal', lun, 'al', lun + 4, 'settimana', s0, 'prima', s1, 'mese', public._mc_media(array[s0, s1, s2, s3]),
    'andamento', jsonb_build_array(s3, s2, s1, s0), 'prossima_dal', plun, 'prossima_al', pven,
    'prossima', prossima, 'consegne', cons, 'non_confermate', nonconf);
end $$;

create or replace function public.app_riepilogo_html(d jsonb) returns text
language plpgsql immutable as $$
declare h text; e jsonb; k text; s0 jsonb := d->'settimana'->'team'; s1 jsonb := d->'prima'->'team'; m jsonb := d->'mese'->'team'; col text; occ text; mx numeric := 100; w jsonb; i int := 0;
  th text := 'style="text-align:left;padding:6px 8px;background:#41525D;color:#fff;font-weight:600;font-size:12px"';
  thn text := 'style="text-align:right;padding:6px 8px;background:#41525D;color:#fff;font-weight:600;font-size:12px"';
  tdc text := 'style="padding:6px 8px;border-bottom:1px solid #E4EBED;font-size:13px"';
  tdn text := 'style="padding:6px 8px;border-bottom:1px solid #E4EBED;font-size:13px;text-align:right;white-space:nowrap"';
  link text := 'https://obotechhub.github.io/mappa-carichi/';
  sett text; prima text;
begin
  sett := public._mc_data((d->'settimana'->>'dal')::date) || '–' || public._mc_data((d->'settimana'->>'al')::date);
  prima := public._mc_data((d->'prima'->>'dal')::date) || '–' || public._mc_data((d->'prima'->>'al')::date);
  h := '<table role="presentation" width="640" align="center" cellpadding="0" cellspacing="0" border="0" style="width:640px;max-width:640px;margin:0 auto;border-collapse:collapse"><tr><td style="font-family:Arial,Helvetica,sans-serif;color:#282A31;font-size:13px">'
    || '<div style="border-top:4px solid #F39B00;padding:14px 0 4px"><div style="font-size:11px;letter-spacing:.08em;color:#F39B00;font-weight:700">MAPPA CARICHI · UFFICIO TECNICO</div>'
    || '<h1 style="font-size:22px;margin:4px 0 2px">Resoconto della settimana precedente</h1>'
    || '<div style="color:#41525D;font-size:14px">Da lunedì ' || public._mc_data((d->>'dal')::date) || ' a venerdì ' || public._mc_data((d->>'al')::date) || ' ' || extract(year from (d->>'al')::date)
    || ', a confronto con la settimana prima (' || prima || ') e con il mese (media delle ultime 4 settimane)</div></div>'
    -- riquadri
    || '<table role="presentation" style="border-collapse:separate;border-spacing:8px;margin:10px -8px"><tr>'
    || '<td style="background:#E4EBED;border-radius:8px;padding:10px 14px;vertical-align:top"><div style="font-size:22px;font-weight:700">' || public._mc_h((s0->>'tot')::numeric) || ' h</div><div style="font-size:12px;color:#41525D">ore impegnate</div>'
    || '<div style="font-size:12px;margin-top:4px">' || public._mc_var((s0->>'tot')::numeric, (s1->>'tot')::numeric) || ' sett. prima<br>' || public._mc_var((s0->>'tot')::numeric, (m->>'tot')::numeric) || ' mese</div></td>'
    || '<td style="background:#282A31;color:#fff;border-radius:8px;padding:10px 14px;vertical-align:top"><div style="font-size:22px;font-weight:700;color:#F39B00">' || coalesce((s0->>'occ') || '%', '–') || '</div><div style="font-size:12px">occupazione su ' || public._mc_h((s0->>'cap')::numeric) || ' h disponibili</div>'
    || '<div style="font-size:12px;margin-top:4px;color:#C5D9DE">sett. prima ' || coalesce((s1->>'occ') || '%', '–') || ' · mese ' || coalesce((m->>'occ') || '%', '–') || '</div></td>'
    || '<td style="background:#E4EBED;border-radius:8px;padding:10px 14px;vertical-align:top"><div style="font-size:22px;font-weight:700">' || public._mc_h((s0->>'oltre')::numeric) || '</div><div style="font-size:12px;color:#41525D">giorni-persona oltre le ore disponibili</div>'
    || '<div style="font-size:12px;margin-top:4px">sett. prima ' || public._mc_h((s1->>'oltre')::numeric) || ' · mese ' || public._mc_h((m->>'oltre')::numeric) || '</div></td>'
    || '</tr></table>';
  -- confronto
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">Confronto</h2><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr><th ' || th || '>Team</th>'
    || '<th ' || thn || '>Sett. precedente<br><span style="font-weight:400">' || sett || '</span></th><th ' || thn || '>Sett. prima<br><span style="font-weight:400">' || prima || '</span></th><th ' || thn || '>Mese<br><span style="font-weight:400">media 4 sett.</span></th></tr>';
  h := h
    || '<tr><td ' || tdc || '>Ore impegnate</td><td ' || tdn || '><b>' || public._mc_h((s0->>'tot')::numeric) || ' h</b></td><td ' || tdn || '>' || public._mc_h((s1->>'tot')::numeric) || ' h<br><span style="font-size:11px">' || public._mc_var((s0->>'tot')::numeric, (s1->>'tot')::numeric) || '</span></td><td ' || tdn || '>' || public._mc_h((m->>'tot')::numeric) || ' h<br><span style="font-size:11px">' || public._mc_var((s0->>'tot')::numeric, (m->>'tot')::numeric) || '</span></td></tr>'
    || '<tr><td ' || tdc || '>di cui daily task</td><td ' || tdn || '><b>' || public._mc_h((s0->>'daily')::numeric) || ' h</b></td><td ' || tdn || '>' || public._mc_h((s1->>'daily')::numeric) || ' h<br><span style="font-size:11px">' || public._mc_var((s0->>'daily')::numeric, (s1->>'daily')::numeric) || '</span></td><td ' || tdn || '>' || public._mc_h((m->>'daily')::numeric) || ' h<br><span style="font-size:11px">' || public._mc_var((s0->>'daily')::numeric, (m->>'daily')::numeric) || '</span></td></tr>'
    || '<tr><td ' || tdc || '>Ore disponibili</td><td ' || tdn || '><b>' || public._mc_h((s0->>'cap')::numeric) || ' h</b></td><td ' || tdn || '>' || public._mc_h((s1->>'cap')::numeric) || ' h<br><span style="font-size:11px">' || public._mc_var((s0->>'cap')::numeric, (s1->>'cap')::numeric) || '</span></td><td ' || tdn || '>' || public._mc_h((m->>'cap')::numeric) || ' h<br><span style="font-size:11px">' || public._mc_var((s0->>'cap')::numeric, (m->>'cap')::numeric) || '</span></td></tr>'
    || '<tr><td ' || tdc || '>Occupazione</td><td ' || tdn || '><b>' || coalesce((s0->>'occ') || '%', '–') || '</b></td><td ' || tdn || '>' || coalesce((s1->>'occ') || '%', '–') || '<br><span style="font-size:11px">' || public._mc_var((s0->>'occ')::numeric, (s1->>'occ')::numeric, true) || '</span></td><td ' || tdn || '>' || coalesce((m->>'occ') || '%', '–') || '<br><span style="font-size:11px">' || public._mc_var((s0->>'occ')::numeric, (m->>'occ')::numeric, true) || '</span></td></tr>'
    || '<tr><td ' || tdc || '>Assenze</td><td ' || tdn || '><b>' || public._mc_h((s0->>'ass')::numeric) || ' h</b></td><td ' || tdn || '>' || public._mc_h((s1->>'ass')::numeric) || ' h<br><span style="font-size:11px">' || public._mc_var((s0->>'ass')::numeric, (s1->>'ass')::numeric) || '</span></td><td ' || tdn || '>' || public._mc_h((m->>'ass')::numeric) || ' h<br><span style="font-size:11px">' || public._mc_var((s0->>'ass')::numeric, (m->>'ass')::numeric) || '</span></td></tr>'
    || '<tr><td ' || tdc || '>Giorni-persona oltre</td><td ' || tdn || '><b>' || public._mc_h((s0->>'oltre')::numeric) || '</b></td><td ' || tdn || '>' || public._mc_h((s1->>'oltre')::numeric) || '<br><span style="font-size:11px">' || public._mc_var((s0->>'oltre')::numeric, (s1->>'oltre')::numeric) || '</span></td><td ' || tdn || '>' || public._mc_h((m->>'oltre')::numeric) || '<br><span style="font-size:11px">' || public._mc_var((s0->>'oltre')::numeric, (m->>'oltre')::numeric) || '</span></td></tr>'
    || '<tr><td ' || tdc || '>Mail dei daily task</td><td ' || tdn || '><b>' || coalesce(public._mc_h((s0->>'mail')::numeric), '–') || '</b></td><td ' || tdn || '>' || coalesce(public._mc_h((s1->>'mail')::numeric), '–') || '<br><span style="font-size:11px">' || public._mc_var((s0->>'mail')::numeric, (s1->>'mail')::numeric) || '</span></td><td ' || tdn || '>' || coalesce(public._mc_h((m->>'mail')::numeric), '–') || '<br><span style="font-size:11px">' || public._mc_var((s0->>'mail')::numeric, (m->>'mail')::numeric) || '</span></td></tr>'
    || '<tr><td ' || tdc || '>Ore fatte confermate</td><td ' || tdn || '><b>' || coalesce(public._mc_h((s0->>'fatte')::numeric) || ' h', '–') || '</b></td><td ' || tdn || '>' || coalesce(public._mc_h((s1->>'fatte')::numeric) || ' h', '–') || '<br><span style="font-size:11px">' || public._mc_var((s0->>'fatte')::numeric, (s1->>'fatte')::numeric) || '</span></td><td ' || tdn || '>' || coalesce(public._mc_h((m->>'fatte')::numeric) || ' h', '–') || '<br><span style="font-size:11px">' || public._mc_var((s0->>'fatte')::numeric, (m->>'fatte')::numeric) || '</span></td></tr>'
    || '</table><p style="font-size:12px;color:#41525D;margin:4px 0 0">Ore disponibili = 8 h per giorno lavorativo, tolti festivi, chiusure aziendali e assenze. Mese = media delle 4 settimane fino a quella precedente compresa.</p>';
  h := h || public._mc_crm_html(d);
  -- andamento delle 4 settimane (barre dell'occupazione)
  for w in select * from jsonb_array_elements(d->'andamento') loop mx := greatest(mx, coalesce((w->'team'->>'occ')::numeric, 0)); end loop;
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">Andamento delle ultime 4 settimane (occupazione del team)</h2><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">';
  for w in select * from jsonb_array_elements(d->'andamento') loop
    i := i + 1;
    h := h || '<tr><td style="padding:4px 8px 4px 0;font-size:12px;white-space:nowrap;width:110px;color:#41525D">' || public._mc_data((w->>'dal')::date) || '–' || public._mc_data((w->>'al')::date) || '</td>'
      || '<td style="padding:4px 0">' || public._mc_barra(round(100 * coalesce((w->'team'->>'occ')::numeric, 0) / mx)::int, case when (w->'team'->>'occ')::numeric > 100 then '#C0392B' when i = 4 then '#F39B00' else '#7694A4' end) || '</td>'
      || '<td style="padding:4px 0 4px 8px;font-size:12px;text-align:right;white-space:nowrap;width:120px"><b>' || coalesce((w->'team'->>'occ') || '%', '–') || '</b> · ' || public._mc_h((w->'team'->>'tot')::numeric) || ' h</td></tr>';
  end loop;
  h := h || '</table>';
  -- per persona
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">Per persona (occupazione)</h2><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr>'
    || '<th ' || th || '>Persona</th><th ' || thn || '>Sett. precedente</th><th ' || thn || '>Sett. prima</th><th ' || thn || '>Mese</th><th ' || thn || '>Ore</th><th ' || thn || '>Fatte</th></tr>';
  for k, e in select key, value from jsonb_each(d->'settimana'->'persone') order by (value->>'tot')::numeric desc loop
    col := case when (e->>'occ') is null then '#41525D' when (e->>'occ')::numeric > 100 then '#C0392B' when (e->>'occ')::numeric >= 90 then '#B7791F' when (e->>'occ')::numeric < 50 then '#2E7D32' else '#282A31' end;
    h := h || '<tr><td ' || tdc || '>' || public._mc_esc(public._mc_nome(k)) || case when (e->>'ass')::numeric > 0 then ' <span style="color:#7694A4;font-size:12px">(−' || public._mc_h((e->>'ass')::numeric) || ' h ass.)</span>' else '' end || '</td>'
      || '<td ' || tdn || '><b style="color:' || col || '">' || coalesce((e->>'occ') || '%', 'assente') || '</b>' || case when (e->>'oltre')::int > 0 then ' <span style="color:#C0392B;font-size:12px">' || (e->>'oltre') || ' g oltre</span>' else '' end || '</td>'
      || '<td ' || tdn || '>' || coalesce((d->'prima'->'persone'->k->>'occ') || '%', '–') || '</td>'
      || '<td ' || tdn || '>' || coalesce((d->'mese'->'persone'->k->>'occ') || '%', '–') || '<br><span style="font-size:11px">' || public._mc_var((e->>'occ')::numeric, (d->'mese'->'persone'->k->>'occ')::numeric, true) || '</span></td>'
      || '<td ' || tdn || '>' || public._mc_h((e->>'tot')::numeric) || ' h</td>'
      || '<td ' || tdn || '>' || case when e->'fatte' is null then '–' when e->'fatte' = 'null'::jsonb then case when (e->>'tot')::numeric > 0 then '<span style="color:#C0392B">non confermate</span>' else '–' end else public._mc_h((e->>'fatte')::numeric) || ' h' end || '</td></tr>';
  end loop;
  h := h || '</table>';
  -- da ricordare
  if jsonb_array_length(coalesce(d->'non_confermate', '[]'::jsonb)) > 0 then
    h := h || '<div style="margin:14px 0;padding:10px 14px;border-left:4px solid #F39B00;background:#FFF5E6"><b>Da ricordare:</b> non hanno ancora confermato le ore fatte della settimana precedente: '
      || (select string_agg(public._mc_esc(public._mc_nome(x)), ', ') from jsonb_array_elements_text(d->'non_confermate') x) || '.</div>';
  end if;
  if (coalesce((d->'crm'->>'senza_tot')::int, 0) > 0) then
    h := h || '<div style="margin:14px 0;padding:10px 14px;border-left:4px solid #F39B00;background:#FFF5E6"><b>Daily task mancanti:</b> ' || (d->'crm'->>'senza_testo') || '</div>';
  end if;
  -- consegne
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">Consegne</h2>';
  if jsonb_array_length(coalesce(d->'consegne', '[]'::jsonb)) = 0 then
    h := h || '<p style="font-size:13px;color:#41525D">Nessuna consegna in ritardo o nelle prossime due settimane.</p>';
  else
    h := h || '<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr><th ' || th || '>Consegna</th><th ' || th || '>Progetto</th><th ' || th || '>Persona</th><th ' || th || '>Ultimo giorno pianificato</th><th ' || th || '>Stato</th></tr>';
    for e in select * from jsonb_array_elements(d->'consegne') loop
      h := h || '<tr><td ' || tdc || '>' || public._mc_data((e->>'consegna')::date) || '</td><td ' || tdc || '>' || public._mc_esc(case when coalesce(e->>'crm', '') <> '' then (e->>'crm') || ' · ' else '' end || (e->>'progetto')) || '</td>'
        || '<td ' || tdc || '>' || public._mc_esc(public._mc_nome(e->>'persona')) || '</td><td ' || tdc || '>' || coalesce(public._mc_data((e->>'fine')::date), '–') || '</td>'
        || '<td ' || tdc || '>' || case when (e->>'ritardo')::boolean then '<b style="color:#C0392B">in ritardo</b>' else '<span style="color:#2E7D32">in tempo</span>' end || '</td></tr>';
    end loop;
    h := h || '</table>';
  end if;
  -- settimana che inizia
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">Questa settimana (' || public._mc_data((d->>'prossima_dal')::date) || ' – ' || public._mc_data((d->>'prossima_al')::date) || ')</h2><ul style="font-size:13px;padding-left:18px;margin:0">';
  for e in select * from jsonb_array_elements(d->'prossima') loop
    occ := coalesce((e->>'occ') || '%', '–');
    h := h || '<li style="margin:3px 0">' || public._mc_esc(public._mc_nome(e->>'persona')) || ': ' || public._mc_h((e->>'tot')::numeric) || ' h su ' || public._mc_h((e->>'cap')::numeric) || ' h — '
      || case when (e->>'occ') is null and (e->>'tot')::numeric > 0 then '<b style="color:#C0392B">assente tutta la settimana ma con ore pianificate</b>' when (e->>'occ') is null then 'assente tutta la settimana'
              when (e->>'occ')::numeric > 100 then '<b style="color:#C0392B">' || occ || ' sovraccarico</b>'
              when (e->>'occ')::numeric < 50 then '<b style="color:#2E7D32">' || occ || ' ha spazio</b>'
              else occ end || '</li>';
  end loop;
  h := h || '</ul><p style="margin:18px 0 6px"><a href="' || link || '#cru" style="background:#F39B00;color:#fff;text-decoration:none;padding:9px 16px;border-radius:6px;font-weight:700;font-size:14px">Apri il Cruscotto</a></p>'
    || '<p style="font-size:11px;color:#7694A4;margin-top:16px">Email automatica di OBO Hub · Mappa carichi, ogni lunedì alle 6:00. Dal Cruscotto puoi scaricare la presentazione con lo stesso periodo.</p></td></tr></table>';
  return h;
end $$;

revoke all on function public._mc_barra(int, text), public._mc_crm_righe(date, date), public._mc_crm_ultimo(), public._mc_crm_di(text, text), public._mc_crm_sett(date, date),
  public._mc_crm(date), public._mc_crm_html(jsonb), public.app_riepilogo_dati(date), public.app_riepilogo_html(jsonb) from public, anon, authenticated;

-- Controllo finale: deve dire «SQL 16 email del lunedì: fatto»
select case when to_regprocedure('public._mc_crm(date)') is not null and to_regprocedure('public._mc_barra(integer, text)') is not null
            then 'SQL 16 email del lunedì: fatto' else 'SQL 16: MANCA QUALCOSA' end as controllo,
       public._mc_crm_ultimo() as ultimo_giorno_crm;
