-- Pilotage des vérifications depuis la base (et donc depuis Claude via le connecteur Supabase).
-- La fonction Edge « verifier-entreprise » est appelée par pg_net avec un jeton tiré au hasard
-- et conservé dans le coffre (Supabase Vault). Aucun secret n'est écrit dans le dépôt.

create extension if not exists pg_net with schema extensions;

-- Jeton partagé, généré une seule fois
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'faw_jeton_fonctions') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'faw_jeton_fonctions',
      'Jeton d''appel des fonctions Edge French AI at Work');
  end if;
end $$;

-- Vérifie le jeton présenté à la fonction Edge (réservé à service_role)
create or replace function public.jeton_valide(jeton text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'faw_jeton_fonctions' and decrypted_secret = jeton and length(jeton) = 64
  )
$$;
revoke execute on function public.jeton_valide(text) from public, anon, authenticated;
grant execute on function public.jeton_valide(text) to service_role;

grant execute on function public.tranche_ca(bigint) to service_role;

-- Lance un appel asynchrone à la fonction Edge ; renvoie l'identifiant de requête pg_net.
-- Le résultat se lit ensuite dans net._http_response (colonne content).
create or replace function public.appeler_verification(corps jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  jeton text;
  req_id bigint;
begin
  select decrypted_secret into jeton from vault.decrypted_secrets where name = 'faw_jeton_fonctions';
  select net.http_post(
    url := 'https://jhqmuppkmmnekgaclttq.supabase.co/functions/v1/verifier-entreprise',
    body := corps,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-faw-jeton', jeton),
    timeout_milliseconds := 150000
  ) into req_id;
  return req_id;
end $$;
revoke execute on function public.appeler_verification(jsonb) from public, anon, authenticated;
