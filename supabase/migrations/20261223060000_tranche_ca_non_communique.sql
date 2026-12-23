-- Un chiffre d'affaires à 0 dans la source signifie « non communiqué », pas « moins de 1 M€ »
create or replace function public.tranche_ca(montant bigint)
returns text language sql immutable set search_path = '' as $$
  select case
    when montant is null or montant <= 0 then null
    when montant < 1000000 then 'moins_1m'
    when montant < 5000000 then '1m_5m'
    when montant < 20000000 then '5m_20m'
    when montant < 50000000 then '20m_50m'
    when montant < 250000000 then '50m_250m'
    else 'plus_250m'
  end
$$;

-- Reprise des fiches dont la tranche venait d'un montant nul
update public.entreprise e
set tranche_ca = null
where e.tranche_ca = 'moins_1m'
  and exists (
    select 1 from public.finances f
    where f.entreprise_id = e.id and f.exercice = e.exercice_ca and f.chiffre_affaires = 0
  );
