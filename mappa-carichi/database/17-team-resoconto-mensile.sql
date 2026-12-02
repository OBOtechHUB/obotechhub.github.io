-- =====================================================================
-- Mappa carichi · SQL 17 · Team, resoconto mensile ed email da mandare alle persone (02/12/2026)
-- Richieste di Marco: «in admin fammi creare i team e chi includere dentro; oltre all'invio settimanale,
-- a inizio mese successivo manda il resoconto mensile precedente»; «nel resoconto mensile crea delle mail
-- per me da mandare alla singola persona».
-- Cosa fa:
--  1. TEAM: l'amministratore crea i team in Admin → Team (nome, persone, «nel resoconto» sì/no, email delle persone).
--     Tutti leggono i team (filtro Team nel Cruscotto), solo l'admin li cambia. Niente si cancella:
--     un team tolto resta con annullato = true e ogni salvataggio tiene la versione precedente in app_team_storico.
--  2. RESOCONTO: se ci sono team «nel resoconto», arriva UNA EMAIL PER TEAM con solo le sue persone;
--     se non ci sono team, un'email con tutti (come oggi).
--     · ogni lunedì alle 6:00: settimana precedente, confronto con la settimana prima e con il mese (4 settimane);
--     · il 1° di ogni mese alle 6:00: mese precedente, confronto con il mese prima e con la media degli ultimi 3 mesi,
--       andamento degli ultimi 6 mesi e, in fondo, un'email già scritta per ogni persona (pulsante «Scrivi a …»):
--       si apre nel programma di posta di Marco, da controllare e mandare (non parte da sola).
-- Si esegue dopo SQL 14 e 16 (e 15 se c'è). Si può rieseguire.
-- Prove: select public.app_resoconto_invia('settimana', true);   select public.app_resoconto_invia('mese', true);
-- =====================================================================

alter table public.app_riepiloghi add column if not exists tipo text not null default 'settimana';
alter table public.app_riepiloghi add column if not exists team text not null default '';

-- ---------- 1. Team ----------
create table if not exists public.app_team_storico (
  sid bigserial primary key, valore text not null, da_chi text not null, salvata_at timestamptz not null default now()
);
alter table public.app_team_storico enable row level security;
revoke all on public.app_team_storico from anon, authenticated;

create or replace function public._mc_team() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  begin v := (select value::jsonb from public.app_settings where key = 'team'); exception when others then v := null; end;
  return coalesce(v, '{"team":[],"email":{}}'::jsonb);
end $$;

-- tutti gli utenti collegati leggono i team (le email delle persone solo l'admin)
create or replace function public.app_team_get(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; v jsonb := public._mc_team();
begin
  s := public._sess(p->>'token');
  return jsonb_build_object('team', coalesce(v->'team', '[]'::jsonb), 'email', case when s.role = 'admin' then coalesce(v->'email', '{}'::jsonb) else '{}'::jsonb end);
end $$;

create or replace function public.app_team_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; t jsonb := '[]'::jsonb; x jsonb; pp jsonb; n text; em jsonb := '{}'::jsonb; k text; v text; vecchio text;
begin
  s := public._sess(p->>'token');
  if s.role <> 'admin' then raise exception 'NON_AUTORIZZATO'; end if;
  if jsonb_typeof(coalesce(p->'team', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p->'team', '[]'::jsonb)) > 40 then return jsonb_build_object('error', 'Al massimo 40 team.'); end if;
  for x in select * from jsonb_array_elements(coalesce(p->'team', '[]'::jsonb)) loop
    n := left(btrim(coalesce(x->>'nome', '')), 60);
    if n = '' then return jsonb_build_object('error', 'Ogni team deve avere un nome.'); end if;
    pp := '[]'::jsonb;
    for v in select distinct y from jsonb_array_elements_text(coalesce(x->'persone', '[]'::jsonb)) y loop
      if exists (select 1 from public.app_people where name = v) then pp := pp || to_jsonb(v); end if;
    end loop;
    t := t || jsonb_build_array(jsonb_build_object('id', left(coalesce(nullif(x->>'id', ''), md5(random()::text)), 40), 'nome', n, 'persone', pp,
      'resoconto', coalesce((x->>'resoconto')::boolean, true), 'annullato', coalesce((x->>'annullato')::boolean, false)));
  end loop;
  for k, v in select key, value from jsonb_each_text(coalesce(p->'email', '{}'::jsonb)) loop
    v := lower(btrim(coalesce(v, '')));
    if v = '' then continue; end if;
    if v !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then return jsonb_build_object('error', 'Email non valida: ' || v); end if;
    if exists (select 1 from public.app_people where name = k) then em := em || jsonb_build_object(k, left(v, 120)); end if;
  end loop;
  select value into vecchio from public.app_settings where key = 'team';
  insert into public.app_team_storico(valore, da_chi) values (coalesce(vecchio, ''), s.name);
  insert into public.app_settings(key, value) values ('team', '{}') on conflict (key) do nothing;
  update public.app_settings set value = jsonb_build_object('team', t, 'email', em)::text where key = 'team';
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public._mc_team(), public.app_team_get(jsonb), public.app_team_set(jsonb) from public;
grant execute on function public.app_team_get(jsonb), public.app_team_set(jsonb) to anon, authenticated;

-- ---------- 2. Resoconto settimanale e mensile ----------
create or replace function public._mc_mese(d date) returns text
language sql immutable as $$ select (array['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'])[extract(month from d)::int] || ' ' || extract(year from d)::int $$;

-- testo per un indirizzo mailto: (caratteri speciali codificati)
create or replace function public._mc_url(t text) returns text
language plpgsql immutable as $$
declare r text := ''; b bytea := convert_to(coalesce(t, ''), 'UTF8'); i int; c int;
begin
  for i in 0 .. length(b) - 1 loop
    c := get_byte(b, i);
    if (c between 48 and 57) or (c between 65 and 90) or (c between 97 and 122) or c in (45, 46, 95, 126) then r := r || chr(c);
    else r := r || '%' || upper(lpad(to_hex(c), 2, '0')); end if;
  end loop;
  return r;
end $$;

create or replace function public._mc_stat_p(da date, a date, ppl text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare per jsonb; team jsonb;
begin
  create temp table if not exists _mc_w(person text, giorno date, prog numeric, daily numeric, ass numeric, cap numeric) on commit drop;
  truncate _mc_w; insert into _mc_w select * from public._mc_carico(da, a) c where ppl is null or c.person = any(ppl);
  select coalesce(jsonb_object_agg(person, jsonb_build_object(
      'prog', prog, 'daily', daily, 'tot', prog + daily, 'cap', cap, 'ass', ass, 'oltre', oltre,
      'occ', case when cap > 0 then round(100 * (prog + daily) / cap) else null end,
      'mail', case when to_regclass('public.app_daily') is null then null else (select coalesce(sum(dd.n), 0) from public.app_daily dd where not dd.annullata and dd.day between da and a and dd.person = t.person) end,
      'fatte', case when to_regclass('public.app_consuntivi') is null then null else (select sum(c.ore) from public.app_consuntivi c where not c.annullata and c.settimana between da and a and c.person = t.person) end)), '{}'::jsonb)
    into per
  from (select person, sum(prog) prog, sum(daily) daily, sum(cap) cap, sum(ass) ass, count(*) filter (where prog + daily > cap + 0.01) oltre from _mc_w group by person) t;
  select jsonb_build_object('tot', coalesce(sum((v->>'tot')::numeric), 0), 'daily', coalesce(sum((v->>'daily')::numeric), 0), 'cap', coalesce(sum((v->>'cap')::numeric), 0),
      'ass', coalesce(sum((v->>'ass')::numeric), 0), 'oltre', coalesce(sum((v->>'oltre')::numeric), 0), 'mail', sum((v->>'mail')::numeric),
      'fatte', sum((v->>'fatte')::numeric), 'fatte_pian', sum((v->>'prog')::numeric) filter (where v->'fatte' <> 'null'::jsonb),
      'occ', case when sum((v->>'cap')::numeric) > 0 then round(100 * sum((v->>'tot')::numeric) / sum((v->>'cap')::numeric)) else null end)
    into team from jsonb_each(per) e(k, v);
  return jsonb_build_object('dal', da, 'al', a, 'persone', per, 'team', team);
end $$;

create or replace function public._mc_crm_per(da date, a date, ultimo date, ppl text[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cal jsonb := public._mc_cal(); fd date := least(a, coalesce(ultimo, da - 1)); gg int := 0; d date; per jsonb := '{}'::jsonb; pp record;
begin
  d := da; while d <= fd loop if public._mc_lavorativo(d, cal) then gg := gg + 1; end if; d := d + 1; end loop;
  for pp in select name from public.app_people where not is_visitor and (ppl is null or name = any(ppl)) loop
    per := per || jsonb_build_object(pp.name, (
      select jsonb_build_object('crm', coalesce(sum(c.n), 0), 'collegato', count(*) > 0,
        'senza', coalesce(jsonb_agg(to_char(c.giorno, 'YYYY-MM-DD') order by c.giorno) filter (where not exists (
            select 1 from public.app_daily dd where dd.person = pp.name and dd.day = c.giorno and not dd.annullata and (coalesce(dd.n, 0) > 0 or coalesce(dd.ore, 0) > 0))), '[]'::jsonb))
      from public._mc_crm_righe(da, fd) c where public._mc_crm_di(pp.name, c.persona)));
  end loop;
  return jsonb_build_object('dal', da, 'fino', case when fd >= da then fd end, 'giorni', gg, 'persone', per);
end $$;

create or replace function public._mc_crm_p(per0 date[], per1 date[], perm jsonb, ppl text[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cal jsonb := public._mc_cal(); u date := public._mc_crm_ultimo(); s0 jsonb; s1 jsonb; sm jsonb; pe jsonb; mm jsonb := '{}'::jsonb; manca jsonb := '[]'::jsonb; d date; k text; per jsonb := '{}'::jsonb;
  tm numeric; gm int; tot int := 0; testo text := '';
begin
  if u is null then return jsonb_build_object('ultimo', null); end if;
  d := greatest(per0[1], u + 1); while d <= per0[2] loop if public._mc_lavorativo(d, cal) then manca := manca || to_jsonb(to_char(d, 'YYYY-MM-DD')); end if; d := d + 1; end loop;
  s0 := public._mc_crm_per(per0[1], per0[2], u, ppl); s1 := public._mc_crm_per(per1[1], per1[2], u, ppl); gm := 0;
  for pe in select * from jsonb_array_elements(perm) loop
    sm := public._mc_crm_per((pe->>0)::date, (pe->>1)::date, u, ppl); gm := gm + (sm->>'giorni')::int;
    for k in select jsonb_object_keys(sm->'persone') loop mm := mm || jsonb_build_object(k, coalesce((mm->>k)::numeric, 0) + coalesce((sm->'persone'->k->>'crm')::numeric, 0)); end loop;
  end loop;
  for k in select jsonb_object_keys(s0->'persone') loop
    tm := coalesce((mm->>k)::numeric, 0);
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

create or replace function public._mc_crm_html2(d jsonb) returns text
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
  if ev <> '' then h := h || '<h2 style="font-size:16px;margin:16px 0 6px">' || (d->'L'->>'evTit') || '</h2><p style="font-size:13px;margin:0;line-height:1.6">' || ev || '</p>'; end if;
  -- CRM
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">Email del CRM e daily task</h2>';
  if c->>'ultimo' is null then return h || '<p style="font-size:13px;color:#41525D">Nessuna attività del CRM caricata: importa l''export «Closed Activities» in Report CRM.</p>'; end if;
  if jsonb_array_length(coalesce(c->'manca', '[]'::jsonb)) > 0 then
    h := h || '<div style="margin:0 0 8px;padding:10px 14px;border-left:4px solid #F39B00;background:#FFF5E6;font-size:13px"><b>Dati del CRM fino a ' || public._mc_data((c->>'ultimo')::date) || '.</b> Mancano '
      || (select string_agg(public._mc_data(x::date), ', ') from jsonb_array_elements_text(c->'manca') x) || ': importa l''ultimo export in Report CRM. Le email sono contate solo nei giorni con i dati e confrontate al giorno.</div>';
  else
    h := h || '<p style="font-size:12px;color:#41525D;margin:0 0 6px">Dati del CRM completi (ultimo giorno: ' || public._mc_data((c->>'ultimo')::date) || '). Email confrontate al giorno.</p>';
  end if;
  h := h || '<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr><th ' || th || '>Persona</th><th ' || thn || '>Email CRM<br><span style="font-weight:400">' || coalesce((c->>'giorni'), '0') || ' giorni</span></th><th ' || thn || '>Al giorno</th><th ' || thn || '>' || (d->'L'->>'c1') || '<br><span style="font-weight:400">al giorno</span></th><th ' || thn || '>' || (d->'L'->>'cM') || '<br><span style="font-weight:400">al giorno</span></th><th ' || th || '>Senza daily task</th></tr>';
  for k, e in select key, value from jsonb_each(c->'persone') order by coalesce((value->>'g0')::numeric, -1) desc loop
    if not coalesce((e->>'collegato')::boolean, false) then continue; end if;
    h := h || '<tr><td ' || tdc || '>' || public._mc_esc(public._mc_nome(k)) || '</td><td ' || tdn || '>' || coalesce(e->>'crm', '0') || '</td><td ' || tdn || '><b>' || coalesce(public._mc_h((e->>'g0')::numeric), '–') || '</b></td>'
      || '<td ' || tdn || '>' || coalesce(public._mc_h((e->>'g1')::numeric), '–') || '<br><span style="font-size:11px">' || public._mc_var((e->>'g0')::numeric, (e->>'g1')::numeric) || '</span></td>'
      || '<td ' || tdn || '>' || coalesce(public._mc_h((e->>'gm')::numeric), '–') || '<br><span style="font-size:11px">' || public._mc_var((e->>'g0')::numeric, (e->>'gm')::numeric) || '</span></td>'
      || '<td ' || tdc || '>' || case when jsonb_array_length(coalesce(e->'senza', '[]'::jsonb)) = 0 then '<span style="color:#2E7D32">nessuno</span>' else '<b style="color:#C0392B">' || (select string_agg(public._mc_data(x::date), ', ') from jsonb_array_elements_text(e->'senza') x) || '</b>' end || '</td></tr>';
  end loop;
  return h || '</table>';
end $$;

create or replace function public.app_resoconto_html(d jsonb) returns text
language plpgsql immutable as $$
declare h text; e jsonb; k text; s0 jsonb := d->'settimana'->'team'; s1 jsonb := d->'prima'->'team'; m jsonb := d->'mese'->'team'; col text; occ text; mx numeric := 100; w jsonb; i int := 0;
  th text := 'style="text-align:left;padding:6px 8px;background:#41525D;color:#fff;font-weight:600;font-size:12px"';
  thn text := 'style="text-align:right;padding:6px 8px;background:#41525D;color:#fff;font-weight:600;font-size:12px"';
  tdc text := 'style="padding:6px 8px;border-bottom:1px solid #E4EBED;font-size:13px"';
  tdn text := 'style="padding:6px 8px;border-bottom:1px solid #E4EBED;font-size:13px;text-align:right;white-space:nowrap"';
  link text := 'https://obotechhub.github.io/mappa-carichi/';
  sett text; prima text;
begin
  sett := d->'L'->>'r0'; prima := d->'L'->>'r1';
  h := '<table role="presentation" width="640" align="center" cellpadding="0" cellspacing="0" border="0" style="width:640px;max-width:640px;margin:0 auto;border-collapse:collapse"><tr><td style="font-family:Arial,Helvetica,sans-serif;color:#282A31;font-size:13px">'
    || '<div style="border-top:4px solid #F39B00;padding:14px 0 4px"><div style="font-size:11px;letter-spacing:.08em;color:#F39B00;font-weight:700">MAPPA CARICHI · ' || public._mc_esc(upper(coalesce(nullif(d->>'team', ''), 'Ufficio tecnico'))) || '</div>'
    || '<h1 style="font-size:22px;margin:4px 0 2px">' || (d->'L'->>'titolo') || '</h1>'
    || '<div style="color:#41525D;font-size:14px">' || (d->'L'->>'sotto') || '</div></div>'
    -- riquadri
    || '<table role="presentation" style="border-collapse:separate;border-spacing:8px;margin:10px -8px"><tr>'
    || '<td style="background:#E4EBED;border-radius:8px;padding:10px 14px;vertical-align:top"><div style="font-size:22px;font-weight:700">' || public._mc_h((s0->>'tot')::numeric) || ' h</div><div style="font-size:12px;color:#41525D">ore impegnate</div>'
    || '<div style="font-size:12px;margin-top:4px">' || public._mc_var((s0->>'tot')::numeric, (s1->>'tot')::numeric) || ' ' || (d->'L'->>'rel1') || '<br>' || public._mc_var((s0->>'tot')::numeric, (m->>'tot')::numeric) || ' ' || (d->'L'->>'relM') || '</div></td>'
    || '<td style="background:#282A31;color:#fff;border-radius:8px;padding:10px 14px;vertical-align:top"><div style="font-size:22px;font-weight:700;color:#F39B00">' || coalesce((s0->>'occ') || '%', '–') || '</div><div style="font-size:12px">occupazione su ' || public._mc_h((s0->>'cap')::numeric) || ' h disponibili</div>'
    || '<div style="font-size:12px;margin-top:4px;color:#C5D9DE">' || (d->'L'->>'rel1') || ' ' || coalesce((s1->>'occ') || '%', '–') || ' · ' || (d->'L'->>'relM') || ' ' || coalesce((m->>'occ') || '%', '–') || '</div></td>'
    || '<td style="background:#E4EBED;border-radius:8px;padding:10px 14px;vertical-align:top"><div style="font-size:22px;font-weight:700">' || public._mc_h((s0->>'oltre')::numeric) || '</div><div style="font-size:12px;color:#41525D">giorni-persona oltre le ore disponibili</div>'
    || '<div style="font-size:12px;margin-top:4px">' || (d->'L'->>'rel1') || ' ' || public._mc_h((s1->>'oltre')::numeric) || ' · ' || (d->'L'->>'relM') || ' ' || public._mc_h((m->>'oltre')::numeric) || '</div></td>'
    || '</tr></table>';
  -- confronto
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">Confronto</h2><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr><th ' || th || '>Team</th>'
    || '<th ' || thn || '>' || (d->'L'->>'c0') || '<br><span style="font-weight:400">' || sett || '</span></th><th ' || thn || '>' || (d->'L'->>'c1') || '<br><span style="font-weight:400">' || prima || '</span></th><th ' || thn || '>' || (d->'L'->>'cM') || '<br><span style="font-weight:400">' || (d->'L'->>'cMsub') || '</span></th></tr>';
  h := h
    || '<tr><td ' || tdc || '>Ore impegnate</td><td ' || tdn || '><b>' || public._mc_h((s0->>'tot')::numeric) || ' h</b></td><td ' || tdn || '>' || public._mc_h((s1->>'tot')::numeric) || ' h<br><span style="font-size:11px">' || public._mc_var((s0->>'tot')::numeric, (s1->>'tot')::numeric) || '</span></td><td ' || tdn || '>' || public._mc_h((m->>'tot')::numeric) || ' h<br><span style="font-size:11px">' || public._mc_var((s0->>'tot')::numeric, (m->>'tot')::numeric) || '</span></td></tr>'
    || '<tr><td ' || tdc || '>di cui daily task</td><td ' || tdn || '><b>' || public._mc_h((s0->>'daily')::numeric) || ' h</b></td><td ' || tdn || '>' || public._mc_h((s1->>'daily')::numeric) || ' h<br><span style="font-size:11px">' || public._mc_var((s0->>'daily')::numeric, (s1->>'daily')::numeric) || '</span></td><td ' || tdn || '>' || public._mc_h((m->>'daily')::numeric) || ' h<br><span style="font-size:11px">' || public._mc_var((s0->>'daily')::numeric, (m->>'daily')::numeric) || '</span></td></tr>'
    || '<tr><td ' || tdc || '>Ore disponibili</td><td ' || tdn || '><b>' || public._mc_h((s0->>'cap')::numeric) || ' h</b></td><td ' || tdn || '>' || public._mc_h((s1->>'cap')::numeric) || ' h<br><span style="font-size:11px">' || public._mc_var((s0->>'cap')::numeric, (s1->>'cap')::numeric) || '</span></td><td ' || tdn || '>' || public._mc_h((m->>'cap')::numeric) || ' h<br><span style="font-size:11px">' || public._mc_var((s0->>'cap')::numeric, (m->>'cap')::numeric) || '</span></td></tr>'
    || '<tr><td ' || tdc || '>Occupazione</td><td ' || tdn || '><b>' || coalesce((s0->>'occ') || '%', '–') || '</b></td><td ' || tdn || '>' || coalesce((s1->>'occ') || '%', '–') || '<br><span style="font-size:11px">' || public._mc_var((s0->>'occ')::numeric, (s1->>'occ')::numeric, true) || '</span></td><td ' || tdn || '>' || coalesce((m->>'occ') || '%', '–') || '<br><span style="font-size:11px">' || public._mc_var((s0->>'occ')::numeric, (m->>'occ')::numeric, true) || '</span></td></tr>'
    || '<tr><td ' || tdc || '>Assenze</td><td ' || tdn || '><b>' || public._mc_h((s0->>'ass')::numeric) || ' h</b></td><td ' || tdn || '>' || public._mc_h((s1->>'ass')::numeric) || ' h<br><span style="font-size:11px">' || public._mc_var((s0->>'ass')::numeric, (s1->>'ass')::numeric) || '</span></td><td ' || tdn || '>' || public._mc_h((m->>'ass')::numeric) || ' h<br><span style="font-size:11px">' || public._mc_var((s0->>'ass')::numeric, (m->>'ass')::numeric) || '</span></td></tr>'
    || '<tr><td ' || tdc || '>Giorni-persona oltre</td><td ' || tdn || '><b>' || public._mc_h((s0->>'oltre')::numeric) || '</b></td><td ' || tdn || '>' || public._mc_h((s1->>'oltre')::numeric) || '<br><span style="font-size:11px">' || public._mc_var((s0->>'oltre')::numeric, (s1->>'oltre')::numeric) || '</span></td><td ' || tdn || '>' || public._mc_h((m->>'oltre')::numeric) || '<br><span style="font-size:11px">' || public._mc_var((s0->>'oltre')::numeric, (m->>'oltre')::numeric) || '</span></td></tr>'
    || '<tr><td ' || tdc || '>Mail dei daily task</td><td ' || tdn || '><b>' || coalesce(public._mc_h((s0->>'mail')::numeric), '–') || '</b></td><td ' || tdn || '>' || coalesce(public._mc_h((s1->>'mail')::numeric), '–') || '<br><span style="font-size:11px">' || public._mc_var((s0->>'mail')::numeric, (s1->>'mail')::numeric) || '</span></td><td ' || tdn || '>' || coalesce(public._mc_h((m->>'mail')::numeric), '–') || '<br><span style="font-size:11px">' || public._mc_var((s0->>'mail')::numeric, (m->>'mail')::numeric) || '</span></td></tr>'
    || '<tr><td ' || tdc || '>Ore fatte confermate</td><td ' || tdn || '><b>' || coalesce(public._mc_h((s0->>'fatte')::numeric) || ' h', '–') || '</b></td><td ' || tdn || '>' || coalesce(public._mc_h((s1->>'fatte')::numeric) || ' h', '–') || '<br><span style="font-size:11px">' || public._mc_var((s0->>'fatte')::numeric, (s1->>'fatte')::numeric) || '</span></td><td ' || tdn || '>' || coalesce(public._mc_h((m->>'fatte')::numeric) || ' h', '–') || '<br><span style="font-size:11px">' || public._mc_var((s0->>'fatte')::numeric, (m->>'fatte')::numeric) || '</span></td></tr>'
    || '</table><p style="font-size:12px;color:#41525D;margin:4px 0 0">Ore disponibili = 8 h per giorno lavorativo, tolti festivi, chiusure aziendali e assenze. ' || (d->'L'->>'notaM') || '</p>';
  h := h || public._mc_crm_html2(d);
  -- andamento delle 4 settimane (barre dell'occupazione)
  for w in select * from jsonb_array_elements(d->'andamento') loop mx := greatest(mx, coalesce((w->'team'->>'occ')::numeric, 0)); end loop;
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">' || (d->'L'->>'andTit') || '</h2><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">';
  for w in select * from jsonb_array_elements(d->'andamento') loop
    i := i + 1;
    h := h || '<tr><td style="padding:4px 8px 4px 0;font-size:12px;white-space:nowrap;width:110px;color:#41525D">' || coalesce(w->>'lab', public._mc_data((w->>'dal')::date) || '–' || public._mc_data((w->>'al')::date)) || '</td>'
      || '<td style="padding:4px 0">' || public._mc_barra(round(100 * coalesce((w->'team'->>'occ')::numeric, 0) / mx)::int, case when (w->'team'->>'occ')::numeric > 100 then '#C0392B' when i = jsonb_array_length(d->'andamento') then '#F39B00' else '#7694A4' end) || '</td>'
      || '<td style="padding:4px 0 4px 8px;font-size:12px;text-align:right;white-space:nowrap;width:120px"><b>' || coalesce((w->'team'->>'occ') || '%', '–') || '</b> · ' || public._mc_h((w->'team'->>'tot')::numeric) || ' h</td></tr>';
  end loop;
  h := h || '</table>';
  -- per persona
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">Per persona (occupazione)</h2><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr>'
    || '<th ' || th || '>Persona</th><th ' || thn || '>' || (d->'L'->>'c0') || '</th><th ' || thn || '>' || (d->'L'->>'c1') || '</th><th ' || thn || '>' || (d->'L'->>'cM') || '</th><th ' || thn || '>Ore</th><th ' || thn || '>Fatte</th></tr>';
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
    h := h || '<div style="margin:14px 0;padding:10px 14px;border-left:4px solid #F39B00;background:#FFF5E6"><b>Da ricordare:</b> non hanno ancora confermato le ore fatte ' || (d->'L'->>'ricorda') || ': '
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
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">' || (d->'L'->>'prossTit') || ' (' || public._mc_data((d->>'prossima_dal')::date) || ' – ' || public._mc_data((d->>'prossima_al')::date) || ')</h2><ul style="font-size:13px;padding-left:18px;margin:0">';
  for e in select * from jsonb_array_elements(d->'prossima') loop
    occ := coalesce((e->>'occ') || '%', '–');
    h := h || '<li style="margin:3px 0">' || public._mc_esc(public._mc_nome(e->>'persona')) || ': ' || public._mc_h((e->>'tot')::numeric) || ' h su ' || public._mc_h((e->>'cap')::numeric) || ' h — '
      || case when (e->>'tot')::numeric = 0 and (e->>'cap')::numeric > 0 then 'niente di pianificato' when (e->>'occ') is null and (e->>'tot')::numeric > 0 then '<b style="color:#C0392B">assente in tutto il periodo ma con ore pianificate</b>' when (e->>'occ') is null then 'assente in tutto il periodo'
              when (e->>'occ')::numeric > 100 then '<b style="color:#C0392B">' || occ || ' sovraccarico</b>'
              when (e->>'occ')::numeric < 50 then '<b style="color:#2E7D32">' || occ || ' ha spazio</b>'
              else occ end || '</li>';
  end loop;
  h := h || '</ul>' || public._mc_bozze_html(d);
  h := h || '<p style="margin:18px 0 6px"><a href="' || link || '#cru" style="background:#F39B00;color:#fff;text-decoration:none;padding:9px 16px;border-radius:6px;font-weight:700;font-size:14px">Apri il Cruscotto</a></p>'
    || '<p style="font-size:11px;color:#7694A4;margin-top:16px">Email automatica di OBO Hub · Mappa carichi, ' || (d->'L'->>'piede') || '. Dal Cruscotto puoi scaricare la presentazione con lo stesso periodo.</p></td></tr></table>';
  return h;
end $$;

-- dati del resoconto. tipo = 'settimana' (da = lunedì) oppure 'mese' (da = primo giorno del mese); ppl = persone del team (null = tutti)
create or replace function public.app_resoconto_dati(tipo text, da date, ppl text[], team text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare p0a date; p0b date; p1a date; p1b date; qa date; qb date; st jsonb[] := '{}'; perm jsonb := '[]'::jsonb; andam jsonb := '[]'::jsonb; i int; xa date; xb date; z jsonb;
  s0 jsonb; s1 jsonb; media jsonb; prossima jsonb; cons jsonb := '[]'::jsonb; nonconf jsonb := '[]'::jsonb; crm_d jsonb; L jsonb; nmed int;
begin
  if tipo = 'mese' then
    p0a := date_trunc('month', da)::date; p0b := (p0a + interval '1 month')::date - 1; p1a := (p0a - interval '1 month')::date; p1b := p0a - 1;
    qa := p0b + 1; qb := (qa + interval '1 month')::date - 1; nmed := 3;
    for i in reverse 5 .. 0 loop
      xa := (p0a - (i || ' month')::interval)::date; xb := (xa + interval '1 month')::date - 1;
      z := public._mc_stat_p(xa, xb, ppl) || jsonb_build_object('lab', public._mc_mese(xa));
      andam := andam || jsonb_build_array(z);
      if i < nmed then st := st || z; perm := perm || jsonb_build_array(jsonb_build_array(xa, xb)); end if;
      if i = 0 then s0 := z; elsif i = 1 then s1 := z; end if;
    end loop;
    L := jsonb_build_object('titolo', 'Resoconto del mese precedente', 'r0', public._mc_mese(p0a), 'r1', public._mc_mese(p1a),
      'sotto', initcap(public._mc_mese(p0a)) || ', a confronto con il mese prima (' || public._mc_mese(p1a) || ') e con la media degli ultimi 3 mesi',
      'c0', 'Mese precedente', 'c1', 'Mese prima', 'cM', 'Media', 'cMsub', 'ultimi 3 mesi', 'rel1', 'mese prima', 'relM', 'media 3 mesi',
      'notaM', 'Media = media per mese degli ultimi 3 mesi, compreso quello del resoconto.', 'andTit', 'Andamento degli ultimi 6 mesi (occupazione del team)',
      'ricorda', 'nel mese', 'prossTit', 'Questo mese', 'piede', 'il primo giorno di ogni mese alle 6:00', 'evTit', 'In evidenza nel mese');
  else
    p0a := da; p0b := da + 4; p1a := da - 7; p1b := da - 3; qa := da + 7; qb := da + 11; nmed := 4;
    for i in reverse 3 .. 0 loop
      xa := da - 7 * i; xb := xa + 4;
      z := public._mc_stat_p(xa, xb, ppl);
      andam := andam || jsonb_build_array(z); st := st || z; perm := perm || jsonb_build_array(jsonb_build_array(xa, xb));
      if i = 0 then s0 := z; elsif i = 1 then s1 := z; end if;
    end loop;
    L := jsonb_build_object('titolo', 'Resoconto della settimana precedente', 'r0', public._mc_data(p0a) || '–' || public._mc_data(p0b), 'r1', public._mc_data(p1a) || '–' || public._mc_data(p1b),
      'sotto', 'Da lunedì ' || public._mc_data(p0a) || ' a venerdì ' || public._mc_data(p0b) || ' ' || extract(year from p0b) || ', a confronto con la settimana prima (' || public._mc_data(p1a) || '–' || public._mc_data(p1b) || ') e con il mese (media delle ultime 4 settimane)',
      'c0', 'Sett. precedente', 'c1', 'Sett. prima', 'cM', 'Mese', 'cMsub', 'media 4 sett.', 'rel1', 'sett. prima', 'relM', 'mese',
      'notaM', 'Mese = media delle 4 settimane fino a quella precedente compresa.', 'andTit', 'Andamento delle ultime 4 settimane (occupazione del team)',
      'ricorda', 'della settimana precedente', 'prossTit', 'Questa settimana', 'piede', 'ogni lunedì alle 6:00', 'evTit', 'In evidenza nella settimana');
  end if;
  media := public._mc_media(st);
  if to_regclass('public.app_consuntivi') is not null then
    select coalesce(jsonb_agg(k order by k), '[]'::jsonb) into nonconf from jsonb_each(s0->'persone') e(k, v) where v->'fatte' = 'null'::jsonb and (v->>'tot')::numeric > 0;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('persona', person, 'tot', tot, 'cap', cap, 'occ', case when cap > 0 then round(100 * tot / cap) else null end) order by tot desc), '[]'::jsonb)
    into prossima
  from (select c.person, sum(c.prog + c.daily) tot, sum(c.cap) cap from public._mc_carico(qa, qb) c where ppl is null or c.person = any(ppl) group by c.person) t;
  if to_regclass('public.app_progetti_extra') is not null then
    select coalesce(jsonb_agg(jsonb_build_object('progetto', nome, 'crm', crm_c, 'persona', person, 'consegna', to_char(consegna, 'YYYY-MM-DD'),
             'fine', to_char(fine, 'YYYY-MM-DD'), 'ritardo', fine > consegna) order by consegna), '[]'::jsonb) into cons
    from (
      select p.name nome, p.crm crm_c, p.person, e.consegna,
        (select max(gg) from (
           select k::date gg from jsonb_object_keys(case when jsonb_typeof(p.dates) = 'object' then p.dates else '{}'::jsonb end) k
           union all select public._mc_fine(p.start_date, p.days) where p.dates is null) zz) fine
      from public.app_progetti_extra e join public.app_projects p on p.id = e.id
      where e.consegna is not null and (ppl is null or p.person = any(ppl))) t
    where consegna between p0a - 7 and qb + 7 or (fine > consegna and fine >= p0a);
  end if;
  crm_d := public._mc_crm_p(array[p0a, p0b], array[p1a, p1b], perm, ppl);
  return jsonb_build_object('tipo', tipo, 'team', coalesce(team, ''), 'L', L, 'crm', crm_d, 'dal', p0a, 'al', p0b, 'settimana', s0, 'prima', s1, 'mese', media,
    'andamento', andam, 'prossima_dal', qa, 'prossima_al', qb, 'prossima', prossima, 'consegne', cons, 'non_confermate', nonconf,
    'email', coalesce(public._mc_team()->'email', '{}'::jsonb));
end $$;

-- email già scritte per ogni persona (solo nel resoconto mensile): Marco le apre, controlla e manda
create or replace function public._mc_bozze_html(d jsonb) returns text
language plpgsql immutable as $$
declare h text := ''; k text; e jsonb; c jsonb; p1 jsonb; pm jsonb; nome text; ogg text; t text; mese text := d->'L'->>'r0'; dest text; senza text; pr jsonb;
begin
  if d->>'tipo' <> 'mese' then return ''; end if;
  h := '<h2 style="font-size:16px;margin:18px 0 4px">Email da mandare alle persone</h2><p style="font-size:12px;color:#41525D;margin:0 0 8px">Un''email già scritta per ognuno: «Scrivi a …» la apre nel tuo programma di posta, la controlli e la mandi tu.</p>';
  for k, e in select key, value from jsonb_each(d->'settimana'->'persone') order by key loop
    if (e->>'tot')::numeric = 0 and coalesce((e->>'mail')::numeric, 0) = 0 and coalesce((d->'crm'->'persone'->k->>'crm')::numeric, 0) = 0 then continue; end if;
    c := d->'crm'->'persone'->k; p1 := d->'prima'->'persone'->k; pm := d->'mese'->'persone'->k;
    nome := split_part(public._mc_nome(k), ' ', 1); if nome = upper(nome) then nome := split_part(public._mc_nome(k), ' ', 2); end if;
    select x into pr from jsonb_array_elements(d->'prossima') x where x->>'persona' = k limit 1;
    senza := (select string_agg(public._mc_data(y::date), ', ') from (select y from jsonb_array_elements_text(coalesce(c->'senza', '[]'::jsonb)) y limit 8) q)
      || case when jsonb_array_length(coalesce(c->'senza', '[]'::jsonb)) > 8 then ' e altri ' || (jsonb_array_length(c->'senza') - 8) || ' giorni' else '' end;
    ogg := 'Il tuo mese di ' || mese || ' – carichi e attività';
    t := 'Ciao ' || nome || ',' || chr(10) || chr(10) || 'ecco il riepilogo del tuo mese di ' || mese || ' dalla Mappa carichi:' || chr(10)
      || '- ore impegnate: ' || public._mc_h((e->>'tot')::numeric) || ' h (progetti ' || public._mc_h((e->>'prog')::numeric) || ' h, daily task ' || public._mc_h((e->>'daily')::numeric) || ' h)' || chr(10)
      || '- occupazione: ' || coalesce((e->>'occ') || '%', '–') || ' delle ore disponibili (mese prima ' || coalesce((p1->>'occ') || '%', '–') || ', media degli ultimi 3 mesi ' || coalesce((pm->>'occ') || '%', '–') || ')' || chr(10)
      || case when coalesce((e->>'oltre')::int, 0) > 0 then '- giorni oltre le ore disponibili: ' || (e->>'oltre') || chr(10) else '' end
      || case when e ? 'mail' and e->'mail' <> 'null'::jsonb then '- mail registrate nei daily task: ' || (e->>'mail') || chr(10) else '' end
      || case when coalesce((c->>'collegato')::boolean, false) then '- email nel CRM: ' || coalesce(c->>'crm', '0') || ' (' || coalesce(public._mc_h((c->>'g0')::numeric), '–') || ' al giorno nei giorni con i dati)' || chr(10) else '' end
      || case when e->'fatte' = 'null'::jsonb and (e->>'tot')::numeric > 0 then '- ore fatte: non ancora confermate, ti chiedo di confermarle nella sezione «Ore fatte»' || chr(10)
              when e->'fatte' is not null and e->'fatte' <> 'null'::jsonb then '- ore fatte confermate: ' || public._mc_h((e->>'fatte')::numeric) || ' h' || chr(10) else '' end
      || case when senza is not null then '- giorni con email nel CRM ma senza daily task: ' || senza || ' (ti chiedo di inserirli)' || chr(10) else '' end
      || case when pr is not null then '- questo mese hai già pianificato ' || public._mc_h((pr->>'tot')::numeric) || ' h su ' || public._mc_h((pr->>'cap')::numeric) || ' h disponibili' || chr(10) else '' end
      || chr(10) || 'Se qualcosa non torna dimmelo, così sistemiamo i dati.' || chr(10) || chr(10) || 'Grazie,' || chr(10) || 'Marco';
    dest := coalesce(d->'email'->>k, '');
    h := h || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;margin:0 0 10px;border:1px solid #C5D9DE"><tr><td style="padding:10px 12px;font-size:13px">'
      || '<b>' || public._mc_esc(public._mc_nome(k)) || '</b>' || case when dest = '' then ' <span style="color:#7694A4;font-size:12px">(email non indicata in Admin → Team: scegli tu il destinatario)</span>' else ' <span style="color:#7694A4;font-size:12px">' || public._mc_esc(dest) || '</span>' end
      || '<div style="white-space:pre-line;color:#41525D;font-size:12px;margin:6px 0 8px;line-height:1.5">' || public._mc_esc(t) || '</div>'
      || '<a href="mailto:' || public._mc_esc(dest) || '?subject=' || public._mc_url(ogg) || '&amp;body=' || public._mc_url(t) || '" style="background:#41525D;color:#fff;text-decoration:none;padding:7px 14px;border-radius:6px;font-weight:700;font-size:13px">Scrivi a ' || public._mc_esc(nome) || '</a>'
      || '</td></tr></table>';
  end loop;
  return h;
end $$;

-- prepara e manda i resoconti (uno per team «nel resoconto», altrimenti uno per tutti)
create or replace function public.app_resoconto_invia(tipo text, forza boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare ora timestamp := now() at time zone 'Europe/Rome'; da date; tt jsonb; x jsonb; ppl text[]; tnome text; dati jsonb; corpo text; ogg text; dest text := ''; chiave text; mitt text;
  req bigint; esito text; tutti text := ''; elenco jsonb := '[]'::jsonb; tp text := tipo;
begin
  if tp not in ('settimana', 'mese') then return 'tipo non valido'; end if;
  if not forza then
    if tp = 'settimana' and (extract(isodow from ora) <> 1 or extract(hour from ora) <> 6) then return 'non è lunedì alle 6 (ora italiana)'; end if;
    if tp = 'mese' and (extract(day from ora) <> 1 or extract(hour from ora) <> 6) then return 'non è il primo del mese alle 6 (ora italiana)'; end if;
  end if;
  da := case when tp = 'mese' then (date_trunc('month', ora) - interval '1 month')::date else (date_trunc('week', ora)::date) - 7 end;
  tt := public._mc_team()->'team';
  for x in select * from jsonb_array_elements(coalesce(tt, '[]'::jsonb)) loop
    if not coalesce((x->>'annullato')::boolean, false) and coalesce((x->>'resoconto')::boolean, true) and jsonb_array_length(coalesce(x->'persone', '[]'::jsonb)) > 0 then elenco := elenco || jsonb_build_array(x); end if;
  end loop;
  if jsonb_array_length(elenco) = 0 then elenco := jsonb_build_array(jsonb_build_object('nome', '')); end if;
  if to_regclass('public.impostazioni_admin') is not null then
    begin execute 'select valore from public.impostazioni_admin where chiave = ''email_admin''' into dest; exception when others then dest := ''; end;
    begin execute 'select valore from public.impostazioni_admin where chiave = ''email_mittente''' into mitt; exception when others then mitt := null; end;
  end if;
  dest := coalesce(nullif(btrim(dest), ''), 'lovetere.marco@obo.it');
  mitt := coalesce(nullif(btrim(mitt), ''), 'OBO Hub <onboarding@resend.dev>');
  begin execute 'select decrypted_secret from vault.decrypted_secrets where name = ''resend_api_key'' limit 1' into chiave; exception when others then chiave := null; end;
  for x in select * from jsonb_array_elements(elenco) loop
    tnome := coalesce(x->>'nome', '');
    ppl := case when jsonb_typeof(x->'persone') = 'array' then array(select jsonb_array_elements_text(x->'persone')) else null end;
    if not forza and exists (select 1 from public.app_riepiloghi r where r.settimana = da and r.tipo = tp and r.team = tnome and not r.prova) then
      tutti := tutti || case when tutti = '' then '' else ' | ' end || coalesce(nullif(tnome, ''), 'tutti') || ': già preparato'; continue;
    end if;
    dati := public.app_resoconto_dati(tp, da, ppl, tnome);
    corpo := public.app_resoconto_html(dati);
    ogg := 'Mappa carichi' || case when tnome <> '' then ' · ' || tnome else '' end || ': resoconto ' || case when tp = 'mese' then 'di ' || public._mc_mese(da) else 'della settimana ' || public._mc_data(da) || ' – ' || public._mc_data(da + 4) end;
    if chiave is null then esito := 'non inviata: manca la chiave di Resend nel Vault (resend_api_key)';
    else
      begin
        execute 'select net.http_post(url := $1, headers := $2, body := $3)' into req
          using 'https://api.resend.com/emails', jsonb_build_object('Authorization', 'Bearer ' || chiave, 'Content-Type', 'application/json'),
                jsonb_build_object('from', mitt, 'to', jsonb_build_array(dest), 'subject', ogg, 'html', corpo);
        esito := 'inviata (richiesta ' || req || ')';
      exception when others then esito := 'non inviata: ' || sqlerrm; end;
    end if;
    insert into public.app_riepiloghi(settimana, prova, destinatario, oggetto, html, dati, esito, tipo, team) values (da, forza, dest, ogg, corpo, dati, esito, tp, tnome);
    tutti := tutti || case when tutti = '' then '' else ' | ' end || coalesce(nullif(tnome, ''), 'tutti') || ': ' || esito;
  end loop;
  return tutti || ' → ' || dest;
end $$;

-- il lunedì (SQL 14) ora passa dal nuovo resoconto
create or replace function public.app_riepilogo_invia(forza boolean default false) returns text
language sql security definer set search_path = public as $$ select public.app_resoconto_invia('settimana', forza) $$;

revoke all on function public._mc_stat_p(date, date, text[]), public._mc_crm_per(date, date, date, text[]), public._mc_crm_p(date[], date[], jsonb, text[]),
  public._mc_crm_html2(jsonb), public.app_resoconto_html(jsonb), public._mc_mese(date), public._mc_url(text), public.app_resoconto_dati(text, date, text[], text),
  public._mc_bozze_html(jsonb), public.app_resoconto_invia(text, boolean), public.app_riepilogo_invia(boolean) from public, anon, authenticated;

-- ---------- pianificazione: anche il 1° del mese alle 6 ora italiana ----------
do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname in ('resoconto-mese-4', 'resoconto-mese-5');
  perform cron.schedule('resoconto-mese-4', '0 4 1 * *', $c$select public.app_resoconto_invia('mese', false)$c$);
  perform cron.schedule('resoconto-mese-5', '0 5 1 * *', $c$select public.app_resoconto_invia('mese', false)$c$);
exception when others then raise notice 'pg_cron non disponibile: %', sqlerrm;
end $$;

-- ---------------------------------------------------------------------
-- Controllo finale: deve dire «SQL 17 team e resoconto mensile: fatto»
-- ---------------------------------------------------------------------
select case when to_regprocedure('public.app_team_set(jsonb)') is not null and to_regprocedure('public.app_resoconto_invia(text,boolean)') is not null
             and (select count(*) from cron.job where jobname in ('resoconto-mese-4', 'resoconto-mese-5', 'riepilogo-mappa-4', 'riepilogo-mappa-5')) = 4
            then 'SQL 17 team e resoconto mensile: fatto' else 'SQL 17: MANCA QUALCOSA' end as controllo,
       jsonb_array_length(coalesce(public._mc_team()->'team', '[]'::jsonb)) as team_creati;
