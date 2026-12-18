-- Référentiels : taxonomie (note de cadrage du 18/12/2026) et distinctions reconnues

insert into public.taxo_fonction (code, libelle_fr, libelle_en, ordre) values
  ('direction',        'Direction générale et stratégie',     'Management and strategy',          1),
  ('finance',          'Finance, comptabilité et gestion',    'Finance and accounting',           2),
  ('rh',               'Ressources humaines et recrutement',  'HR and recruitment',               3),
  ('marketing',        'Marketing et communication',          'Marketing and communications',     4),
  ('ventes',           'Ventes et relation client',           'Sales and CRM',                    5),
  ('service_client',   'Service client et support',           'Customer service and support',     6),
  ('juridique',        'Juridique et conformité',             'Legal and compliance',             7),
  ('achats',           'Achats',                              'Procurement',                      8),
  ('logistique',       'Logistique et supply chain',          'Logistics and supply chain',       9),
  ('production',       'Production et maintenance',           'Operations and maintenance',      10),
  ('it',               'IT, cybersécurité et données',        'IT, cybersecurity and data',      11),
  ('productivite',     'Productivité et bureautique',         'Productivity and office tools',   12);

insert into public.taxo_secteur (code, libelle_fr, libelle_en, ordre) values
  ('commerce',         'Commerce de détail',                  'Retail',                           1),
  ('hcr',              'Hôtellerie-restauration',             'Hospitality and food service',     2),
  ('industrie',        'Industrie',                           'Manufacturing',                    3),
  ('btp_immobilier',   'BTP et immobilier',                   'Construction and real estate',     4),
  ('transport',        'Transport et logistique',             'Transport and logistics',          5),
  ('sante',            'Santé et médico-social',              'Healthcare and social care',       6),
  ('finance_assurance','Services financiers et assurance',    'Financial services and insurance', 7),
  ('professions_reglementees', 'Professions réglementées (expertise comptable, avocats, notaires)',
                                                              'Regulated professions (accountants, lawyers, notaries)', 8),
  ('agri_agro',        'Agriculture et agroalimentaire',      'Agriculture and food',             9),
  ('energie_env',      'Énergie et environnement',            'Energy and environment',          10),
  ('tous',             'Tous secteurs',                       'All sectors',                     11);

insert into public.taxo_taille_cible (code, libelle_fr, libelle_en, ordre) values
  ('independant',      'Commerçants et indépendants',         'Shopkeepers and sole traders',     1),
  ('tpe',              'TPE (moins de 10 salariés)',          'Micro-businesses (under 10 staff)', 2),
  ('pme',              'PME (10 à 249 salariés)',             'SMEs (10 to 249 staff)',           3),
  ('eti',              'ETI (250 à 4 999 salariés)',          'Mid-caps (250 to 4,999 staff)',    4);

insert into public.taxo_type_ia (code, libelle_fr, libelle_en, ordre) values
  ('assistant',        'Assistant ou agent conversationnel',  'Assistant or conversational agent', 1),
  ('documentaire',     'Analyse documentaire',                'Document analysis',                2),
  ('prediction',       'Prédiction et optimisation',          'Prediction and optimisation',      3),
  ('vision',           'Vision par ordinateur',               'Computer vision',                  4),
  ('generation',       'Génération de contenus',              'Content generation',               5),
  ('automatisation',   'Automatisation de processus',         'Process automation',               6);

-- Premier socle du référentiel des distinctions (à compléter au fil de l'eau).
-- Les URL des listes officielles seront renseignées après vérification de chaque page.
insert into public.referentiel_distinction (code, nom, nom_en, organisme, categorie, url_liste_officielle) values
  ('secnumcloud',   'Qualification SecNumCloud',          'SecNumCloud qualification',     'ANSSI',  'qualification', null),
  ('iso27001',      'Certification ISO/IEC 27001',        'ISO/IEC 27001 certification',  'Organisme certificateur accrédité', 'certification', null),
  ('hds',           'Certification Hébergeur de données de santé (HDS)', 'Health data hosting (HDS) certification', 'Agence du numérique en santé', 'certification', null),
  ('soc2',          'Rapport SOC 2',                       'SOC 2 report',                 'AICPA (auditeur indépendant)', 'certification', null),
  ('ft2030',        'Lauréat French Tech 2030',            'French Tech 2030 laureate',    'Mission French Tech, SGPI',     'programme_public', null),
  ('next40',        'French Tech Next40',                  'French Tech Next40',           'Mission French Tech',           'programme_public', null),
  ('ft120',         'French Tech 120',                     'French Tech 120',              'Mission French Tech',           'programme_public', null),
  ('ftnova',        'French Tech Nova',                    'French Tech Nova',             'Bpifrance',                     'programme_public', null),
  ('fttremplin',    'French Tech Tremplin',                'French Tech Tremplin',         'Bpifrance',                     'programme_public', null),
  ('inov',          'Lauréat i-Nov',                       'i-Nov laureate',               'Bpifrance, France 2030',        'programme_public', null),
  ('bcorp',         'Certification B Corp',                'B Corp certification',         'B Lab',                         'label', null),
  ('ecovadis',      'Évaluation EcoVadis',                 'EcoVadis rating',              'EcoVadis',                      'label', null),
  ('jei',           'Jeune entreprise innovante (JEI)',    'Young innovative company (JEI)', 'Administration fiscale',      'label', null);
