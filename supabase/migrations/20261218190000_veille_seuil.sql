-- Seuil de la file de qualification abaissé de 50 à 40 après la première collecte (18/12/2026) :
-- deux entreprises pertinentes (N2F, BLYNT) étaient classées à 40.
create or replace view public.file_qualification with (security_invoker = true) as
select s.id, s.score_pertinence as score, s.date_publication, coalesce(src.nom, s.media) as media,
  s.titre, s.extrait, s.mots_cles, s.url
from public.signal_veille s left join public.source_veille src on src.id = s.source_id
where s.decision is null and s.score_pertinence >= 40
order by s.score_pertinence desc, s.date_publication desc nulls last;
