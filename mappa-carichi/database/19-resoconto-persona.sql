-- =====================================================================
-- Mappa carichi · SQL 19 · Resoconto mensile della singola persona, con invio dalla Mappa (02/12/2026)
-- Richiesta di Marco: «il resoconto mensile della singola persona … invio automatico dal sistema … admin + il suo responsabile».
-- Cosa fa:
--  · l'admin e, per le persone di cui è «Riferimento» (Amministrazione → Mappa carichi → Persone), il responsabile
--    vedono il resoconto del mese di quella persona (stesso testo delle email già scritte del resoconto mensile) e lo mandano
--    con un tasto: l'email parte da Resend all'indirizzo della persona (scritto in Amministrazione) con risposta a chi la manda;
--  · ogni invio resta registrato in app_resoconti_persona (chi, a chi, quando, esito): niente si cancella;
--  · un responsabile vede e manda SOLO le sue persone; i visitatori non possono. L'admin le vede tutte.
-- Si esegue dopo SQL 17 e 18 (e dopo che la chiave di Resend è nel Vault: resend_api_key). Si può rieseguire.
-- =====================================================================

create table if not exists public.app_resoconti_persona (
  id           bigserial primary key,
  persona      text not null,
  mese         date not null,                  -- primo giorno del mese raccontato
  inviato_da   text not null,
  destinatario text not null default '',
  oggetto      text not null default '',
  testo        text not null default '',
  esito        text not null default '',
  creato_at    timestamptz not null default now()
);
create index if not exists app_resoconti_persona_idx on public.app_resoconti_persona(persona, mese);
alter table public.app_resoconti_persona enable row level security;
revoke all on public.app_resoconti_persona from anon, authenticated;

-- chi può gestire il resoconto di una persona: admin sempre; il responsabile (Riferimento) solo le sue persone; mai i visitatori
create or replace function public._mc_puo_persona(s public.app_sessions, persona text) returns boolean
language sql stable security definer set search_path = public as $$
  select s.role = 'admin' or (s.role <> 'visitor' and coalesce(public._mc_team()->'responsabili'->>persona, '') = s.name)
$$;

-- oggetto e testo dell'email (stesso contenuto delle bozze del resoconto mensile), firmato da chi la manda
create or replace function public._mc_testo_persona(d jsonb, k text, mittente text) returns jsonb
language plpgsql immutable as $$
declare e jsonb; c jsonb; p1 jsonb; pm jsonb; pr jsonb; nome text; firma text; ogg text; t text; mese text := d->'L'->>'r0'; senza text;
begin
  e := d->'settimana'->'persone'->k;
  if e is null then return null; end if;
  c := d->'crm'->'persone'->k; p1 := d->'prima'->'persone'->k; pm := d->'mese'->'persone'->k;
  nome := split_part(public._mc_nome(k), ' ', 1); if nome = upper(nome) then nome := split_part(public._mc_nome(k), ' ', 2); end if;
  firma := split_part(public._mc_nome(mittente), ' ', 1); if firma = upper(firma) then firma := split_part(public._mc_nome(mittente), ' ', 2); end if;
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
    || chr(10) || 'Se qualcosa non torna dimmelo, così sistemiamo i dati.' || chr(10) || chr(10) || 'Grazie,' || chr(10) || firma;
  return jsonb_build_object('oggetto', ogg, 'testo', t);
end $$;

-- mese richiesto (AAAA-MM) oppure il mese precedente
create or replace function public._mc_mese_richiesto(m text) returns date
language plpgsql stable as $$
declare ora timestamp := now() at time zone 'Europe/Rome'; d date;
begin
  if coalesce(m, '') ~ '^\d{4}-\d{2}$' then d := (m || '-01')::date;
    if d < date '2025-01-01' or d > date_trunc('month', ora)::date then return null; end if;
    return d;
  end if;
  return (date_trunc('month', ora) - interval '1 month')::date;
end $$;

-- elenco delle persone di cui posso mandare il resoconto, con l'ultimo invio
create or replace function public.app_resoconto_persone(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; t jsonb := public._mc_team(); r jsonb;
begin
  s := public._sess(p->>'token');
  if s.role = 'visitor' then return jsonb_build_object('items', '[]'::jsonb, 'admin', false); end if;
  select coalesce(jsonb_agg(jsonb_build_object('persona', a.name, 'riferimento', coalesce(t->'responsabili'->>a.name, ''),
      'email', case when coalesce(t->'email'->>a.name, '') <> '' then true else false end,
      'ultimo', (select to_char(max(x.creato_at) at time zone 'Europe/Rome', 'YYYY-MM-DD HH24:MI') || ' · ' || to_char(max(x.mese), 'YYYY-MM') from public.app_resoconti_persona x where x.persona = a.name and x.esito like 'inviata%')) order by a.name), '[]'::jsonb)
    into r
  from public.app_people a
  where not a.is_visitor and a.name <> s.name and public._mc_puo_persona(s, a.name)
    and coalesce(((select value::jsonb from public.app_settings where key = 'carichi_persone')->>a.name)::boolean, true);
  return jsonb_build_object('items', r, 'admin', s.role = 'admin');
end $$;

-- anteprima del resoconto di una persona (non manda nulla)
create or replace function public.app_resoconto_persona_anteprima(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; k text := coalesce(p->>'persona', ''); da date; d jsonb; x jsonb; t jsonb := public._mc_team();
begin
  s := public._sess(p->>'token');
  if k = '' or not exists (select 1 from public.app_people where name = k) then return jsonb_build_object('error', 'Persona non trovata.'); end if;
  if not public._mc_puo_persona(s, k) then raise exception 'NON_AUTORIZZATO'; end if;
  da := public._mc_mese_richiesto(p->>'mese');
  if da is null then return jsonb_build_object('error', 'Mese non valido.'); end if;
  d := public.app_resoconto_dati('mese', da, array[k], '');
  x := public._mc_testo_persona(d, k, s.name);
  if x is null then return jsonb_build_object('error', 'Nessun dato per questa persona nel mese scelto.'); end if;
  return x || jsonb_build_object('mese', to_char(da, 'YYYY-MM'), 'destinatario', coalesce(t->'email'->>k, ''));
end $$;

-- manda il resoconto alla persona (Resend), registra l'invio
create or replace function public.app_resoconto_persona_invia(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; k text := coalesce(p->>'persona', ''); da date; d jsonb; x jsonb; t jsonb := public._mc_team();
  dest text; mitt text; chiave text; rispondi text; req bigint; esito text; ogg text; testo text; html text; corpo jsonb;
begin
  s := public._sess(p->>'token');
  if k = '' or not exists (select 1 from public.app_people where name = k) then return jsonb_build_object('error', 'Persona non trovata.'); end if;
  if not public._mc_puo_persona(s, k) then raise exception 'NON_AUTORIZZATO'; end if;
  da := public._mc_mese_richiesto(p->>'mese');
  if da is null then return jsonb_build_object('error', 'Mese non valido.'); end if;
  dest := lower(btrim(coalesce(t->'email'->>k, '')));
  if dest = '' then return jsonb_build_object('error', 'Manca l''email di ' || public._mc_nome(k) || ': scrivila in Amministrazione OBO Hub → Mappa carichi → Persone.'); end if;
  d := public.app_resoconto_dati('mese', da, array[k], '');
  x := public._mc_testo_persona(d, k, s.name);
  if x is null then return jsonb_build_object('error', 'Nessun dato per questa persona nel mese scelto.'); end if;
  ogg := x->>'oggetto'; testo := x->>'testo';
  -- mittente e risposta: stesse impostazioni dei resoconti; la risposta torna a chi manda (se ha un'email), altrimenti all'amministratore
  if to_regclass('public.impostazioni_admin') is not null then
    begin execute 'select valore from public.impostazioni_admin where chiave = ''email_mittente''' into mitt; exception when others then mitt := null; end;
    begin execute 'select valore from public.impostazioni_admin where chiave = ''email_admin''' into rispondi; exception when others then rispondi := null; end;
  end if;
  mitt := coalesce(nullif(btrim(mitt), ''), 'OBO Hub <onboarding@resend.dev>');
  rispondi := coalesce(nullif(lower(btrim(coalesce(t->'email'->>s.name, ''))), ''), nullif(btrim(rispondi), ''), 'lovetere.marco@obo.it');
  begin execute 'select decrypted_secret from vault.decrypted_secrets where name = ''resend_api_key'' limit 1' into chiave; exception when others then chiave := null; end;
  html := '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#282A31;white-space:pre-line;line-height:1.5">' || public._mc_esc(testo) || '</div>';
  if chiave is null then esito := 'non inviata: manca la chiave di Resend nel Vault (resend_api_key)';
  else
    begin
      corpo := jsonb_build_object('from', mitt, 'to', jsonb_build_array(dest), 'reply_to', rispondi, 'subject', ogg, 'html', html, 'text', testo);
      execute 'select net.http_post(url := $1, headers := $2, body := $3)' into req
        using 'https://api.resend.com/emails', jsonb_build_object('Authorization', 'Bearer ' || chiave, 'Content-Type', 'application/json'), corpo;
      esito := 'inviata (richiesta ' || req || ')';
    exception when others then esito := 'non inviata: ' || sqlerrm; end;
  end if;
  insert into public.app_resoconti_persona(persona, mese, inviato_da, destinatario, oggetto, testo, esito) values (k, da, s.name, dest, ogg, testo, esito);
  if esito like 'inviata%' then return jsonb_build_object('ok', true, 'destinatario', dest, 'esito', esito); end if;
  return jsonb_build_object('error', esito);
end $$;

revoke all on function public._mc_puo_persona(public.app_sessions, text), public._mc_testo_persona(jsonb, text, text), public._mc_mese_richiesto(text) from public, anon, authenticated;
revoke all on function public.app_resoconto_persone(jsonb), public.app_resoconto_persona_anteprima(jsonb), public.app_resoconto_persona_invia(jsonb) from public;
grant execute on function public.app_resoconto_persone(jsonb), public.app_resoconto_persona_anteprima(jsonb), public.app_resoconto_persona_invia(jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Controllo finale: deve dire «SQL 19 resoconto persona: fatto»
-- ---------------------------------------------------------------------
select case when to_regprocedure('public.app_resoconto_persona_invia(jsonb)') is not null and to_regclass('public.app_resoconti_persona') is not null
            then 'SQL 19 resoconto persona: fatto' else 'SQL 19: MANCA QUALCOSA' end as controllo,
       exists (select 1 from vault.secrets where name = 'resend_api_key') as chiave_resend_presente;
