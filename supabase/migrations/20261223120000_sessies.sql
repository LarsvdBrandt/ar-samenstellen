-- AR Samenstellen: sessies, live meekijken en AR-bestanden.
--
-- Wie mag wat:
--   - De samensteller (ingelogd, rol `authenticated`) ziet en bewerkt alleen zijn eigen sessies, en
--     alleen via de functies hieronder (geen losse UPDATE of DELETE op de tabel).
--   - De klant (niet ingelogd, rol `anon`) heeft alleen de link met het token. Daarmee kan hij:
--       * de actuele staat ophalen (klant_sessie),
--       * laten weten dat hij meekijkt (klant_aanwezig: zet alleen een tijdstip, geen gegevens van de klant),
--       * meeluisteren op het Realtime-kanaal van zijn sessie.
--     Schrijven kan hij nergens: niet in de tabel (geen rechten), niet op het kanaal (er is voor
--     niemand een INSERT-policy op realtime.messages; berichten komen uit de database), niet in
--     Storage (geen policy voor `anon`).
--   - Na het sluiten van een sessie geeft klant_sessie niets meer terug, weigert het kanaal nieuwe
--     luisteraars en ruimt de app de AR-bestanden op.
--
-- Er staan geen persoonsgegevens van de klant in: een sessie heeft geen naam- of adresveld.

create extension if not exists pgcrypto with schema extensions;

create table public.sessies (
  id uuid primary key default gen_random_uuid(),
  eigenaar uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- De klantlink: 192 willekeurige bits (48 hex-tekens), niet te raden.
  token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  -- De map van deze sessie in de bucket `ar` (128 bits): de AR-apps halen de bestanden zelf op via
  -- een openbare https-URL, dus het pad is het geheim.
  opslag text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  -- Actief product, samenstelling per product, focus en viewerstand (zie src/sessie/staat.ts).
  staat jsonb not null check (jsonb_typeof(staat) = 'object' and pg_column_size(staat) < 64000),
  -- Loopt op bij elke wijziging; de ontvanger negeert oudere versies.
  versie bigint not null default 1 check (versie >= 1),
  -- De hashes (zie src/ar/hash.ts) waarvoor GLB en USDZ in Storage staan.
  ar_hashes text[] not null default '{}',
  gemaakt_op timestamptz not null default now(),
  gewijzigd_op timestamptz not null default now(),
  gesloten_op timestamptz,
  -- Wanneer de AR-bestanden van een gesloten sessie zijn verwijderd (anders nog eens proberen).
  ar_opgeruimd_op timestamptz,
  -- Laatste levensteken van de klant (alleen het tijdstip).
  klant_gezien_op timestamptz
);

create index sessies_eigenaar on public.sessies (eigenaar, gemaakt_op desc);

alter table public.sessies enable row level security;
alter table public.sessies force row level security;

revoke all on public.sessies from anon, authenticated;
-- De samensteller leest zijn eigen sessies en maakt er een aan met alleen de begintoestand; token,
-- opslagmap en eigenaar kiest de database.
grant select on public.sessies to authenticated;
grant insert (staat) on public.sessies to authenticated;

create policy "samensteller leest eigen sessies" on public.sessies for select to authenticated using (eigenaar = (select auth.uid()));
create policy "samensteller maakt eigen sessies" on public.sessies for insert to authenticated with check (eigenaar = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------
-- Samensteller
-- ---------------------------------------------------------------------------------------------

-- Bewaart een nieuwere staat. Geeft de versie terug die nu in de database staat: is die hoger dan
-- wat de aanroeper stuurde, dan was hij te laat (een ander tabblad) en is er niets veranderd.
create function public.sessie_bijwerken(p_id uuid, p_staat jsonb, p_versie bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_versie bigint;
begin
  update public.sessies
     set staat = p_staat, versie = p_versie, gewijzigd_op = now()
   where id = p_id and eigenaar = auth.uid() and gesloten_op is null and versie < p_versie;
  select versie into v_versie from public.sessies where id = p_id and eigenaar = auth.uid() and gesloten_op is null;
  if v_versie is null then
    raise exception 'Sessie niet gevonden of gesloten' using errcode = 'P0002';
  end if;
  return v_versie;
end $$;

-- De AR-bestanden voor deze hash staan in Storage: de klant mag de AR-knop gebruiken.
create function public.sessie_ar_gereed(p_id uuid, p_hash text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_hash !~ '^[0-9a-f]{32,64}$' then
    raise exception 'Ongeldige hash' using errcode = '22023';
  end if;
  update public.sessies
     -- hooguit de laatste 40: genoeg om terug te bladeren, en de rij blijft klein
     set ar_hashes = (select coalesce(array_agg(h), '{}') from (select h from unnest(array_remove(ar_hashes, p_hash) || p_hash) with ordinality as t (h, n) order by n desc limit 40) x)
   where id = p_id and eigenaar = auth.uid() and gesloten_op is null;
  if not found then
    raise exception 'Sessie niet gevonden of gesloten' using errcode = 'P0002';
  end if;
end $$;

-- Sluit de sessie: de link werkt niet meer. De bestanden verwijdert de app daarna via de Storage-API.
create function public.sessie_sluiten(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.sessies set gesloten_op = coalesce(gesloten_op, now()), ar_hashes = '{}' where id = p_id and eigenaar = auth.uid();
  if not found then
    raise exception 'Sessie niet gevonden' using errcode = 'P0002';
  end if;
end $$;

create function public.sessie_ar_opgeruimd(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.sessies set ar_opgeruimd_op = now() where id = p_id and eigenaar = auth.uid() and gesloten_op is not null;
$$;

-- Verwijdert een gesloten sessie waarvan de bestanden al weg zijn.
create function public.sessie_verwijderen(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.sessies where id = p_id and eigenaar = auth.uid() and gesloten_op is not null and ar_opgeruimd_op is not null;
  if not found then
    raise exception 'Alleen een gesloten, opgeruimde sessie kan weg' using errcode = 'P0002';
  end if;
end $$;

-- Kijkt de klant mee? Seconden sinds zijn laatste levensteken, gemeten door de database (geen
-- last van klokken die verschillen); null als hij er nog niet was.
create function public.sessie_klant_gezien(p_id uuid) returns double precision
language sql stable security definer set search_path = '' as $$
  select extract(epoch from (now() - klant_gezien_op))::double precision from public.sessies where id = p_id and eigenaar = auth.uid();
$$;

-- ---------------------------------------------------------------------------------------------
-- Klant (zonder account, met alleen het token uit de link)
-- ---------------------------------------------------------------------------------------------

-- De actuele staat van een open sessie. Onbekend token of gesloten sessie: geen rij (voor de klant
-- hetzelfde: de link werkt niet).
create function public.klant_sessie(p_token text) returns table (staat jsonb, versie bigint, opslag text, ar_hashes text[])
language sql stable security definer set search_path = '' as $$
  select s.staat, s.versie, s.opslag, s.ar_hashes from public.sessies s where s.token = p_token and s.gesloten_op is null and char_length(p_token) >= 32;
$$;

-- Levensteken van de klant: zet alleen het tijdstip. Geeft de versie terug die nu geldt (zo merkt de
-- klant ook zonder Realtime dat hij achterloopt), of null als de sessie gesloten is of niet bestaat.
create function public.klant_aanwezig(p_token text) returns bigint
language sql security definer set search_path = '' as $$
  update public.sessies set klant_gezien_op = now() where token = p_token and gesloten_op is null and char_length(p_token) >= 32 returning versie;
$$;

revoke all on function public.sessie_bijwerken(uuid, jsonb, bigint), public.sessie_ar_gereed(uuid, text), public.sessie_sluiten(uuid), public.sessie_ar_opgeruimd(uuid), public.sessie_verwijderen(uuid), public.sessie_klant_gezien(uuid), public.klant_sessie(text), public.klant_aanwezig(text) from public, anon, authenticated;
grant execute on function public.sessie_bijwerken(uuid, jsonb, bigint), public.sessie_ar_gereed(uuid, text), public.sessie_sluiten(uuid), public.sessie_ar_opgeruimd(uuid), public.sessie_verwijderen(uuid), public.sessie_klant_gezien(uuid) to authenticated;
grant execute on function public.klant_sessie(text), public.klant_aanwezig(text) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Realtime: de database stuurt, niemand anders
-- ---------------------------------------------------------------------------------------------

-- Elke wijziging van de staat gaat vanuit de database naar het besloten kanaal van de sessie.
-- De samensteller schrijft dus alleen naar de database: wat de klant live ziet en wat hij later
-- ophaalt komt uit dezelfde rij, en er is geen client die op het kanaal hoeft te mogen zenden.
create function public.sessie_uitzenden() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_kanaal text := 'klant:' || new.token;
begin
  if new.gesloten_op is not null and old.gesloten_op is null then
    perform realtime.send(jsonb_build_object('gesloten', true), 'gesloten', v_kanaal, true);
  elsif new.gesloten_op is null then
    if new.versie is distinct from old.versie then
      perform realtime.send(jsonb_build_object('versie', new.versie, 'staat', new.staat), 'staat', v_kanaal, true);
    end if;
    if new.ar_hashes is distinct from old.ar_hashes then
      perform realtime.send(jsonb_build_object('ar_hashes', to_jsonb(new.ar_hashes)), 'ar', v_kanaal, true);
    end if;
  end if;
  return null;
end $$;

create trigger sessies_uitzenden after update on public.sessies for each row execute function public.sessie_uitzenden();

-- Hoort dit kanaal bij een open sessie? (De klant kent het kanaal alleen via zijn token.)
create function public.kanaal_open(p_kanaal text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sessies s where 'klant:' || s.token = p_kanaal and s.gesloten_op is null);
$$;
revoke all on function public.kanaal_open(text) from public;
grant execute on function public.kanaal_open(text) to anon, authenticated;

-- Luisteren mag op het kanaal van een open sessie. Er is bewust geen INSERT-policy: geen enkele
-- client (ook de samensteller niet) kan een bericht op een kanaal zetten of aanwezigheid melden.
create policy "meeluisteren op het kanaal van een open sessie" on realtime.messages for select to anon, authenticated
  using (realtime.messages.extension = 'broadcast' and public.kanaal_open((select realtime.topic())));

-- ---------------------------------------------------------------------------------------------
-- Storage: de AR-bestanden
-- ---------------------------------------------------------------------------------------------

-- Openbaar leesbaar via de URL (Scene Viewer en AR Quick Look halen het bestand zelf op, zonder
-- inloggegevens); zonder de opslagmap van de sessie is er geen pad te raden en er is geen lijst.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ar', 'ar', true, 26214400, array['model/gltf-binary', 'model/vnd.usdz+zip'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Is de eerste map van dit pad de opslagmap van een sessie van de ingelogde samensteller?
create function public.eigen_opslag(p_pad text, p_open boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.sessies s
     where s.opslag = split_part(p_pad, '/', 1) and s.eigenaar = auth.uid() and (not p_open or s.gesloten_op is null)
  );
$$;
revoke all on function public.eigen_opslag(text, boolean) from public, anon;
grant execute on function public.eigen_opslag(text, boolean) to authenticated;

-- Schrijven: alleen de samensteller, alleen in de map van een eigen, open sessie.
create policy "ar: samensteller schrijft in eigen open sessie" on storage.objects for insert to authenticated
  with check (bucket_id = 'ar' and public.eigen_opslag(name, true));
create policy "ar: samensteller vervangt in eigen open sessie" on storage.objects for update to authenticated
  using (bucket_id = 'ar' and public.eigen_opslag(name, true)) with check (bucket_id = 'ar' and public.eigen_opslag(name, true));
-- Lezen (lijst) en verwijderen: ook na het sluiten, om op te ruimen.
create policy "ar: samensteller ziet eigen bestanden" on storage.objects for select to authenticated
  using (bucket_id = 'ar' and public.eigen_opslag(name, false));
create policy "ar: samensteller verwijdert eigen bestanden" on storage.objects for delete to authenticated
  using (bucket_id = 'ar' and public.eigen_opslag(name, false));
