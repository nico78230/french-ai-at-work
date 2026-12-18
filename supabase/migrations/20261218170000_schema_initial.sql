-- French AI at Work : schéma initial (lot 1, socle de données)
-- Principes :
--  * RLS activée sur toutes les tables ; aucune table exposée par défaut à l'API.
--  * Seule lecture publique (rôle anon) : fiches au statut « publiee » et référentiels.
--  * Les annonces BODACC, l'historique des contrôles et les comptes détaillés ne sont jamais publics.
--  * Toute fiche publiée a été validée par un humain (contrainte en base).

-- ---------------------------------------------------------------------------
-- Types énumérés
-- ---------------------------------------------------------------------------
create type public.statut_fiche as enum
  ('detectee', 'qualifiee', 'verifiee', 'redigee', 'en_revue', 'publiee', 'suspendue', 'archivee');
create type public.feu as enum ('vert', 'orange', 'rouge');
create type public.niveau_preuve as enum ('verifiee', 'declaree');
create type public.type_controle as enum
  ('existence', 'procedures', 'sante_financiere', 'references', 'distinctions', 'inpi');
create type public.categorie_distinction as enum
  ('qualification', 'certification', 'programme_public', 'label', 'prix');
create type public.tarification as enum ('publique', 'sur_devis', 'freemium', 'non_communiquee');

-- ---------------------------------------------------------------------------
-- Fonctions utilitaires
-- ---------------------------------------------------------------------------
create or replace function public.maj_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Tranche de chiffre d'affaires affichée (le montant exact n'est pas publié)
create or replace function public.tranche_ca(montant bigint)
returns text language sql immutable set search_path = '' as $$
  select case
    when montant is null then null
    when montant < 1000000 then 'moins_1m'
    when montant < 5000000 then '1m_5m'
    when montant < 20000000 then '5m_20m'
    when montant < 50000000 then '20m_50m'
    when montant < 250000000 then '50m_250m'
    else 'plus_250m'
  end
$$;

-- ---------------------------------------------------------------------------
-- Taxonomie (listes fermées, bilingues)
-- ---------------------------------------------------------------------------
create table public.taxo_fonction (
  code text primary key,
  libelle_fr text not null,
  libelle_en text not null,
  ordre smallint not null
);
create table public.taxo_secteur (like public.taxo_fonction including all);
create table public.taxo_taille_cible (like public.taxo_fonction including all);
create table public.taxo_type_ia (like public.taxo_fonction including all);

-- ---------------------------------------------------------------------------
-- Entreprise (identité juridique + cycle de vie éditorial)
-- ---------------------------------------------------------------------------
create table public.entreprise (
  id uuid primary key default gen_random_uuid(),
  siren char(9) not null unique check (siren ~ '^[0-9]{9}$'),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  denomination text,                 -- raison sociale (registre)
  nom_commercial text not null,      -- nom affiché
  nature_juridique text,
  siege_siret char(14),
  siege_commune text,
  siege_code_postal text,
  siege_departement text,
  siege_region text,
  code_naf text,
  libelle_naf text,
  date_creation date,
  tranche_effectif text,
  annee_effectif smallint,
  categorie_entreprise text,         -- PME / ETI / GE (Insee)
  etat_administratif char(1),        -- A actif, C cessé
  site_web text,
  logo_url text,
  -- Synthèse publique des contrôles
  feu_global public.feu,
  derniere_verification timestamptz,
  comptes_publies boolean,
  tranche_ca text,
  exercice_ca smallint,
  -- Cycle de vie éditorial (non public)
  statut public.statut_fiche not null default 'detectee',
  statut_motif text,
  statut_maj timestamptz not null default now(),
  valide_par text,
  valide_le timestamptz,
  notes_internes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Validation humaine systématique avant publication (décision du 18/12/2026)
  constraint publication_validee check (statut <> 'publiee' or (valide_par is not null and valide_le is not null)),
  constraint publication_pas_rouge check (statut <> 'publiee' or feu_global is distinct from 'rouge')
);
comment on table public.entreprise is 'Entreprise référencée : identité juridique (SIRENE), synthèse des contrôles et statut éditorial.';
create index entreprise_statut_idx on public.entreprise (statut);
create trigger entreprise_updated_at before update on public.entreprise
  for each row execute function public.maj_updated_at();

-- Journal des changements de statut
create table public.historique_statut (
  id bigint generated always as identity primary key,
  entreprise_id uuid not null references public.entreprise (id) on delete cascade,
  ancien_statut public.statut_fiche,
  nouveau_statut public.statut_fiche not null,
  motif text,
  auteur text not null default current_user,
  date_changement timestamptz not null default now()
);
create index historique_statut_entreprise_idx on public.historique_statut (entreprise_id);

create or replace function public.journaliser_statut()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.statut is distinct from old.statut then
    new.statut_maj := now();
    insert into public.historique_statut (entreprise_id, ancien_statut, nouveau_statut, motif, auteur)
    values (new.id, case when tg_op = 'UPDATE' then old.statut end, new.statut, new.statut_motif,
            coalesce(new.valide_par, current_user));
  end if;
  return new;
end $$;
-- AFTER pour l'insertion (clé étrangère), BEFORE pour la mise à jour (statut_maj)
create trigger entreprise_statut_ins after insert on public.entreprise
  for each row execute function public.journaliser_statut();
create trigger entreprise_statut_upd before update of statut on public.entreprise
  for each row execute function public.journaliser_statut();

-- ---------------------------------------------------------------------------
-- Solution (une entreprise peut en proposer plusieurs)
-- ---------------------------------------------------------------------------
create table public.solution (
  id uuid primary key default gen_random_uuid(),
  entreprise_id uuid not null references public.entreprise (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  nom text not null,
  accroche_fr text,
  accroche_en text,
  description_fr text,
  description_en text,
  benefices_fr text[],
  benefices_en text[],
  mode_deploiement text[] check (mode_deploiement <@ array['saas', 'sur_site', 'cloud_prive', 'api', 'application_mobile']),
  tarification public.tarification not null default 'non_communiquee',
  url text,
  score_ia smallint check (score_ia between 0 and 100),       -- « IA au cœur de l'offre »
  score_b2b smallint check (score_b2b between 0 and 100),
  score_pme smallint check (score_pme between 0 and 100),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (entreprise_id, slug)
);
create index solution_entreprise_idx on public.solution (entreprise_id);
create trigger solution_updated_at before update on public.solution
  for each row execute function public.maj_updated_at();

create table public.solution_fonction (
  solution_id uuid references public.solution (id) on delete cascade,
  code text references public.taxo_fonction (code),
  primary key (solution_id, code)
);
create table public.solution_secteur (
  solution_id uuid references public.solution (id) on delete cascade,
  code text references public.taxo_secteur (code),
  primary key (solution_id, code)
);
create table public.solution_taille_cible (
  solution_id uuid references public.solution (id) on delete cascade,
  code text references public.taxo_taille_cible (code),
  primary key (solution_id, code)
);
create table public.solution_type_ia (
  solution_id uuid references public.solution (id) on delete cascade,
  code text references public.taxo_type_ia (code),
  primary key (solution_id, code)
);
create index solution_fonction_code_idx on public.solution_fonction (code);
create index solution_secteur_code_idx on public.solution_secteur (code);
create index solution_taille_cible_code_idx on public.solution_taille_cible (code);
create index solution_type_ia_code_idx on public.solution_type_ia (code);

-- ---------------------------------------------------------------------------
-- Preuves : références clients et distinctions
-- ---------------------------------------------------------------------------
create table public.reference_client (
  id uuid primary key default gen_random_uuid(),
  entreprise_id uuid not null references public.entreprise (id) on delete cascade,
  solution_id uuid references public.solution (id) on delete set null,
  nom_client text not null,
  siren_client char(9) check (siren_client ~ '^[0-9]{9}$'),
  type_preuve text not null check (type_preuve in ('cas_client', 'communique', 'site_entreprise', 'presse', 'autre')),
  niveau_preuve public.niveau_preuve not null default 'declaree',
  url_source text not null,
  date_capture date not null default current_date,
  publiable boolean not null default true,
  created_at timestamptz not null default now()
);
create index reference_client_entreprise_idx on public.reference_client (entreprise_id);
create index reference_client_solution_idx on public.reference_client (solution_id);

create table public.referentiel_distinction (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  nom text not null,
  nom_en text,
  organisme text not null,
  categorie public.categorie_distinction not null,
  url_liste_officielle text,
  description text,
  actif boolean not null default true
);

create table public.distinction (
  id uuid primary key default gen_random_uuid(),
  entreprise_id uuid not null references public.entreprise (id) on delete cascade,
  referentiel_id uuid not null references public.referentiel_distinction (id),
  annee smallint check (annee between 1990 and 2100),
  detail text,
  niveau_preuve public.niveau_preuve not null default 'declaree',
  url_preuve text,
  date_capture date not null default current_date,
  created_at timestamptz not null default now(),
  unique (entreprise_id, referentiel_id, annee)
);
create index distinction_referentiel_idx on public.distinction (referentiel_id);

-- ---------------------------------------------------------------------------
-- Contrôles et données de registre (jamais publics)
-- ---------------------------------------------------------------------------
create table public.verification (
  id bigint generated always as identity primary key,
  entreprise_id uuid not null references public.entreprise (id) on delete cascade,
  lot_id uuid not null,                       -- identifiant d'exécution
  date_verification timestamptz not null default now(),
  controle public.type_controle not null,
  resultat public.feu,                        -- null si contrôle non effectué
  detail text not null,
  donnees jsonb,
  source text not null,
  source_url text
);
create index verification_entreprise_idx on public.verification (entreprise_id, date_verification desc);

create table public.finances (
  id bigint generated always as identity primary key,
  entreprise_id uuid not null references public.entreprise (id) on delete cascade,
  exercice smallint not null,
  date_cloture date,
  chiffre_affaires bigint,
  resultat_net bigint,
  confidentiel boolean not null default false,
  source text not null,
  date_collecte timestamptz not null default now(),
  unique (entreprise_id, exercice)
);

create table public.bodacc_annonce (
  id bigint generated always as identity primary key,
  entreprise_id uuid not null references public.entreprise (id) on delete cascade,
  id_annonce text not null unique,            -- identifiant de l'annonce DILA
  date_parution date,
  famille text,                               -- ex. Procédures collectives, Radiations
  type_annonce text,
  nature_jugement text,                       -- sans données personnelles
  tribunal text,
  url_annonce text,
  date_collecte timestamptz not null default now()
);
create index bodacc_annonce_entreprise_idx on public.bodacc_annonce (entreprise_id, date_parution desc);
comment on table public.bodacc_annonce is 'Annonces BODACC utiles aux contrôles. Jamais affichées. Aucun nom de personne physique conservé.';

-- ---------------------------------------------------------------------------
-- Veille (lien seulement : titre, média, date, URL)
-- ---------------------------------------------------------------------------
create table public.signal_veille (
  id uuid primary key default gen_random_uuid(),
  url text not null unique,
  media text,
  date_publication timestamptz,
  titre text not null,
  extrait text check (char_length(extrait) <= 500),
  score_pertinence smallint check (score_pertinence between 0 and 100),
  entreprise_id uuid references public.entreprise (id) on delete set null,
  traite boolean not null default false,
  motif_rejet text,
  date_collecte timestamptz not null default now()
);
create index signal_veille_entreprise_idx on public.signal_veille (entreprise_id);
create index signal_veille_a_traiter_idx on public.signal_veille (traite) where not traite;

-- ---------------------------------------------------------------------------
-- Sécurité : RLS partout, privilèges explicites
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'taxo_fonction','taxo_secteur','taxo_taille_cible','taxo_type_ia',
    'entreprise','historique_statut','solution','solution_fonction','solution_secteur',
    'solution_taille_cible','solution_type_ia','reference_client','referentiel_distinction',
    'distinction','verification','finances','bodacc_annonce','signal_veille']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
grant usage on all sequences in schema public to service_role;
revoke execute on function public.journaliser_statut() from public, anon, authenticated;
revoke execute on function public.maj_updated_at() from public, anon, authenticated;

-- Lecture publique : référentiels
grant select on public.taxo_fonction, public.taxo_secteur, public.taxo_taille_cible,
  public.taxo_type_ia, public.referentiel_distinction to anon, authenticated;
create policy lecture_publique on public.taxo_fonction for select to anon, authenticated using (true);
create policy lecture_publique on public.taxo_secteur for select to anon, authenticated using (true);
create policy lecture_publique on public.taxo_taille_cible for select to anon, authenticated using (true);
create policy lecture_publique on public.taxo_type_ia for select to anon, authenticated using (true);
create policy lecture_publique on public.referentiel_distinction for select to anon, authenticated using (actif);

-- Lecture publique : fiches publiées uniquement, colonnes publiques uniquement
grant select (id, siren, slug, denomination, nom_commercial, siege_commune, siege_code_postal,
  siege_departement, siege_region, code_naf, libelle_naf, date_creation, tranche_effectif,
  categorie_entreprise, site_web, logo_url, feu_global, derniere_verification, comptes_publies,
  tranche_ca, exercice_ca, statut, updated_at)
  on public.entreprise to anon, authenticated;
create policy fiches_publiees on public.entreprise for select to anon, authenticated
  using (statut = 'publiee');

create or replace function public.est_publiee(e uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.entreprise where id = e and statut = 'publiee')
$$;
revoke execute on function public.est_publiee(uuid) from public;
grant execute on function public.est_publiee(uuid) to anon, authenticated, service_role;

grant select (id, entreprise_id, slug, nom, accroche_fr, accroche_en, description_fr, description_en,
  benefices_fr, benefices_en, mode_deploiement, tarification, url, active, updated_at)
  on public.solution to anon, authenticated;
create policy solutions_publiees on public.solution for select to anon, authenticated
  using (active and public.est_publiee(entreprise_id));

grant select on public.solution_fonction, public.solution_secteur, public.solution_taille_cible,
  public.solution_type_ia to anon, authenticated;
create policy lecture_publique on public.solution_fonction for select to anon, authenticated
  using (exists (select 1 from public.solution s where s.id = solution_id));
create policy lecture_publique on public.solution_secteur for select to anon, authenticated
  using (exists (select 1 from public.solution s where s.id = solution_id));
create policy lecture_publique on public.solution_taille_cible for select to anon, authenticated
  using (exists (select 1 from public.solution s where s.id = solution_id));
create policy lecture_publique on public.solution_type_ia for select to anon, authenticated
  using (exists (select 1 from public.solution s where s.id = solution_id));

grant select (id, entreprise_id, solution_id, nom_client, type_preuve, niveau_preuve, url_source, date_capture)
  on public.reference_client to anon, authenticated;
create policy references_publiees on public.reference_client for select to anon, authenticated
  using (publiable and public.est_publiee(entreprise_id));

grant select (id, entreprise_id, referentiel_id, annee, detail, niveau_preuve, url_preuve, date_capture)
  on public.distinction to anon, authenticated;
create policy distinctions_publiees on public.distinction for select to anon, authenticated
  using (public.est_publiee(entreprise_id));

-- Lien vers les articles de veille d'une fiche publiée (titre, média, date, URL)
grant select (id, url, media, date_publication, titre, entreprise_id)
  on public.signal_veille to anon, authenticated;
create policy signaux_fiches_publiees on public.signal_veille for select to anon, authenticated
  using (entreprise_id is not null and public.est_publiee(entreprise_id));

-- verification, finances, bodacc_annonce, historique_statut : aucune politique => aucun accès API hors service_role.
