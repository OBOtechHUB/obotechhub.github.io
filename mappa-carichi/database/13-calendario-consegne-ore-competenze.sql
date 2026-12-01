-- =====================================================================
-- Mappa Carichi · SQL 13 · Calendario aziendale, consegne dei progetti, ore fatte, competenze
-- Si esegue una volta in Supabase → SQL Editor, dopo gli script 1–12. Si può rieseguire.
-- NIENTE SI CANCELLA: ogni modifica salva prima la versione precedente nello storico;
-- «annullare» = annullata = true.
--  1. Calendario: santo patrono e chiusure aziendali (le festività nazionali le calcola l'app).
--     Le vede chi entra, le cambia solo l'admin.
--  2. Consegna dei progetti: data di consegna di un progetto. La mette solo chi ha il progetto
--     (l'admin non cambia i progetti degli altri). La vedono tutti.
--  3. Ore fatte: a fine settimana ognuno conferma le ore vere per progetto. Ognuno scrive le sue;
--     tutti vedono i totali (la nota solo la persona e l'admin).
--  4. Competenze: cosa sa fare ognuno (LPS, SPD, torrette…). Ognuno le sue; l'admin anche per gli altri.
-- =====================================================================

-- ---------- 1. Calendario aziendale ----------
insert into public.app_settings(key, value) values ('calendario', '{"patrono":"","chiusure":[]}') on conflict (key) do nothing;
create table if not exists public.app_calendario_storico (
  sid bigserial primary key, valore text not null, da_chi text not null, salvata_at timestamptz not null default now()
);
alter table public.app_calendario_storico enable row level security;
revoke all on public.app_calendario_storico from anon, authenticated;

create or replace function public.app_calendario_get(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; v jsonb;
begin
  s := public._sess(p->>'token');
  begin v := (select value::jsonb from public.app_settings where key = 'calendario'); exception when others then v := null; end;
  return jsonb_build_object('calendario', coalesce(v, '{"patrono":"","chiusure":[]}'::jsonb));
end $$;

create or replace function public.app_calendario_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; c jsonb := p->'calendario'; pat text; ch jsonb := '[]'::jsonb; x jsonb; d1 date; d2 date; vecchio text;
begin
  s := public._sess(p->>'token');
  if s.role <> 'admin' then raise exception 'NON_AUTORIZZATO'; end if;
  pat := coalesce(c->>'patrono', '');
  if pat <> '' and pat !~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' then return jsonb_build_object('error', 'Patrono non valido (mese-giorno, es. 06-24).'); end if;
  for x in select * from jsonb_array_elements(coalesce(c->'chiusure', '[]'::jsonb)) loop
    begin d1 := (x->>'dal')::date; d2 := coalesce((x->>'al')::date, d1); exception when others then return jsonb_build_object('error', 'Date di chiusura non valide.'); end;
    if d1 is null or d2 < d1 or d2 - d1 > 60 then return jsonb_build_object('error', 'Chiusura non valida (al massimo 60 giorni per volta).'); end if;
    ch := ch || jsonb_build_array(jsonb_build_object('id', left(coalesce(x->>'id', md5(random()::text)), 40), 'dal', to_char(d1, 'YYYY-MM-DD'), 'al', to_char(d2, 'YYYY-MM-DD'),
      'nome', left(btrim(coalesce(x->>'nome', '')), 80), 'annullata', coalesce((x->>'annullata')::boolean, false)));
  end loop;
  if jsonb_array_length(ch) > 200 then return jsonb_build_object('error', 'Troppe chiusure.'); end if;
  select value into vecchio from public.app_settings where key = 'calendario';
  insert into public.app_calendario_storico(valore, da_chi) values (coalesce(vecchio, ''), s.name);
  insert into public.app_settings(key, value) values ('calendario', '{}') on conflict (key) do nothing;
  update public.app_settings set value = jsonb_build_object('patrono', pat, 'chiusure', ch)::text where key = 'calendario';
  return jsonb_build_object('ok', true);
end $$;

-- ---------- 2. Consegna dei progetti ----------
create table if not exists public.app_progetti_extra (
  id          text primary key,              -- id del progetto (app_projects.id)
  consegna    date,
  updated_by  text not null,
  updated_at  timestamptz not null default now()
);
create table if not exists public.app_progetti_extra_storico (
  sid bigserial primary key, id text not null, consegna date, updated_by text not null, salvata_at timestamptz not null default now(), da_chi text not null
);
alter table public.app_progetti_extra enable row level security;
alter table public.app_progetti_extra_storico enable row level security;
revoke all on public.app_progetti_extra, public.app_progetti_extra_storico from anon, authenticated;

create or replace function public.app_progetti_extra_list(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions;
begin
  s := public._sess(p->>'token');
  return jsonb_build_object('items', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'consegna', to_char(e.consegna, 'YYYY-MM-DD'))), '[]'::jsonb)
    from public.app_progetti_extra e where e.consegna is not null));
end $$;

create or replace function public.app_progetto_consegna(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; pr public.app_projects; ex public.app_progetti_extra; d date;
begin
  s := public._sess(p->>'token');
  if s.role not in ('admin','guest') then raise exception 'NON_AUTORIZZATO'; end if;
  select * into pr from public.app_projects where id = p->>'id';
  if pr.id is null then return jsonb_build_object('error', 'Progetto non trovato: salvalo prima.'); end if;
  if pr.person <> s.name then raise exception 'NON_AUTORIZZATO'; end if;   -- solo chi ha il progetto
  begin d := nullif(p->>'consegna', '')::date; exception when others then return jsonb_build_object('error', 'Data di consegna non valida.'); end;
  select * into ex from public.app_progetti_extra where id = pr.id;
  if ex.id is not null then insert into public.app_progetti_extra_storico(id, consegna, updated_by, da_chi) values (ex.id, ex.consegna, ex.updated_by, s.name); end if;
  insert into public.app_progetti_extra(id, consegna, updated_by) values (pr.id, d, s.name)
  on conflict (id) do update set consegna = excluded.consegna, updated_by = excluded.updated_by, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- ---------- 3. Ore fatte (consuntivo settimanale) ----------
create table if not exists public.app_consuntivi (
  id           text primary key,
  person       text not null,
  settimana    date not null,                  -- lunedì della settimana
  progetto_id  text not null default '',       -- '' = altro / non a progetto
  progetto     text not null default '',       -- nome del progetto al momento del salvataggio
  ore          numeric(5,1) not null check (ore >= 0 and ore <= 100),
  nota         text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  annullata    boolean not null default false,
  annullata_at timestamptz
);
create index if not exists app_consuntivi_settimana_idx on public.app_consuntivi(settimana);
create index if not exists app_consuntivi_person_idx on public.app_consuntivi(person);
create table if not exists public.app_consuntivi_storico (
  sid bigserial primary key, id text not null, person text not null, settimana date not null, progetto_id text not null, progetto text not null,
  ore numeric(5,1) not null, nota text not null, annullata boolean not null, azione text not null, salvata_at timestamptz not null default now()
);
alter table public.app_consuntivi enable row level security;
alter table public.app_consuntivi_storico enable row level security;
revoke all on public.app_consuntivi, public.app_consuntivi_storico from anon, authenticated;

create or replace function public.app_consuntivi_list(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; d1 date; d2 date;
begin
  s := public._sess(p->>'token');
  d1 := coalesce((p->>'from')::date, current_date - 400); d2 := coalesce((p->>'to')::date, current_date + 7);
  if d2 - d1 > 800 then d1 := d2 - 800; end if;
  return jsonb_build_object('items', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'person', c.person, 'settimana', to_char(c.settimana, 'YYYY-MM-DD'), 'progetto_id', c.progetto_id, 'progetto', c.progetto, 'ore', c.ore,
      'nota', case when s.role = 'admin' or c.person = s.name then c.nota else '' end) order by c.settimana, c.person), '[]'::jsonb)
    from public.app_consuntivi c where not c.annullata and c.settimana between d1 and d2));
end $$;

-- salva le ore fatte di una settimana: righe = [{id, progetto_id, progetto, ore, nota}]
create or replace function public.app_consuntivi_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; sett date; j jsonb; cid text; ex public.app_consuntivi; n int := 0;
begin
  s := public._sess(p->>'token');
  if s.role not in ('admin','guest') then raise exception 'NON_AUTORIZZATO'; end if;
  begin sett := (p->>'settimana')::date; exception when others then return jsonb_build_object('error', 'Settimana non valida.'); end;
  if sett is null then return jsonb_build_object('error', 'Settimana non valida.'); end if;
  sett := sett - ((extract(isodow from sett)::int) - 1);    -- sempre il lunedì
  if sett > current_date + 7 then return jsonb_build_object('error', 'Le ore fatte si segnano per settimane già iniziate.'); end if;
  for j in select * from jsonb_array_elements(coalesce(p->'righe', '[]'::jsonb)) loop
    cid := left(btrim(coalesce(j->>'id', '')), 64);
    if cid = '' then continue; end if;
    select * into ex from public.app_consuntivi where id = cid;
    if ex.id is not null and (ex.person <> s.name or ex.annullata) then continue; end if;
    if ex.id is not null then
      insert into public.app_consuntivi_storico(id, person, settimana, progetto_id, progetto, ore, nota, annullata, azione)
      values (ex.id, ex.person, ex.settimana, ex.progetto_id, ex.progetto, ex.ore, ex.nota, ex.annullata, 'modifica');
    end if;
    insert into public.app_consuntivi(id, person, settimana, progetto_id, progetto, ore, nota)
    values (cid, s.name, sett, left(coalesce(j->>'progetto_id', ''), 64), left(coalesce(j->>'progetto', ''), 200),
            greatest(0, least(100, round(coalesce((j->>'ore')::numeric, 0) * 2) / 2)), left(btrim(coalesce(j->>'nota', '')), 500))
    on conflict (id) do update set ore = excluded.ore, nota = excluded.nota, progetto = excluded.progetto, updated_at = now();
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'righe', n);
end $$;

create or replace function public.app_consuntivo_annulla(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; ex public.app_consuntivi;
begin
  s := public._sess(p->>'token');
  if s.role not in ('admin','guest') then raise exception 'NON_AUTORIZZATO'; end if;
  select * into ex from public.app_consuntivi where id = p->>'id' and person = s.name and not annullata;
  if ex.id is null then return jsonb_build_object('ok', true); end if;
  insert into public.app_consuntivi_storico(id, person, settimana, progetto_id, progetto, ore, nota, annullata, azione)
  values (ex.id, ex.person, ex.settimana, ex.progetto_id, ex.progetto, ex.ore, ex.nota, ex.annullata, 'annulla');
  update public.app_consuntivi set annullata = true, annullata_at = now(), updated_at = now() where id = ex.id;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- 4. Competenze ----------
create table if not exists public.app_competenze (
  person     text primary key,
  tags       jsonb not null default '[]'::jsonb,
  updated_by text not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.app_competenze_storico (
  sid bigserial primary key, person text not null, tags jsonb not null, updated_by text not null, salvata_at timestamptz not null default now(), da_chi text not null
);
alter table public.app_competenze enable row level security;
alter table public.app_competenze_storico enable row level security;
revoke all on public.app_competenze, public.app_competenze_storico from anon, authenticated;

create or replace function public.app_competenze_list(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions;
begin
  s := public._sess(p->>'token');
  return jsonb_build_object('items', (select coalesce(jsonb_agg(jsonb_build_object('person', c.person, 'tags', c.tags)), '[]'::jsonb) from public.app_competenze c));
end $$;

create or replace function public.app_competenze_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; per text; t jsonb := '[]'::jsonb; x text; ex public.app_competenze;
begin
  s := public._sess(p->>'token');
  if s.role not in ('admin','guest') then raise exception 'NON_AUTORIZZATO'; end if;
  per := s.name;
  if s.role = 'admin' and coalesce(btrim(p->>'person'), '') <> '' then per := coalesce(public._canon(p->>'person'), ''); end if;
  if per = '' then return jsonb_build_object('error', 'Persona non trovata.'); end if;
  for x in select distinct left(btrim(v), 40) from jsonb_array_elements_text(coalesce(p->'tags', '[]'::jsonb)) v where btrim(v) <> '' limit 30 loop
    t := t || to_jsonb(x);
  end loop;
  select * into ex from public.app_competenze where person = per;
  if ex.person is not null then insert into public.app_competenze_storico(person, tags, updated_by, da_chi) values (ex.person, ex.tags, ex.updated_by, s.name); end if;
  insert into public.app_competenze(person, tags, updated_by) values (per, t, s.name)
  on conflict (person) do update set tags = excluded.tags, updated_by = excluded.updated_by, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.app_calendario_get(jsonb), public.app_calendario_set(jsonb), public.app_progetti_extra_list(jsonb), public.app_progetto_consegna(jsonb),
  public.app_consuntivi_list(jsonb), public.app_consuntivi_save(jsonb), public.app_consuntivo_annulla(jsonb), public.app_competenze_list(jsonb), public.app_competenze_set(jsonb) from public;
grant execute on function public.app_calendario_get(jsonb), public.app_calendario_set(jsonb), public.app_progetti_extra_list(jsonb), public.app_progetto_consegna(jsonb),
  public.app_consuntivi_list(jsonb), public.app_consuntivi_save(jsonb), public.app_consuntivo_annulla(jsonb), public.app_competenze_list(jsonb), public.app_competenze_set(jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Controllo finale: deve dire «SQL 13: fatto»
-- ---------------------------------------------------------------------
select case when to_regclass('public.app_progetti_extra') is not null and to_regclass('public.app_consuntivi') is not null
             and to_regclass('public.app_competenze') is not null and to_regclass('public.app_calendario_storico') is not null
             and to_regprocedure('public.app_calendario_set(jsonb)') is not null and to_regprocedure('public.app_progetto_consegna(jsonb)') is not null
             and to_regprocedure('public.app_consuntivi_save(jsonb)') is not null and to_regprocedure('public.app_competenze_set(jsonb)') is not null
             and exists (select 1 from public.app_settings where key = 'calendario')
            then 'SQL 13: fatto' else 'SQL 13: MANCA QUALCOSA' end as controllo;
