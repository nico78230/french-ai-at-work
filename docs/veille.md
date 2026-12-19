# Veille et qualification (lot 2)

Chaîne : **flux RSS → `signal_veille` → qualification (Claude) → vérification (`verifier-entreprise`) →
rédaction FR/EN (Claude) → revue humaine → publication**. Aucune étape n'écrit sur le site sans validation humaine.

## 1. Sources

Les flux sont enregistrés dans `public.source_veille`. Une source n'est collectée que si `active = true`, et la base
refuse l'activation sans `valide_par` ni `valide_le` (validation humaine de la liste des médias).

```sql
-- Activer une source après validation
update public.source_veille set active = true, valide_par = 'Nicolas', valide_le = now() where code = 'maddyness';
-- Tester tous les flux, sans rien enregistrer (résultat dans net._http_response)
select public.appeler_veille('{"action":"tester_sources"}');
-- Tester un nouveau flux avant de l'ajouter
select public.appeler_veille('{"action":"tester","url":"https://exemple.fr/feed"}');
-- État de la dernière collecte
select code, active, derniere_collecte, dernier_statut, erreurs_consecutives from public.source_veille order by code;
```

## 2. Collecte

- Tâche `pg_cron` **faw-collecte-veille**, chaque jour à 6 h UTC (7 h à Paris en hiver, 8 h en été), qui appelle la
  fonction Edge `collecter-veille` (action `collecter`). Collecte manuelle :
  `select public.appeler_veille('{"action":"collecter","jours":7}');`
- Articles de moins de 30 jours ; seuls ceux qui mentionnent l'IA sont conservés (tous les articles pour les médias
  de catégorie `ia`). Dédoublonnage par URL (paramètres `utm_*` retirés).
- Données conservées : lien, titre, média, date, extrait de 500 caractères au plus, mots-clés repérés, score.

### Score de pertinence (0-100)

Il trie la file, il ne qualifie pas. Base 30 si l'IA est mentionnée (+10 si dans le titre ou média IA), puis jusqu'à
+15 pour chacun des critères suivants : cible (PME, TPE, commerçants, SaaS, éditeur…), fonction métier (RH,
comptabilité, logistique…), événement (levée, lancement, clients, prix…), ancrage français (ville, « français »,
Bpifrance…) ; jusqu'à -30 pour les sujets hors périmètre (géants étrangers, infrastructure IA, conseil).
Règles et tests : `supabase/functions/collecter-veille/regles.ts`, `tests/veille_test.ts`.

## 3. Qualification (Claude)

File de travail : `select * from public.file_qualification limit 30;` (score ≥ 40, non traités).

Une entreprise est **retenue** si les six critères sont réunis :

1. Entreprise française : siège en France, SIREN actif (contrôlé ensuite par `verifier-entreprise`).
2. Éditeur d'une **solution** commercialisée (logiciel, SaaS, API, application), pas un projet de recherche.
3. L'IA est **au cœur** de la valeur apportée, pas un argument accessoire. Règle fixée par Nicolas le 18/12/2026
   (cas N2F) : un logiciel métier classique (notes de frais, comptabilité, CRM…) qui ajoute de l'IA à certaines
   fonctions (OCR, contrôle, suggestions) n'est **pas** une solution IA et n'est pas retenu. Le produit doit
   reposer sur l'IA : sans elle, il n'existerait pas.
4. Clientèle **B2B**.
5. Accessible aux **commerçants, TPE, PME ou ETI** (pas réservée aux grands comptes).
6. Hors exclusions : infrastructure matérielle et d'exploitation (puces, centres de données, plateformes de
   données, observabilité, MLOps pur), cabinets de conseil, ESN et intégrateurs. Depuis le 19/12/2026 (décision de
   Nicolas), les **modèles et API d'IA** (modèles de fondation, voix, données tabulaires…) ne sont plus exclus : ils
   sont classés dans la fonction `developpeurs` (« Briques IA pour développeurs »).

Précisions fixées par Nicolas le 19/12/2026 (qualification des lauréats French Tech) :

- Les solutions d'IA vendues aux **assureurs** (tarification, sinistres, fraude, souscription) sont **hors cible**,
  même lorsque les clients sont des mutuelles de taille ETI.
- Une solution accessible aux PME **uniquement par des prestataires** (par exemple des prestataires de sécurité
  managée, MSSP) est **admise**, à condition de le préciser dans la description de la fiche.
- La **détection réseau (NDR)** présentée comme « à l'IA » ne compte pas comme une IA au cœur du produit : on reste
  exigeant pour le moment (même logique que le cas N2F pour les logiciels de cybersécurité classiques : EDR, SIEM,
  XDR, détection de secrets).

Décision enregistrée sur l'article :

```sql
update public.signal_veille
set decision = 'retenu',            -- ou 'rejete' / 'doublon'
    motif_rejet = null,             -- motif obligatoire en cas de rejet, en une phrase
    entreprises_citees = '[{"nom":"Exemple","siren":"123456789","role":"sujet"}]',
    qualifie_par = 'Claude'
where id = '…';
```

Pour une entreprise retenue : recherche du SIREN (`appeler_verification` action `rechercher`), puis vérification
(action `verifier`), qui crée la fiche au statut `detectee`. On relie l'article : `update signal_veille set entreprise_id = …`.

## 4. Rédaction (Claude)

Uniquement à partir de sources citables (site de l'entreprise, articles de la veille, registres publics), jamais
d'invention. Pour chaque solution (`public.solution`) :

- `accroche_fr` / `accroche_en` : 120 caractères au plus, factuelle, sans superlatif ;
- `description_fr` / `description_en` : 600 à 900 caractères (ce que fait la solution, pour qui, comment l'IA intervient) ;
- `benefices_fr` / `benefices_en` : 3 bénéfices concrets ;
- fonctions, secteurs, tailles cibles et types d'IA (listes fermées `taxo_*`), mode de déploiement, tarification ;
- scores `score_ia`, `score_b2b`, `score_pme` (0-100) justifiés dans `entreprise.notes_internes` ;
- références clients (`reference_client`) et distinctions (`distinction`) seulement avec une URL source.
  Les références déclarées par l'éditeur (son site, ses communiqués) sont conservées, avec
  `niveau_preuve = 'declaree'`, et affichées comme « déclarées par l'éditeur » (décision de Nicolas, 18/12/2026) ;
  `verifiee` est réservé à une confirmation par le client ou une source indépendante.

Puis `statut = 'en_revue'`. La publication reste manuelle (voir `docs/pilotage.md`).

## 5. Revue humaine

```sql
select e.nom_commercial, e.siren, e.feu_global, s.accroche_fr, s.score_ia, s.score_pme, e.notes_internes
from public.entreprise e join public.solution s on s.entreprise_id = e.id
where e.statut = 'en_revue' order by e.updated_at;
```

## 6. Première collecte (18 décembre 2026)

- 18 sources activées après validation de Nicolas ; 251 articles sur l'IA collectés (30 derniers jours).
- 39 articles qualifiés, tous rejetés (la fiche N2F, d'abord retenue, a été écartée par Nicolas : IA accessoire)
  (acteurs étrangers, infrastructure IA, sujets généraux, services). Motifs dans `signal_veille.motif_rejet`.
- Ajustements tirés de ce premier lot : seuil de la file abaissé à 40 ; « jeune pousse », « startup », « pré-amorçage »
  ajoutés aux termes du score. Les flux Maddyness et FrenchWeb ne livrent pas de résumé exploitable : la
  qualification s'appuie alors sur le titre.
