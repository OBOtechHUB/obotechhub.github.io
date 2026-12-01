-- =====================================================================
-- Mappa Carichi · SQL 14 · Email del lunedì all'amministratore (resoconto della settimana)
-- Si esegue una volta in Supabase → SQL Editor, dopo gli script 1–13. Si può rieseguire.
-- Cosa fa: ogni lunedì alle 6:00 (ora italiana, anche con l'ora legale) il database prepara
-- il resoconto della settimana precedente (lunedì–venerdì), a confronto con la settimana prima ancora
-- e con il mese (media delle ultime 4 settimane), e lo manda per email all'amministratore:
--   · carico del team e di ogni persona (ore pianificate, ore disponibili tolte assenze e festivi,
--     occupazione, giorni oltre le ore disponibili, daily task);
--   · ore fatte confermate e chi non le ha ancora confermate;
--   · consegne in ritardo o in arrivo;
--   · la settimana che inizia: chi è sovraccarico e chi ha spazio.
-- L'email parte da Resend (lo stesso servizio delle richieste di accesso).
-- UNA COSA DA FARE UNA VOLTA SOLA (la chiave NON sta in questo file né nell'app):
--   select vault.create_secret('<la chiave di Resend, inizia con re_>', 'resend_api_key');
-- Destinatario: impostazioni dell'Amministrazione (email_admin); se manca, lovetere.marco@obo.it.
-- Prova subito, senza aspettare lunedì:   select public.app_riepilogo_invia(true);
-- NIENTE SI CANCELLA: ogni resoconto preparato resta nella tabella app_riepiloghi.
-- =====================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ---------- resoconti preparati (storico, mai cancellato) ----------
create table if not exists public.app_riepiloghi (
  id           bigserial primary key,
  settimana    date not null,                 -- lunedì della settimana raccontata
  prova        boolean not null default false,
  destinatario text not null default '',
  oggetto      text not null default '',
  html         text not null default '',
  dati         jsonb not null default '{}'::jsonb,
  esito        text not null default '',      -- 'inviata (richiesta N)' oppure il motivo per cui non è partita
  creato_at    timestamptz not null default now()
);
create index if not exists app_riepiloghi_settimana_idx on public.app_riepiloghi(settimana);
alter table public.app_riepiloghi enable row level security;
revoke all on public.app_riepiloghi from anon, authenticated;

-- ---------- calendario: stesse regole dell'app (festività nazionali, Pasquetta, patrono, chiusure) ----------
create or replace function public._mc_pasqua(y int) returns date
language plpgsql immutable as $$
declare a int; b int; c int; d int; e int; f int; g int; h int; i int; k int; l int; m int; mese int; giorno int;
begin
  a := y % 19; b := y / 100; c := y % 100; d := b / 4; e := b % 4; f := (b + 8) / 25; g := (b - f + 1) / 3;
  h := (19 * a + b - d - g + 15) % 30; i := c / 4; k := c % 4; l := (32 + 2 * e + 2 * i - h - k) % 7;
  m := (a + 11 * h + 22 * l) / 451; mese := (h + l - 7 * m + 114) / 31; giorno := ((h + l - 7 * m + 114) % 31) + 1;
  return make_date(y, mese, giorno);
end $$;

create or replace function public._mc_festivo(d date, cal jsonb) returns boolean
language plpgsql stable as $$
declare md text := to_char(d, 'MM-DD'); x jsonb;
begin
  if md in ('01-01','01-06','04-25','05-01','06-02','08-15','11-01','12-08','12-25','12-26') then return true; end if;
  if d = public._mc_pasqua(extract(year from d)::int) + 1 then return true; end if;
  if coalesce(cal->>'patrono', '') = md then return true; end if;
  for x in select * from jsonb_array_elements(coalesce(cal->'chiusure', '[]'::jsonb)) loop
    if not coalesce((x->>'annullata')::boolean, false) and d between (x->>'dal')::date and coalesce((x->>'al')::date, (x->>'dal')::date) then return true; end if;
  end loop;
  return false;
end $$;

create or replace function public._mc_cal() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  begin v := (select value::jsonb from public.app_settings where key = 'calendario'); exception when others then v := null; end;
  return coalesce(v, '{"patrono":"","chiusure":[]}'::jsonb);
end $$;

create or replace function public._mc_lavorativo(d date, cal jsonb) returns boolean
language sql stable as $$ select extract(isodow from d) < 6 and not public._mc_festivo(d, cal) $$;

-- carico di ogni persona per ogni giorno lavorativo del periodo (come loads() + capGiorno() dell'app)
create or replace function public._mc_carico(da date, a date)
returns table(person text, giorno date, prog numeric, daily numeric, ass numeric, cap numeric)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare cal jsonb := public._mc_cal(); escl jsonb; pr record; d date; n int; j int; x record;
begin
  begin escl := (select value::jsonb from public.app_settings where key = 'carichi_persone'); exception when others then escl := '{}'::jsonb; end;
  create temp table if not exists _mc_g(person text, giorno date, prog numeric default 0, daily numeric default 0, ass numeric default 0) on commit drop;
  truncate _mc_g;
  -- persone nei carichi × giorni lavorativi
  insert into _mc_g(person, giorno)
  select pp.name, g::date from public.app_people pp, generate_series(da, a, interval '1 day') g
  where not pp.is_visitor and coalesce(escl->>pp.name, 'true') <> 'false' and public._mc_lavorativo(g::date, cal);
  -- progetti
  for pr in select * from public.app_projects loop
    if pr.dates is not null and jsonb_typeof(pr.dates) = 'object' then
      for x in select key, value from jsonb_each_text(pr.dates) loop
        begin
          if x.key::date between da and a then update _mc_g set prog = prog + coalesce(x.value::numeric, 0) where _mc_g.person = pr.person and _mc_g.giorno = x.key::date; end if;
        exception when others then null; end;
      end loop;
    elsif pr.start_date ~ '^\d{4}-\d{2}-\d{2}$' then
      d := pr.start_date::date; n := greatest(1, round(pr.days)::int);
      while not public._mc_lavorativo(d, cal) loop d := d + 1; end loop;
      j := 0;
      while j < n and d <= a loop
        if d >= da then update _mc_g set prog = prog + pr.hpd where _mc_g.person = pr.person and _mc_g.giorno = d; end if;
        j := j + 1; d := d + 1;
        while not public._mc_lavorativo(d, cal) loop d := d + 1; end loop;
      end loop;
    end if;
  end loop;
  -- daily task (ore di gestione)
  if to_regclass('public.app_daily') is not null then
    execute 'update _mc_g set daily = s.ore from (select person, day, sum(coalesce(ore, 0)) ore from public.app_daily where not annullata and day between $1 and $2 group by 1, 2) s where _mc_g.person = s.person and _mc_g.giorno = s.day' using da, a;
  end if;
  -- assenze (SQL 12)
  if to_regclass('public.app_assenze') is not null then
    execute 'update _mc_g set ass = least(8, s.ore) from (select r.person, g::date giorno, sum(r.ore) ore from public.app_assenze r, generate_series(greatest(r.dal, $1), least(r.al, $2), interval ''1 day'') g where not r.annullata and r.al >= $1 and r.dal <= $2 group by 1, 2) s where _mc_g.person = s.person and _mc_g.giorno = s.giorno' using da, a;
  end if;
  return query select g.person, g.giorno, g.prog, g.daily, g.ass, greatest(0, 8 - g.ass)::numeric from _mc_g g order by 1, 2;
end $$;

-- numeri di UNA settimana (lunedì–venerdì): per persona e per tutto il team
create or replace function public._mc_stat(lun date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ven date := lun + 4; per jsonb; team jsonb;
begin
  create temp table if not exists _mc_w(person text, giorno date, prog numeric, daily numeric, ass numeric, cap numeric) on commit drop;
  truncate _mc_w; insert into _mc_w select * from public._mc_carico(lun, ven);
  select coalesce(jsonb_object_agg(person, jsonb_build_object(
      'prog', prog, 'daily', daily, 'tot', prog + daily, 'cap', cap, 'ass', ass, 'oltre', oltre,
      'occ', case when cap > 0 then round(100 * (prog + daily) / cap) else null end,
      'mail', case when to_regclass('public.app_daily') is null then null else (select coalesce(sum(dd.n), 0) from public.app_daily dd where not dd.annullata and dd.day between lun and ven and dd.person = t.person) end,
      'fatte', case when to_regclass('public.app_consuntivi') is null then null else (select sum(c.ore) from public.app_consuntivi c where not c.annullata and c.settimana = lun and c.person = t.person) end)), '{}'::jsonb)
    into per
  from (select person, sum(prog) prog, sum(daily) daily, sum(cap) cap, sum(ass) ass, count(*) filter (where prog + daily > cap + 0.01) oltre from _mc_w group by person) t;
  select jsonb_build_object('tot', coalesce(sum((v->>'tot')::numeric), 0), 'daily', coalesce(sum((v->>'daily')::numeric), 0), 'cap', coalesce(sum((v->>'cap')::numeric), 0),
      'ass', coalesce(sum((v->>'ass')::numeric), 0), 'oltre', coalesce(sum((v->>'oltre')::numeric), 0), 'mail', sum((v->>'mail')::numeric),
      'fatte', sum((v->>'fatte')::numeric), 'fatte_pian', sum((v->>'prog')::numeric) filter (where v->'fatte' <> 'null'::jsonb),
      'occ', case when sum((v->>'cap')::numeric) > 0 then round(100 * sum((v->>'tot')::numeric) / sum((v->>'cap')::numeric)) else null end)
    into team from jsonb_each(per) e(k, v);
  return jsonb_build_object('dal', lun, 'al', ven, 'persone', per, 'team', team);
end $$;

-- media di più settimane (ore = media per settimana, occupazione = ore totali / ore disponibili totali)
create or replace function public._mc_media(s jsonb[]) returns jsonb
language plpgsql immutable as $$
declare n int := array_length(s, 1); x jsonb; k text; acc jsonb := '{}'::jsonb; team jsonb; per jsonb := '{}'::jsonb; v jsonb; t numeric; c numeric;
begin
  -- team
  select jsonb_build_object('tot', round(avg((z->'team'->>'tot')::numeric), 1), 'daily', round(avg((z->'team'->>'daily')::numeric), 1), 'cap', round(avg((z->'team'->>'cap')::numeric), 1),
      'ass', round(avg((z->'team'->>'ass')::numeric), 1), 'oltre', round(avg((z->'team'->>'oltre')::numeric), 1), 'mail', round(avg((z->'team'->>'mail')::numeric), 1),
      'fatte', round(avg((z->'team'->>'fatte')::numeric), 1),
      'occ', case when sum((z->'team'->>'cap')::numeric) > 0 then round(100 * sum((z->'team'->>'tot')::numeric) / sum((z->'team'->>'cap')::numeric)) else null end)
    into team from unnest(s) z;
  -- persone
  for k in select distinct jsonb_object_keys(z->'persone') from unnest(s) z loop
    select round(sum((z->'persone'->k->>'tot')::numeric) / n, 1), sum((z->'persone'->k->>'cap')::numeric) into t, c from unnest(s) z;
    per := per || jsonb_build_object(k, jsonb_build_object('tot', t, 'cap', round(c / n, 1), 'occ', case when c > 0 then round(100 * t * n / c) else null end));
  end loop;
  return jsonb_build_object('team', team, 'persone', per, 'settimane', n);
end $$;

-- dati del resoconto: settimana precedente, quella prima ancora, media delle ultime 4 settimane (il mese),
-- andamento settimana per settimana, consegne, settimana che inizia
create or replace function public.app_riepilogo_dati(lun date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s0 jsonb; s1 jsonb; s2 jsonb; s3 jsonb; plun date := lun + 7; pven date := lun + 11; prossima jsonb; cons jsonb := '[]'::jsonb; nonconf jsonb := '[]'::jsonb;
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
  return jsonb_build_object('dal', lun, 'al', lun + 4, 'settimana', s0, 'prima', s1, 'mese', public._mc_media(array[s0, s1, s2, s3]),
    'andamento', jsonb_build_array(s3, s2, s1, s0), 'prossima_dal', plun, 'prossima_al', pven,
    'prossima', prossima, 'consegne', cons, 'non_confermate', nonconf);
end $$;

-- ultimo giorno di un progetto a periodo (come endDate() dell'app)
create or replace function public._mc_fine(start_date text, days numeric) returns date
language plpgsql stable security definer set search_path = public as $$
declare cal jsonb := public._mc_cal(); d date; n int; j int := 1;
begin
  if start_date is null or start_date !~ '^\d{4}-\d{2}-\d{2}$' then return null; end if;
  d := start_date::date; n := greatest(1, round(days)::int);
  while not public._mc_lavorativo(d, cal) loop d := d + 1; end loop;
  while j < n loop d := d + 1; while not public._mc_lavorativo(d, cal) loop d := d + 1; end loop; j := j + 1; end loop;
  return d;
end $$;

-- nomi come nell'app (comune/nomi.js): COGNOME maiuscolo, Nome con l'iniziale maiuscola.
-- Cognome = le parole già scritte tutte maiuscole (all'inizio o alla fine); altrimenti la prima parola è il nome e il resto il cognome.
create or replace function public._mc_nome(s text) returns text
language plpgsql immutable as $$
declare p text[] := regexp_split_to_array(btrim(coalesce(s, '')), '\s+'); n int; mm boolean[] := '{}'; k int; da int := 2; a int; out text[] := '{}'; q int := 0;
begin
  n := coalesce(array_length(p, 1), 0);
  if n < 2 then return initcap(coalesce(s, '')); end if;
  a := n;
  for k in 1..n loop mm := mm || (length(p[k]) > 1 and p[k] = upper(p[k]) and p[k] <> lower(p[k])); if mm[k] then q := q + 1; end if; end loop;
  if q > 0 and q < n then
    k := 0; while k < n and mm[k + 1] loop k := k + 1; end loop;
    if k > 0 and not (true = any(mm[k + 1:n])) then da := 1; a := k;
    else
      k := n; while k > 0 and mm[k] loop k := k - 1; end loop;
      if k < n and not (true = any(mm[1:k])) then da := k + 1; a := n; end if;
    end if;
  end if;
  for k in 1..n loop out := out || case when k >= da and k <= a then upper(p[k]) else initcap(p[k]) end; end loop;
  return array_to_string(out, ' ');
end $$;

create or replace function public._mc_h(x numeric) returns text
language sql immutable as $$ select replace(regexp_replace(to_char(round(coalesce(x, 0), 1), 'FM999990.0'), '\.0$', ''), '.', ',') $$;

create or replace function public._mc_esc(s text) returns text
language sql immutable as $$ select replace(replace(replace(coalesce(s, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;') $$;

create or replace function public._mc_data(d date) returns text
language sql immutable as $$ select extract(day from d)::int || ' ' || (array['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'])[extract(month from d)::int] $$;

-- variazione rispetto a un riferimento: ore in %, occupazione in punti; colori: più carico = arancio, meno = grigio-azzurro
create or replace function public._mc_var(a numeric, b numeric, punti boolean default false) returns text
language plpgsql immutable as $$
declare d numeric;
begin
  if a is null or b is null then return '<span style="color:#7694A4">–</span>'; end if;
  if punti then d := round(a - b); else if b = 0 then return case when a = 0 then '<span style="color:#7694A4">=</span>' else '<span style="color:#7694A4">nuovo</span>' end; end if; d := round(100 * (a - b) / b); end if;
  if d = 0 then return '<span style="color:#7694A4">= </span>'; end if;
  return '<span style="color:' || case when d > 0 then '#C26A00' else '#41525D' end || ';white-space:nowrap">' || case when d > 0 then '▲ +' else '▼ ' end || d || case when punti then ' pt' else '%' end || '</span>';
end $$;

-- email in HTML (stile OBO: arancio #F39B00, testo #282A31, intestazioni #41525D)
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
  h := '<div style="font-family:Arial,Helvetica,sans-serif;color:#282A31;max-width:720px">'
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
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">Confronto</h2><table style="border-collapse:collapse;width:100%"><tr><th ' || th || '>Team</th>'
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
  -- andamento delle 4 settimane (barre dell'occupazione)
  for w in select * from jsonb_array_elements(d->'andamento') loop mx := greatest(mx, coalesce((w->'team'->>'occ')::numeric, 0)); end loop;
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">Andamento delle ultime 4 settimane (occupazione del team)</h2><table style="border-collapse:collapse;width:100%">';
  for w in select * from jsonb_array_elements(d->'andamento') loop
    i := i + 1;
    h := h || '<tr><td style="padding:4px 8px 4px 0;font-size:12px;white-space:nowrap;width:110px;color:#41525D">' || public._mc_data((w->>'dal')::date) || '–' || public._mc_data((w->>'al')::date) || '</td>'
      || '<td style="padding:4px 0"><div style="background:#E4EBED;border-radius:4px;height:16px;width:100%"><div style="background:' || case when (w->'team'->>'occ')::numeric > 100 then '#C0392B' when i = 4 then '#F39B00' else '#7694A4' end
      || ';border-radius:4px;height:16px;width:' || round(100 * coalesce((w->'team'->>'occ')::numeric, 0) / mx) || '%"></div></div></td>'
      || '<td style="padding:4px 0 4px 8px;font-size:12px;text-align:right;white-space:nowrap;width:120px"><b>' || coalesce((w->'team'->>'occ') || '%', '–') || '</b> · ' || public._mc_h((w->'team'->>'tot')::numeric) || ' h</td></tr>';
  end loop;
  h := h || '</table>';
  -- per persona
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">Per persona (occupazione)</h2><table style="border-collapse:collapse;width:100%"><tr>'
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
  -- consegne
  h := h || '<h2 style="font-size:16px;margin:16px 0 6px">Consegne</h2>';
  if jsonb_array_length(coalesce(d->'consegne', '[]'::jsonb)) = 0 then
    h := h || '<p style="font-size:13px;color:#41525D">Nessuna consegna in ritardo o nelle prossime due settimane.</p>';
  else
    h := h || '<table style="border-collapse:collapse;width:100%"><tr><th ' || th || '>Consegna</th><th ' || th || '>Progetto</th><th ' || th || '>Persona</th><th ' || th || '>Ultimo giorno pianificato</th><th ' || th || '>Stato</th></tr>';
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
    || '<p style="font-size:11px;color:#7694A4;margin-top:16px">Email automatica di OBO Hub · Mappa carichi, ogni lunedì alle 6:00. Dal Cruscotto puoi scaricare la presentazione con lo stesso periodo.</p></div>';
  return h;
end $$;

-- prepara e manda il resoconto. Senza «forza» parte solo il lunedì alle 6 ora italiana e una volta sola per settimana.
create or replace function public.app_riepilogo_invia(forza boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare ora timestamp := now() at time zone 'Europe/Rome'; lun date; dati jsonb; corpo text; ogg text; dest text := ''; chiave text; mitt text := 'OBO Hub <onboarding@resend.dev>'; req bigint; esito text;
begin
  if not forza and (extract(isodow from ora) <> 1 or extract(hour from ora) <> 6) then return 'non è lunedì alle 6 (ora italiana)'; end if;
  lun := (date_trunc('week', ora)::date) - 7;                -- lunedì della settimana appena finita
  if not forza and exists (select 1 from public.app_riepiloghi where settimana = lun and not prova) then return 'già preparato per questa settimana'; end if;
  dati := public.app_riepilogo_dati(lun);
  corpo := public.app_riepilogo_html(dati);
  ogg := 'Mappa carichi: resoconto della settimana precedente ' || public._mc_data(lun) || ' – ' || public._mc_data(lun + 4);
  -- destinatario e mittente dalle impostazioni dell'Amministrazione (se ci sono)
  if to_regclass('public.impostazioni_admin') is not null then
    begin execute 'select valore from public.impostazioni_admin where chiave = ''email_admin''' into dest; exception when others then dest := ''; end;
    begin execute 'select valore from public.impostazioni_admin where chiave = ''email_mittente''' into mitt; exception when others then mitt := null; end;
  end if;
  dest := coalesce(nullif(btrim(dest), ''), 'lovetere.marco@obo.it');
  mitt := coalesce(nullif(btrim(mitt), ''), 'OBO Hub <onboarding@resend.dev>');
  -- chiave di Resend dal Vault di Supabase (mai nel file)
  begin execute 'select decrypted_secret from vault.decrypted_secrets where name = ''resend_api_key'' limit 1' into chiave; exception when others then chiave := null; end;
  if chiave is null then
    esito := 'non inviata: manca la chiave di Resend nel Vault (resend_api_key)';
  else
    begin
      execute 'select net.http_post(url := $1, headers := $2, body := $3)' into req
        using 'https://api.resend.com/emails',
              jsonb_build_object('Authorization', 'Bearer ' || chiave, 'Content-Type', 'application/json'),
              jsonb_build_object('from', mitt, 'to', jsonb_build_array(dest), 'subject', ogg, 'html', corpo);
      esito := 'inviata (richiesta ' || req || ')';
    exception when others then esito := 'non inviata: ' || sqlerrm; end;
  end if;
  insert into public.app_riepiloghi(settimana, prova, destinatario, oggetto, html, dati, esito) values (lun, forza, dest, ogg, corpo, dati, esito);
  return esito || ' → ' || dest;
end $$;

-- nessuna di queste funzioni si chiama dall'app: solo il database (pg_cron) e chi entra nel SQL Editor
revoke all on function public._mc_pasqua(int), public._mc_festivo(date, jsonb), public._mc_cal(), public._mc_lavorativo(date, jsonb),
  public._mc_carico(date, date), public._mc_fine(text, numeric), public._mc_stat(date), public._mc_media(jsonb[]), public.app_riepilogo_dati(date), public.app_riepilogo_html(jsonb),
  public.app_riepilogo_invia(boolean) from public, anon, authenticated;

-- ---------- pianificazione: lunedì alle 6 ora italiana ----------
-- pg_cron lavora in ora UTC: due appuntamenti (4:00 e 5:00 UTC) e la funzione parte solo in quello che in Italia sono le 6.
do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname in ('riepilogo-mappa-4', 'riepilogo-mappa-5');
  perform cron.schedule('riepilogo-mappa-4', '0 4 * * 1', $c$select public.app_riepilogo_invia(false)$c$);
  perform cron.schedule('riepilogo-mappa-5', '0 5 * * 1', $c$select public.app_riepilogo_invia(false)$c$);
exception when others then raise notice 'pg_cron non disponibile: %', sqlerrm;
end $$;

-- ---------------------------------------------------------------------
-- Controllo finale: deve dire «SQL 14 resoconto del lunedì: fatto».
-- Poi la colonna «chiave_resend» deve dire «c'è» (altrimenti esegui vault.create_secret, vedi in alto).
-- ---------------------------------------------------------------------
select case when to_regclass('public.app_riepiloghi') is not null
             and to_regprocedure('public.app_riepilogo_invia(boolean)') is not null
             and (select count(*) from cron.job where jobname in ('riepilogo-mappa-4', 'riepilogo-mappa-5')) = 2
            then 'SQL 14 resoconto del lunedì: fatto' else 'SQL 14: MANCA QUALCOSA' end as controllo,
       case when exists (select 1 from vault.secrets where name = 'resend_api_key') then 'c''è' else 'MANCA: esegui vault.create_secret' end as chiave_resend;
