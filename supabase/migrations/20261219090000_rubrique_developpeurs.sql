-- Rubrique « Briques IA pour développeurs » (décision de Nicolas, 19/12/2026) :
-- modèles et API d'IA intégrables par les équipes techniques des PME et ETI.
insert into public.taxo_fonction (code, libelle_fr, libelle_en, ordre) values
  ('developpeurs', 'Briques IA pour développeurs', 'AI building blocks for developers', 13)
on conflict (code) do nothing;
