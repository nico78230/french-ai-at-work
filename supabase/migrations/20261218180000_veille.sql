-- Lot 2 : veille d'actualité (flux RSS propres au projet) et file de qualification.
-- Principes :
--  * Une source n'est collectée que si elle est active, et elle ne peut être activée qu'après validation humaine.
--  * On ne conserve d'un article que le lien, le titre, le média, la date et un extrait de 500 caractères au plus.
--  * Seuls les articles qui mentionnent l'IA sont enregistrés ; le score trie, il ne qualifie pas.
--  * La qualification et la rédaction sont faites par Claude, puis chaque fiche est validée par un humain.

-- ---------------------------------------------------------------------------
-- Sources de veille
-- ---------------------------------------------------------------------------
create table public.source_veille (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  nom text not null,
  url_flux text not null unique check (url_flux ~ '^https://'),
  site_web text,
  langue char(2) not null default 'fr' check (langue in ('fr', 'en')),
  categorie text not null check (categorie in ('startups', 'tech', 'ia', 'metier', 'regional', 'institutionnel')),
  active boolean not null default false,
  valide_par text,
  valide_le timestamptz,
  derniere_collecte timestamptz,
  dernier_statut text,
  dernier_nb_articles integer,
  erreurs_consecutives smallint not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  constraint activation_validee check (not active or (valide_par is not null and valide_le is not null))
);
comment on table public.source_veille is 'Flux RSS/Atom de la veille. Activation subordonnée à une validation humaine.';

-- ---------------------------------------------------------------------------
-- Compléments de la table signal_veille (créée au lot 1)
-- ---------------------------------------------------------------------------
alter table public.signal_veille
  add column source_id uuid references public.source_veille (id) on delete set null,
  add column langue char(2),
  add column mots_cles text[],
  -- Décision de qualification : retenu (une entreprise du périmètre est citée), rejete, doublon
  add column decision text check (decision in ('retenu', 'rejete', 'doublon')),
  -- Entreprises citées repérées à la qualification : [{"nom": "...", "siren": "...", "role": "..."}]
  add column entreprises_citees jsonb,
  add column qualifie_par text,
  add column qualifie_le timestamptz;
create index signal_veille_source_idx on public.signal_veille (source_id);
create index signal_veille_file_idx on public.signal_veille (score_pertinence desc, date_publication desc)
  where decision is null;

-- La décision vaut traitement.
create or replace function public.signal_decision()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.decision is distinct from old.decision then
    new.traite := new.decision is not null;
    new.qualifie_le := case when new.decision is null then null else now() end;
  end if;
  return new;
end $$;
create trigger signal_veille_decision before update of decision on public.signal_veille
  for each row execute function public.signal_decision();
revoke execute on function public.signal_decision() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Sécurité
-- ---------------------------------------------------------------------------
alter table public.source_veille enable row level security;
revoke all on public.source_veille from anon, authenticated;
grant select, insert, update, delete on public.source_veille to service_role;
-- Les colonnes ajoutées à signal_veille ne sont pas lisibles par le public (droits par colonne du lot 1).

-- File de qualification (réservée au pilotage ; invisible du public)
create view public.file_qualification with (security_invoker = true) as
select s.id, s.score_pertinence as score, s.date_publication, coalesce(src.nom, s.media) as media,
  s.titre, s.extrait, s.mots_cles, s.url
from public.signal_veille s left join public.source_veille src on src.id = s.source_id
where s.decision is null and s.score_pertinence >= 50
order by s.score_pertinence desc, s.date_publication desc nulls last;
revoke all on public.file_qualification from anon, authenticated;
grant select on public.file_qualification to service_role;

-- ---------------------------------------------------------------------------
-- Pilotage : appel de la fonction Edge « collecter-veille » (même jeton que verifier-entreprise)
-- ---------------------------------------------------------------------------
create or replace function public.appeler_veille(corps jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  jeton text;
  req_id bigint;
begin
  select decrypted_secret into jeton from vault.decrypted_secrets where name = 'faw_jeton_fonctions';
  select net.http_post(
    url := 'https://jhqmuppkmmnekgaclttq.supabase.co/functions/v1/collecter-veille',
    body := corps,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-faw-jeton', jeton),
    timeout_milliseconds := 150000
  ) into req_id;
  return req_id;
end $$;
revoke execute on function public.appeler_veille(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Collecte quotidienne à 6 h UTC (7 h à Paris en hiver). Sans source active, l'appel ne collecte rien.
-- ---------------------------------------------------------------------------
create extension if not exists pg_cron;
select cron.schedule('faw-collecte-veille', '0 6 * * *', $$select public.appeler_veille('{"action":"collecter"}')$$);
