# French AI at Work

Annuaire vérifié des solutions d'intelligence artificielle B2B conçues par des entreprises françaises, à destination des commerçants, TPE, PME et ETI (frenchaiatwork.com, bilingue FR/EN).

Initiative personnelle à visée d'apprentissage : site entièrement automatisé, piloté avec Claude. Le cadrage figure dans la note de cadrage du 18 décembre 2026.

## Contenu du dépôt

| Chemin | Rôle |
| --- | --- |
| `supabase/migrations/` | Schéma PostgreSQL (Supabase), référentiels, pilotage des vérifications |
| `supabase/functions/verifier-entreprise/` | Fonction Edge de vérification (SIRENE, BODACC, comptes, INPI) |
| `supabase/functions/verifier-entreprise/regles.ts` | Règles des feux vert / orange / rouge, sans appel réseau |
| `supabase/functions/collecter-veille/` | Fonction Edge de collecte de la veille (flux RSS/Atom, score de pertinence) |
| `site/` | Site public statique bilingue (Astro), hébergé sur Cloudflare (Workers) |
| `tests/` | Tests unitaires des règles (`deno test tests/`) |
| `docs/` | Modèle de données, guide de pilotage, jeu de test, veille et qualification (`docs/veille.md`), site (`docs/site.md`) |

## Architecture (lot 1)

- **Base** : Supabase (PostgreSQL 17), projet « French AI at Work », région eu-west-1 (Irlande), offre gratuite.
- **Sécurité** : RLS activée sur toutes les tables ; aucun accès API par défaut. Le rôle public (`anon`) ne lit que les fiches au statut `publiee`, sur une liste fermée de colonnes, et les référentiels. Annonces BODACC, historique des contrôles, comptes détaillés et notes internes ne sont jamais exposés.
- **Validation humaine** : une contrainte en base interdit le statut `publiee` sans `valide_par` et `valide_le`, et interdit la publication d'une fiche au feu rouge.
- **Vérifications** : la fonction Edge `verifier-entreprise` interroge les API publiques et écrit les résultats en base. Elle est appelée depuis SQL (`public.appeler_verification`) via `pg_net`, avec un jeton aléatoire conservé dans le coffre Supabase (Vault). Claude la pilote donc entièrement via le connecteur Supabase.

## Veille (lot 2)

Flux RSS propres au projet (`source_veille`, activation après validation humaine), collectés chaque jour par `pg_cron` et la fonction `collecter-veille` dans `signal_veille`. Qualification et rédaction bilingue par Claude, revue humaine systématique. Mode d'emploi : `docs/veille.md`.

## Site public (lot 3)

Site statique FR/EN généré avec Astro à partir des seules fiches publiées (clé publiable, RLS), reconstruit à chaque publication et chaque jour. Hébergement Cloudflare Workers (ressources statiques). Mode d'emploi et mise en ligne : `docs/site.md`.

## Sources de données

| Contrôle | Source | Conditions |
| --- | --- | --- |
| Existence | API Recherche d'entreprises (DINUM) | Ouverte, sans authentification, 7 appels/s |
| Procédures | API BODACC (DILA), jeu `annonces-commerciales` | Licence Ouverte 2.0 |
| Santé financière | Ratios financiers BCE/INPI, via l'API Recherche d'entreprises | Licence Ouverte 2.0 |
| Comptes (complément) | API RNE (INPI) | Compte data.inpi.fr requis ; contrôle désactivé tant que `INPI_USERNAME` / `INPI_PASSWORD` ne sont pas configurés |

## Développement

```bash
deno test tests/          # règles des feux
deno check supabase/functions/verifier-entreprise/index.ts
deno fmt                  # mise en forme (largeur 120)
```

Les migrations sont appliquées sur le projet Supabase par Claude (connecteur Supabase) et versionnées ici à l'identique.
