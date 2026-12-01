-- =====================================================================
-- Mappa Carichi · SQL 12 · Assenze (ferie, permessi, trasferte, formazione)
-- Si esegue una volta in Supabase → SQL Editor, dopo gli script 1–11. Si può rieseguire.
-- A cosa serve: le ore disponibili di una persona si abbassano nei giorni in cui è assente,
-- così occupazione, sovraccarichi e presentazioni sono veri.
-- Regole:
--  · tutti quelli che entrano (admin, colleghi, visitatori) vedono le assenze di tutti
--    (giorni, tipo e ore: servono per i carichi); la nota la vedono solo la persona e l'admin;
--  · ognuno segna, modifica e annulla le proprie assenze; l'admin può segnarle anche per gli altri
--    e modifica solo quelle che ha segnato lui (non quelle scritte dal collega);
--  · NIENTE SI CANCELLA: «Annulla» mette annullata = true, ogni modifica salva prima la versione
--    precedente in app_assenze_storico.
-- =====================================================================

create table if not exists public.app_assenze (
  id           text primary key,
  person       text not null,                                  -- persona assente (nome come in Mappa carichi)
  dal          date not null,
  al           date not null,
  tipo         text not null check (tipo in ('Ferie','Permesso','Trasferta','Formazione','Altro')),
  ore          numeric(4,1) not null default 8 check (ore > 0 and ore <= 24), -- ore di assenza in ogni giorno lavorativo (8 = giornata intera)
  nota         text not null default '',
  creato_da    text not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  annullata    boolean not null default false,
  annullata_at timestamptz,
  check (al >= dal and al - dal <= 366)
);
create index if not exists app_assenze_person_idx on public.app_assenze(person);
create index if not exists app_assenze_periodo_idx on public.app_assenze(dal, al);
alter table public.app_assenze enable row level security;
revoke all on public.app_assenze from anon, authenticated;

create table if not exists public.app_assenze_storico (
  sid        bigserial primary key,
  id         text not null,
  person     text not null,
  dal        date not null,
  al         date not null,
  tipo       text not null,
  ore        numeric(4,1) not null,
  nota       text not null,
  creato_da  text not null,
  annullata  boolean not null,
  azione     text not null,                                    -- 'modifica' o 'annulla'
  da_chi     text not null,
  salvata_at timestamptz not null default now()
);
create index if not exists app_assenze_storico_id_idx on public.app_assenze_storico(id);
alter table public.app_assenze_storico enable row level security;
revoke all on public.app_assenze_storico from anon, authenticated;

-- elenco delle assenze che toccano il periodo (from, to inclusi)
create or replace function public.app_assenze_list(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; d1 date; d2 date;
begin
  s := public._sess(p->>'token');
  d1 := coalesce((p->>'from')::date, current_date - 400);
  d2 := coalesce((p->>'to')::date, current_date + 400);
  if d2 - d1 > 1500 then d1 := d2 - 1500; end if;
  return jsonb_build_object('items', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'person', r.person, 'dal', to_char(r.dal, 'YYYY-MM-DD'), 'al', to_char(r.al, 'YYYY-MM-DD'),
      'tipo', r.tipo, 'ore', r.ore, 'creato_da', r.creato_da,
      'nota', case when s.role = 'admin' or r.person = s.name or r.creato_da = s.name then r.nota else '' end,
      'mia', (r.person = s.name or r.creato_da = s.name)
    ) order by r.dal, r.person), '[]'::jsonb)
    from public.app_assenze r
    where not r.annullata and r.al >= d1 and r.dal <= d2));
end $$;

-- nuova assenza o modifica di una propria assenza
create or replace function public.app_assenza_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; j jsonb := p->'item'; aid text; ex public.app_assenze; per text; d1 date; d2 date; o numeric;
begin
  s := public._sess(p->>'token');
  if s.role not in ('admin','guest') then raise exception 'NON_AUTORIZZATO'; end if;
  aid := left(btrim(coalesce(j->>'id','')), 64);
  if aid = '' then return jsonb_build_object('error', 'Assenza non valida.'); end if;
  -- persona: il collega solo sé stesso; l'admin anche un'altra persona della Mappa
  per := s.name;
  if s.role = 'admin' and coalesce(btrim(j->>'person'), '') <> '' then
    per := coalesce(public._canon(j->>'person'), '');
    if per = '' then return jsonb_build_object('error', 'Persona non trovata.'); end if;
  end if;
  begin d1 := (j->>'dal')::date; d2 := (j->>'al')::date; exception when others then return jsonb_build_object('error', 'Date non valide.'); end;
  if d1 is null or d2 is null then return jsonb_build_object('error', 'Scegli le date.'); end if;
  if d2 < d1 then return jsonb_build_object('error', 'La data «al» viene prima della data «dal».'); end if;
  if d2 - d1 > 366 then return jsonb_build_object('error', 'Al massimo un anno per volta.'); end if;
  if coalesce(j->>'tipo','') not in ('Ferie','Permesso','Trasferta','Formazione','Altro') then return jsonb_build_object('error', 'Scegli il tipo di assenza.'); end if;
  begin o := coalesce((j->>'ore')::numeric, 8); exception when others then o := 8; end;
  o := greatest(0.5, least(24, round(o * 2) / 2));
  select * into ex from public.app_assenze where id = aid;
  if ex.id is not null then
    if ex.annullata then return jsonb_build_object('error', 'Assenza annullata: inseriscine una nuova.'); end if;
    -- modifica: solo chi l'ha scritta o la persona stessa (l'admin non cambia quelle scritte dal collega)
    if not (ex.creato_da = s.name or (ex.person = s.name and s.role <> 'admin')) then raise exception 'NON_AUTORIZZATO'; end if;
    if s.role <> 'admin' then per := ex.person; end if;
    insert into public.app_assenze_storico(id, person, dal, al, tipo, ore, nota, creato_da, annullata, azione, da_chi)
    values (ex.id, ex.person, ex.dal, ex.al, ex.tipo, ex.ore, ex.nota, ex.creato_da, ex.annullata, 'modifica', s.name);
    update public.app_assenze set person = per, dal = d1, al = d2, tipo = j->>'tipo', ore = o,
      nota = left(btrim(coalesce(j->>'nota','')), 500), updated_at = now() where id = aid;
  else
    insert into public.app_assenze(id, person, dal, al, tipo, ore, nota, creato_da)
    values (aid, per, d1, d2, j->>'tipo', o, left(btrim(coalesce(j->>'nota','')), 500), s.name);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- «Annulla»: la riga resta (annullata = true) e finisce anche nello storico
create or replace function public.app_assenza_annulla(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; ex public.app_assenze;
begin
  s := public._sess(p->>'token');
  if s.role not in ('admin','guest') then raise exception 'NON_AUTORIZZATO'; end if;
  select * into ex from public.app_assenze where id = p->>'id' and not annullata;
  if ex.id is null then return jsonb_build_object('ok', true); end if;
  if not (ex.creato_da = s.name or (ex.person = s.name and s.role <> 'admin')) then raise exception 'NON_AUTORIZZATO'; end if;
  insert into public.app_assenze_storico(id, person, dal, al, tipo, ore, nota, creato_da, annullata, azione, da_chi)
  values (ex.id, ex.person, ex.dal, ex.al, ex.tipo, ex.ore, ex.nota, ex.creato_da, ex.annullata, 'annulla', s.name);
  update public.app_assenze set annullata = true, annullata_at = now(), updated_at = now() where id = ex.id;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.app_assenze_list(jsonb), public.app_assenza_save(jsonb), public.app_assenza_annulla(jsonb) from public;
grant execute on function public.app_assenze_list(jsonb), public.app_assenza_save(jsonb), public.app_assenza_annulla(jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Controllo finale: deve dire «SQL 12 assenze: fatto»
-- ---------------------------------------------------------------------
select case when to_regclass('public.app_assenze') is not null
             and to_regclass('public.app_assenze_storico') is not null
             and to_regprocedure('public.app_assenze_list(jsonb)') is not null
             and to_regprocedure('public.app_assenza_save(jsonb)') is not null
             and to_regprocedure('public.app_assenza_annulla(jsonb)') is not null
            then 'SQL 12 assenze: fatto' else 'SQL 12 assenze: MANCA QUALCOSA' end as controllo;
