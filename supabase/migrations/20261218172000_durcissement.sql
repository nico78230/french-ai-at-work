-- Durcissement suite aux alertes du conseiller de sécurité Supabase (18/12/2026)
-- 1. est_publiee() n'a pas à être appelable via l'API : déplacée dans un schéma non exposé.
create schema if not exists prive;
revoke all on schema prive from public;
grant usage on schema prive to anon, authenticated, service_role;

alter function public.est_publiee(uuid) set schema prive;
alter function prive.est_publiee(uuid) set search_path = '';

-- 2. Fonction utilitaire préexistante du projet, non destinée à l'API.
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
