-- 24 · Attività esterne (appuntamenti, telefonate, visite) e KPI nei resoconti
-- Si esegue una volta sola nel SQL Editor di Supabase. Si può rieseguire: non cancella nulla.
--
-- Cosa fa:
--  1. «Lavora anche all'esterno»: un segno per persona (lo mette l'amministratore). Lo storico dei cambi resta.
--  2. Attività esterne: ogni persona segnata inserisce le proprie (appuntamento, telefonata, visita) e poi l'esito.
--     Niente si cancella: «annullata» è uno stato, ogni modifica finisce nello storico.
--  3. Nei resoconti (settimanale e mensile) delle persone segnate compare il blocco «Attività esterne» con i KPI.
--     Il mensile per tutto l'ufficio resta solo del team: nessun nome, nessun KPI di una persona.
-- Nelle email ci sono solo numeri: mai nomi di clienti.

-- ============ tabelle ============
create table if not exists public.app_esterni_persone (
  persona text primary key,
  attivo boolean not null default true,
  aggiornato_da text,
  aggiornato_at timestamptz not null default now()
);
create table if not exists public.app_esterni_storico (
  id bigserial primary key,
  persona text not null,
  attivo boolean not null,
  chi text,
  quando timestamptz not null default now()
);
create table if not exists public.app_att_esterne (
  id uuid primary key default gen_random_uuid(),
  persona text not null,
  tipo text not null check (tipo in ('appuntamento', 'telefonata', 'visita')),
  quando timestamptz not null,
  durata_min int not null default 30 check (durata_min between 5 and 720),
  cliente text,
  contatto text,
  luogo text,
  oggetto text,
  note text,
  stato text not null default 'programmata' check (stato in ('programmata', 'svolta', 'annullata')),
  esito text check (esito in ('positivo', 'offerta_richiesta', 'da_ricontattare', 'nessun_interesse', 'non_raggiunto')),
  esito_note text,
  prossimo_passo text,
  prossimo_quando date,
  creato_at timestamptz not null default now(),
  aggiornato_at timestamptz not null default now()
);
create index if not exists app_att_esterne_persona_quando on public.app_att_esterne (persona, quando);
create table if not exists public.app_att_esterne_storico (
  id bigserial primary key,
  att_id uuid not null,
  persona text not null,
  dati jsonb not null,
  chi text,
  quando timestamptz not null default now()
);

alter table public.app_esterni_persone enable row level security;
alter table public.app_esterni_storico enable row level security;
alter table public.app_att_esterne enable row level security;
alter table public.app_att_esterne_storico enable row level security;
revoke all on public.app_esterni_persone, public.app_esterni_storico, public.app_att_esterne, public.app_att_esterne_storico from anon, authenticated, public;
revoke all on sequence public.app_esterni_storico_id_seq, public.app_att_esterne_storico_id_seq from anon, authenticated, public;

-- ============ RPC ============
-- chi è segnato come esterno (tutti vedono se stessi; l'amministratore vede l'elenco)
create or replace function public.app_esterni_get(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions := public._sess(p->>'token'); l jsonb;
begin
  select coalesce(jsonb_agg(persona order by persona), '[]'::jsonb) into l from public.app_esterni_persone where attivo;
  if s.role = 'admin' then
    return jsonb_build_object('ok', true, 'attive', l, 'io', false);
  end if;
  return jsonb_build_object('ok', true,
    'attive', case when s.role = 'visitor' then '[]'::jsonb else (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(l) x where x #>> '{}' = s.name
        or coalesce(public._mc_team()->'responsabili'->>(x #>> '{}'), '') = s.name) end,
    'io', exists (select 1 from public.app_esterni_persone e where e.persona = s.name and e.attivo));
end $$;

-- l'amministratore segna / toglie «lavora anche all'esterno» (non cancella: cambia il segno e lascia lo storico)
create or replace function public.app_esterni_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions := public._sess(p->>'token'); k text := nullif(trim(p->>'persona'), ''); a boolean := coalesce((p->>'attivo')::boolean, true);
begin
  if s.role <> 'admin' then raise exception 'SOLO_ADMIN'; end if;
  if k is null then raise exception 'PERSONA_MANCANTE'; end if;
  insert into public.app_esterni_persone (persona, attivo, aggiornato_da, aggiornato_at) values (k, a, s.name, now())
    on conflict (persona) do update set attivo = excluded.attivo, aggiornato_da = excluded.aggiornato_da, aggiornato_at = now();
  insert into public.app_esterni_storico (persona, attivo, chi) values (k, a, s.name);
  return jsonb_build_object('ok', true);
end $$;

-- elenco delle attività di una persona in un periodo (la persona stessa, il suo referente e l'amministratore)
create or replace function public.app_att_lista(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions := public._sess(p->>'token'); k text := coalesce(nullif(p->>'persona', ''), s.name);
  da date := coalesce((p->>'da')::date, current_date - 30); a date := coalesce((p->>'a')::date, current_date + 60);
begin
  if s.role = 'visitor' then raise exception 'NON_AUTORIZZATO'; end if;
  if k <> s.name and not public._mc_puo_persona(s, k) then raise exception 'NON_AUTORIZZATO'; end if;
  return jsonb_build_object('ok', true, 'persona', k,
    'attivo', exists (select 1 from public.app_esterni_persone e where e.persona = k and e.attivo),
    'righe', (select coalesce(jsonb_agg(to_jsonb(t) order by t.quando), '[]'::jsonb)
      from (select id, persona, tipo, quando, durata_min, cliente, contatto, luogo, oggetto, note, stato, esito, esito_note, prossimo_passo, prossimo_quando
              from public.app_att_esterne
             where persona = k and (quando at time zone 'Europe/Rome')::date between da and a) t));
end $$;

-- salva (nuova o modifica) una propria attività: solo la persona segnata, mai l'amministratore
create or replace function public.app_att_salva(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions := public._sess(p->>'token'); r jsonb := p->'att'; v public.app_att_esterne; i uuid := nullif(r->>'id', '')::uuid;
begin
  if s.role in ('visitor', 'admin') then raise exception 'NON_AUTORIZZATO'; end if;
  if not exists (select 1 from public.app_esterni_persone e where e.persona = s.name and e.attivo) then raise exception 'NON_ESTERNO'; end if;
  if i is null then
    insert into public.app_att_esterne (persona, tipo, quando, durata_min, cliente, contatto, luogo, oggetto, note, stato, esito, esito_note, prossimo_passo, prossimo_quando)
    values (s.name, r->>'tipo', (r->>'quando')::timestamptz, coalesce((r->>'durata_min')::int, 30), nullif(left(r->>'cliente', 200), ''), nullif(left(r->>'contatto', 200), ''),
      nullif(left(r->>'luogo', 300), ''), nullif(left(r->>'oggetto', 300), ''), nullif(left(r->>'note', 2000), ''), coalesce(nullif(r->>'stato', ''), 'programmata'),
      nullif(r->>'esito', ''), nullif(left(r->>'esito_note', 2000), ''), nullif(left(r->>'prossimo_passo', 300), ''), nullif(r->>'prossimo_quando', '')::date)
    returning * into v;
  else
    update public.app_att_esterne set
      tipo = coalesce(r->>'tipo', tipo), quando = coalesce((r->>'quando')::timestamptz, quando), durata_min = coalesce((r->>'durata_min')::int, durata_min),
      cliente = case when r ? 'cliente' then nullif(left(r->>'cliente', 200), '') else cliente end,
      contatto = case when r ? 'contatto' then nullif(left(r->>'contatto', 200), '') else contatto end,
      luogo = case when r ? 'luogo' then nullif(left(r->>'luogo', 300), '') else luogo end,
      oggetto = case when r ? 'oggetto' then nullif(left(r->>'oggetto', 300), '') else oggetto end,
      note = case when r ? 'note' then nullif(left(r->>'note', 2000), '') else note end,
      stato = coalesce(nullif(r->>'stato', ''), stato),
      esito = case when r ? 'esito' then nullif(r->>'esito', '') else esito end,
      esito_note = case when r ? 'esito_note' then nullif(left(r->>'esito_note', 2000), '') else esito_note end,
      prossimo_passo = case when r ? 'prossimo_passo' then nullif(left(r->>'prossimo_passo', 300), '') else prossimo_passo end,
      prossimo_quando = case when r ? 'prossimo_quando' then nullif(r->>'prossimo_quando', '')::date else prossimo_quando end,
      aggiornato_at = now()
    where id = i and persona = s.name returning * into v;
    if v.id is null then raise exception 'ATTIVITA_NON_TROVATA'; end if;
  end if;
  insert into public.app_att_esterne_storico (att_id, persona, dati, chi) values (v.id, v.persona, to_jsonb(v), s.name);
  return jsonb_build_object('ok', true, 'id', v.id);
end $$;

grant execute on function public.app_esterni_get(jsonb), public.app_esterni_set(jsonb), public.app_att_lista(jsonb), public.app_att_salva(jsonb) to anon, authenticated;

-- ============ KPI per i resoconti ============
-- numeri di una persona in un periodo (solo conteggi)
create or replace function public._mc_esterni_stat(k text, a date, b date) returns jsonb
language sql stable security definer set search_path = public as $$
  with r as (
    select * from public.app_att_esterne
     where persona = k and stato <> 'annullata' and (quando at time zone 'Europe/Rome')::date between a and b)
  select jsonb_build_object(
    'tot', count(*),
    'svolte', count(*) filter (where stato = 'svolta'),
    'programmate', count(*) filter (where stato = 'programmata'),
    'annullate', (select count(*) from public.app_att_esterne x where x.persona = k and x.stato = 'annullata' and (x.quando at time zone 'Europe/Rome')::date between a and b),
    'appuntamenti', count(*) filter (where tipo = 'appuntamento' and stato = 'svolta'),
    'telefonate', count(*) filter (where tipo = 'telefonata' and stato = 'svolta'),
    'visite', count(*) filter (where tipo = 'visita' and stato = 'svolta'),
    'raggiunti', count(*) filter (where stato = 'svolta' and esito is not null and esito <> 'non_raggiunto'),
    'non_raggiunti', count(*) filter (where stato = 'svolta' and esito = 'non_raggiunto'),
    'positivi', count(*) filter (where stato = 'svolta' and esito in ('positivo', 'offerta_richiesta')),
    'offerte', count(*) filter (where stato = 'svolta' and esito = 'offerta_richiesta'),
    'da_ricontattare', count(*) filter (where stato = 'svolta' and esito = 'da_ricontattare'),
    'senza_esito', count(*) filter (where stato = 'svolta' and esito is null),
    'scadute', count(*) filter (where stato = 'programmata' and quando < now()),
    'ore', round(coalesce(sum(durata_min) filter (where stato = 'svolta'), 0) / 60.0, 1)) from r $$;

revoke all on function public._mc_esterni_stat(text, date, date) from anon, authenticated, public;

-- aggiunge ai dati dei resoconti il blocco «esterni» (solo per le persone segnate). La funzione originale resta com'era, con un altro nome.
do $$ begin
  if to_regprocedure('public._mc_dati_base(text,date,text[],text)') is null then
    alter function public.app_resoconto_dati(text, date, text[], text) rename to _mc_dati_base;
  end if;
end $$;

create or replace function public.app_resoconto_dati(tipo text, da date, ppl text[], team text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare d jsonb := public._mc_dati_base(tipo, da, ppl, team); k text; res jsonb := '{}'::jsonb;
  a0 date := (d->>'dal')::date; b0 date := (d->>'al')::date; a1 date; b1 date; am date; n int; i int; z jsonb; s0 jsonb; s1 jsonb; tot_svolte numeric; tot_pos numeric; np int;
begin
  if tipo = 'mese' then a1 := (a0 - interval '1 month')::date; b1 := a0 - 1; am := (a0 - interval '2 month')::date; n := 3;
  else a1 := a0 - 7; b1 := a0 - 3; am := a0 - 21; n := 4; end if;
  for k in select e.persona from public.app_esterni_persone e where e.attivo and (ppl is null or e.persona = any(ppl)) and d->'settimana'->'persone' ? e.persona loop
    s0 := public._mc_esterni_stat(k, a0, b0); s1 := public._mc_esterni_stat(k, a1, b1);
    -- media dei periodi con attività (compreso quello del resoconto)
    tot_svolte := 0; tot_pos := 0; np := 0;
    for i in 0 .. n - 1 loop
      if tipo = 'mese' then z := public._mc_esterni_stat(k, (a0 - (i || ' month')::interval)::date, ((a0 - (i || ' month')::interval) + interval '1 month')::date - 1);
      else z := public._mc_esterni_stat(k, a0 - 7 * i, a0 - 7 * i + 4); end if;
      if (z->>'tot')::int > 0 then np := np + 1; tot_svolte := tot_svolte + (z->>'svolte')::numeric; tot_pos := tot_pos + (z->>'positivi')::numeric; end if;
    end loop;
    res := res || jsonb_build_object(k, jsonb_build_object('s0', s0, 's1', s1,
      'media_svolte', case when np > 0 then round(tot_svolte / np, 1) end, 'media_positivi', case when np > 0 then round(tot_pos / np, 1) end,
      'giorni', round(coalesce((d->'settimana'->'persone'->k->>'cap')::numeric, 0) / 8, 1)));
  end loop;
  return d || jsonb_build_object('esterni', res);
end $$;

-- blocco HTML / testo con i KPI esterni di una persona (solo numeri)
create or replace function public._mc_esterni_html(d jsonb, k text) returns text
language plpgsql immutable set search_path = public as $$
declare x jsonb := d->'esterni'->k; a jsonb; b jsonb; h text; g numeric; riga text; per text := case when d->>'tipo' = 'mese' then 'mese' else 'settimana' end;
  tdc text := 'style="padding:6px 8px;border-bottom:1px solid #E4EBED;font-size:13px"';
  tdn text := 'style="padding:6px 8px;border-bottom:1px solid #E4EBED;font-size:13px;text-align:right;white-space:nowrap"';
  th text := 'style="text-align:left;padding:6px 8px;background:#41525D;color:#fff;font-weight:600;font-size:12px"';
  thn text := 'style="text-align:right;padding:6px 8px;background:#41525D;color:#fff;font-weight:600;font-size:12px"';
begin
  if x is null then return ''; end if;
  a := x->'s0'; b := x->'s1'; g := (x->>'giorni')::numeric;
  riga := '<tr><td ' || tdc || '>%s</td><td ' || tdn || '><b>%s</b></td><td ' || tdn || '>%s</td></tr>';
  h := '<h2 style="font-size:16px;margin:16px 0 6px">Attività esterne</h2><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr><th ' || th || '></th><th ' || thn || '>Questa ' || per || '</th><th ' || thn || '>' || case when per = 'mese' then 'Mese prima' else 'Sett. prima' end || '</th></tr>'
    || format(riga, 'Contatti svolti', a->>'svolte', b->>'svolte')
    || format(riga, 'di cui appuntamenti', a->>'appuntamenti', b->>'appuntamenti')
    || format(riga, 'di cui telefonate', a->>'telefonate', b->>'telefonate')
    || format(riga, 'di cui visite', a->>'visite', b->>'visite')
    || format(riga, 'Persone raggiunte', a->>'raggiunti', b->>'raggiunti')
    || format(riga, 'Esiti positivi (interesse o offerta)', a->>'positivi', b->>'positivi')
    || format(riga, 'Offerte richieste', a->>'offerte', b->>'offerte')
    || format(riga, 'Da ricontattare', a->>'da_ricontattare', b->>'da_ricontattare')
    || format(riga, 'Programmate non ancora svolte', a->>'programmate', b->>'programmate')
    || format(riga, 'Ore fuori sede o al telefono', public._mc_h((a->>'ore')::numeric) || ' h', public._mc_h((b->>'ore')::numeric) || ' h')
    || case when g > 0 then format(riga, 'Contatti per giorno lavorativo', public._mc_h(round((a->>'svolte')::numeric / g, 1)), '') else '' end
    || case when (a->>'raggiunti')::int > 0 then format(riga, 'Quota di esiti positivi sui raggiunti', round(100.0 * (a->>'positivi')::numeric / (a->>'raggiunti')::numeric) || '%', case when (b->>'raggiunti')::int > 0 then round(100.0 * (b->>'positivi')::numeric / (b->>'raggiunti')::numeric) || '%' else '–' end) else '' end
    || '</table>'
    || case when x->>'media_svolte' is not null then '<p style="font-size:12px;color:#41525D;margin:4px 0 0">Media dei periodi con attività: ' || public._mc_h((x->>'media_svolte')::numeric) || ' contatti svolti e ' || public._mc_h((x->>'media_positivi')::numeric) || ' esiti positivi.</p>' else '' end
    || case when (a->>'senza_esito')::int > 0 or (a->>'scadute')::int > 0 then '<div style="margin:10px 0;padding:10px 14px;border-left:4px solid #F39B00;background:#FFF5E6"><b>Da fare:</b> '
         || case when (a->>'senza_esito')::int > 0 then (a->>'senza_esito') || ' attività svolte senza esito (segna l''esito nella Mappa carichi, sezione «Attività esterne»)' else '' end
         || case when (a->>'senza_esito')::int > 0 and (a->>'scadute')::int > 0 then '; ' else '' end
         || case when (a->>'scadute')::int > 0 then (a->>'scadute') || ' programmate con data passata da segnare come svolte o annullate' else '' end || '.</div>' else '' end;
  return h;
end $$;

create or replace function public._mc_esterni_testo(d jsonb, k text) returns text
language plpgsql immutable set search_path = public as $$
declare x jsonb := d->'esterni'->k; a jsonb; b jsonb; g numeric; per text := case when d->>'tipo' = 'mese' then 'mese' else 'settimana' end;
begin
  if x is null then return ''; end if;
  a := x->'s0'; b := x->'s1'; g := (x->>'giorni')::numeric;
  return chr(10) || 'Attività esterne:' || chr(10)
    || '- contatti svolti: ' || (a->>'svolte') || ' (appuntamenti ' || (a->>'appuntamenti') || ', telefonate ' || (a->>'telefonate') || ', visite ' || (a->>'visite') || '); ' || per || ' prima ' || (b->>'svolte') || chr(10)
    || '- persone raggiunte: ' || (a->>'raggiunti') || ', esiti positivi: ' || (a->>'positivi') || ' (offerte richieste ' || (a->>'offerte') || ')' || chr(10)
    || '- da ricontattare: ' || (a->>'da_ricontattare') || '; programmate non ancora svolte: ' || (a->>'programmate') || chr(10)
    || case when g > 0 then '- contatti per giorno lavorativo: ' || public._mc_h(round((a->>'svolte')::numeric / g, 1)) || chr(10) else '' end
    || case when (a->>'senza_esito')::int > 0 then '- attività svolte senza esito: ' || (a->>'senza_esito') || ' (ti chiedo di segnare l''esito)' || chr(10) else '' end;
end $$;

-- resoconto personale mensile: il blocco entra prima della chiusura (HTML e testo). Le funzioni originali restano con un altro nome.
do $$ begin
  if to_regprocedure('public._mc_persona_html_base(jsonb,text,text)') is null then
    alter function public._mc_persona_html(jsonb, text, text) rename to _mc_persona_html_base;
  end if;
  if to_regprocedure('public._mc_testo_persona_base(jsonb,text,text)') is null then
    alter function public._mc_testo_persona(jsonb, text, text) rename to _mc_testo_persona_base;
  end if;
  if to_regprocedure('public._mc_resoconto_html_base(jsonb)') is null then
    alter function public.app_resoconto_html(jsonb) rename to _mc_resoconto_html_base;
  end if;
end $$;

create or replace function public._mc_testo_persona(d jsonb, k text, mittente text) returns jsonb
language plpgsql immutable set search_path = public as $$
declare r jsonb := public._mc_testo_persona_base(d, k, mittente); t text; extra text := public._mc_esterni_testo(d, k);
begin
  if r is null or extra = '' then return r; end if;
  t := r->>'testo';
  if position('Se qualcosa non torna dimmelo' in t) > 0 then t := replace(t, chr(10) || 'Se qualcosa non torna dimmelo', extra || chr(10) || 'Se qualcosa non torna dimmelo');
  else t := t || extra; end if;
  return jsonb_set(r, '{testo}', to_jsonb(t));
end $$;

create or replace function public._mc_persona_html(d jsonb, k text, firma text) returns jsonb
language plpgsql immutable set search_path = public as $$
declare r jsonb := public._mc_persona_html_base(d, k, firma); h text; extra text := public._mc_esterni_html(d, k); m text := '<p style="font-size:13px;margin:16px 0 4px">Se qualcosa non torna';
begin
  if r is null or extra = '' then return r; end if;
  h := r->>'html';
  if position(m in h) > 0 then h := replace(h, m, extra || m); end if;
  return jsonb_set(r, '{html}', to_jsonb(h));
end $$;

-- resoconto del team (email dell'amministratore/referenti): sezione per le persone segnate, con i soli numeri
create or replace function public.app_resoconto_html(d jsonb) returns text
language plpgsql immutable set search_path = public as $$
declare h text := public._mc_resoconto_html_base(d); k text; blocco text := ''; m text := '<p style="margin:18px 0 6px"><a href="';
begin
  if d->'esterni' is null or d->'esterni' = '{}'::jsonb then return h; end if;
  for k in select key from jsonb_each(d->'esterni') order by key loop
    blocco := blocco || '<div style="margin-top:8px"><b>' || public._mc_esc(public._mc_nome(k)) || '</b></div>' || public._mc_esterni_html(d, k);
  end loop;
  if position(m in h) > 0 then h := replace(h, m, blocco || m); else h := h || blocco; end if;
  return h;
end $$;

-- ============ controllo finale ============
select 'SQL 24 attività esterne: ' ||
  case when to_regclass('public.app_att_esterne') is not null and to_regprocedure('public.app_att_salva(jsonb)') is not null
        and to_regprocedure('public._mc_dati_base(text,date,text[],text)') is not null
        and to_regprocedure('public._mc_persona_html_base(jsonb,text,text)') is not null
        and to_regprocedure('public._mc_resoconto_html_base(jsonb)') is not null then 'fatto' else 'NON completo' end as esito;
