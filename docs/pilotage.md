# Guide de pilotage (via Claude et le connecteur Supabase)

Toutes les commandes ci-dessous s'exécutent en SQL sur le projet Supabase. Les appels à la fonction Edge
sont asynchrones : `appeler_verification` renvoie un identifiant de requête, dont le résultat se lit
quelques secondes plus tard dans `net._http_response`.

## Rechercher une entreprise par son nom (sans écriture)

```sql
select public.appeler_verification('{"action":"rechercher","q":"Nom de l''entreprise","par_page":5}');
-- puis
select content::jsonb from net._http_response where id = <identifiant>;
```

## Vérifier une ou plusieurs entreprises

```sql
select public.appeler_verification('{"action":"verifier","siren":"123456789","nom_commercial":"Nom affiché","site_web":"https://…"}');
select public.appeler_verification('{"action":"verifier_lot","sirens":["123456789","987654321"]}'); -- 20 au plus
```

## Revérification périodique des fiches publiées

```sql
select public.appeler_verification('{"action":"reverifier_publiees"}');
```

Une fiche publiée dont un contrôle passe au rouge est suspendue automatiquement (statut `suspendue`, motif journalisé).

## File de revue

```sql
select nom_commercial, siren, feu_global, statut, derniere_verification
from public.entreprise
where statut not in ('publiee', 'archivee')
order by feu_global desc nulls first, derniere_verification desc;
```

## Détail des contrôles d'une entreprise

```sql
select date_verification, controle, resultat, detail, source
from public.verification v join public.entreprise e on e.id = v.entreprise_id
where e.siren = '123456789'
order by date_verification desc, controle;
```

## Publication (validation humaine obligatoire)

```sql
update public.entreprise
set statut = 'publiee', valide_par = 'Nicolas', valide_le = now(), statut_motif = 'Validation manuelle'
where siren = '123456789';
```

La base refuse la publication sans validateur ni date, ou si le feu global est rouge.

## Grille des feux (règles appliquées)

| Contrôle | Vert | Orange | Rouge |
| --- | --- | --- | --- |
| Existence | Unité légale active, siège en France, NAF d'éditeur | Création de moins de 12 mois, NAF atypique | SIREN introuvable, unité cessée, siège à l'étranger |
| Procédures | Aucune procédure collective, ou dernière procédure de plus de 5 ans | Plan de sauvegarde ou de redressement arrêté, clôture pour extinction du passif, radiation isolée à examiner | Redressement, sauvegarde ou liquidation en cours (moins de 5 ans) |
| Santé financière | Comptes publiés récents | Comptes non publiés, derniers comptes de plus de 3 ans, pertes sur deux exercices (indicatif) | (réservé à la revue humaine) |
| INPI | Dépôts de comptes publics | Dépôts tous confidentiels | Non utilisé |

La tranche de chiffre d'affaires n'est renseignée que si les comptes sont récents. Le résultat net n'est jamais affiché. Un chiffre d'affaires à 0 dans la source est traité comme non communiqué : aucune tranche n'est affichée.
