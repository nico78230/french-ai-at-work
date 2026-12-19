-- Lot 3 : reconstruction automatique du site statique (Cloudflare Workers).
-- L'URL du « deploy hook » Cloudflare est un secret : elle est conservée dans le coffre (Vault)
-- sous le nom « faw_cloudflare_deploy_hook », jamais dans le dépôt. Tant qu'elle n'est pas
-- enregistrée, les appels sont ignorés sans erreur.

-- Déclenche une construction du site ; renvoie l'identifiant de requête pg_net (null si non configuré).
create or replace function public.reconstruire_site()
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  hook text;
  req_id bigint;
begin
  select decrypted_secret into hook from vault.decrypted_secrets where name = 'faw_cloudflare_deploy_hook';
  if hook is null or hook !~ '^https://api\.cloudflare\.com/' then
    raise notice 'Reconstruction ignorée : secret faw_cloudflare_deploy_hook absent ou invalide';
    return null;
  end if;
  select net.http_post(url := hook, body := '{}'::jsonb, timeout_milliseconds := 30000) into req_id;
  return req_id;
end $$;
revoke execute on function public.reconstruire_site() from public, anon, authenticated;
grant execute on function public.reconstruire_site() to service_role;

-- Reconstruction dès qu'une fiche entre dans le statut « publiee » ou en sort.
create or replace function public.reconstruire_si_publication()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (old.statut = 'publiee') is distinct from (new.statut = 'publiee') then
    perform public.reconstruire_site();
  end if;
  return null;
end $$;
revoke execute on function public.reconstruire_si_publication() from public, anon, authenticated;
create trigger entreprise_reconstruction after update of statut on public.entreprise
  for each row execute function public.reconstruire_si_publication();

-- Reconstruction quotidienne (dates de vérification, corrections de fiches déjà publiées) : 5 h UTC.
select cron.schedule('faw-reconstruction-site', '0 5 * * *', $$select public.reconstruire_site()$$);
