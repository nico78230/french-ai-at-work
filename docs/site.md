# Site public (lot 3)

Site statique bilingue (FR/EN) généré avec [Astro](https://astro.build) dans `site/`, hébergé sur Cloudflare (Workers, ressources statiques).

## Principe

- À chaque construction, le site lit la base Supabase avec la **clé publiable** (rôle `anon`). Les règles RLS du lot 1 ne laissent voir que les fiches au statut `publiee`, sur une liste fermée de colonnes. Aucune donnée interne (BODACC, comptes détaillés, notes, feux) ne peut donc apparaître sur le site.
- Les pages sont reconstruites :
  - dès qu'une fiche entre dans le statut `publiee` ou en sort (déclencheur `entreprise_reconstruction`) ;
  - chaque jour à 5 h UTC (tâche `pg_cron` « faw-reconstruction-site »), pour les corrections de fiches déjà publiées ;
  - à la demande : `select public.reconstruire_site();`
- L'URL de déclenchement Cloudflare (« deploy hook ») est un secret conservé dans le coffre Supabase sous le nom `faw_cloudflare_deploy_hook`. Tant qu'il n'existe pas, les appels sont ignorés.

## Arborescence

| Français | Anglais | Contenu |
| --- | --- | --- |
| `/fr/` | `/en/` | Accueil : accès par fonction et par secteur, dernières fiches, engagements |
| `/fr/solutions/` | `/en/solutions/` | Catalogue filtrable (texte, fonction, secteur, taille, région) |
| `/fr/fonctions/<code>/` | `/en/functions/<code>/` | Une page par fonction (taxonomie `taxo_fonction`) |
| `/fr/secteurs/<code>/` | `/en/sectors/<code>/` | Une page par secteur ; inclut les solutions « tous secteurs » |
| `/fr/entreprises/<slug>/` | `/en/companies/<slug>/` | Fiche standard |
| `/fr/methode/` | `/en/methodology/` | Méthode de sélection et de vérification |
| `/fr/a-propos/`, `/fr/proposer-une-solution/`, `/fr/mentions-legales/` | `/en/about/`, `/en/submit-a-solution/`, `/en/legal-notice/` | Pages institutionnelles |

La racine `/` redirige vers `/fr/` ou `/en/` selon la langue du navigateur. `sitemap.xml` (avec `hreflang`) et `robots.txt` sont générés.

Choix éditoriaux de la fiche : le feu (vert/orange) n'est pas affiché, seule la liste des contrôles et la date de dernière vérification le sont ; le chiffre d'affaires est affiché par tranche ; chaque référence client porte la mention « Déclaré par l'éditeur » ou « Vérifié », avec un lien vers la source.

## Développement

```bash
cd site
npm install
npm run dev          # données fictives (FAW_DEMO=1), http://localhost:4321/fr/
npm run check        # contrôle des types
npm run build:demo   # construction avec données fictives
FAW_DEMO=vide npx astro build   # état « aucune fiche publiée »
```

Variables d'environnement : voir `site/.env.example`.

## Mise en ligne sur Cloudflare Workers (à faire une fois)

Le site est servi comme ressources statiques d'un Worker (`site/wrangler.jsonc`), construit par Workers Builds, la voie que Cloudflare recommande désormais pour les nouveaux projets reliés à Git. Offre gratuite : 3 000 minutes de construction par mois ; les requêtes vers des ressources statiques ne sont pas facturées.

1. **Projet** : Workers & Pages › projet `frenchaiatwork` (relié au dépôt) › Settings › Build :
   - Root directory : `site`
   - Build command : `npm run build`
   - Deploy command : `npx wrangler deploy`
   - Build variables :
     - `SUPABASE_URL` = `https://jhqmuppkmmnekgaclttq.supabase.co`
     - `SUPABASE_PUBLISHABLE_KEY` = clé publiable `sb_publishable_…` (Supabase › Project Settings › API Keys ; elle est publique par nature)
     - `FAW_NOINDEX` = `1` jusqu'à l'ouverture publique (mi-avril 2027 selon le planning), puis supprimer la variable
   La version de Node est fixée par `site/.nvmrc` (Astro 7 exige Node 22.23.4 ou plus).

   Les branches autres que `main` (pull requests) ont leurs propres réglages, dans l'onglet **Previews** de la même section. Sans eux, chaque PR échoue (« Could not read package.json ») :
   - Root directory : `site`
   - Build command : `npm run build` ; Preview command : `npx wrangler preview`
   - Build variables : `FAW_DEMO` = `1` (données fictives, aucune lecture de la base) et `FAW_NOINDEX` = `1`

   Attention : ces réglages ne valent que pour les **nouvelles** branches. Chaque branche déjà construite a son propre environnement de prévisualisation (sélecteur « Production » en haut de la page du Worker › nom de la branche › Settings › Builds), qui garde ses réglages d'origine : le corriger là, ou le supprimer. De même, « Retry build » rejoue une construction avec ses réglages d'origine ; après une correction, il faut un nouveau push.
2. **Deploy hook** : Settings › Build › Deploy Hooks › nom « supabase », branche `main` › Create. Transmettre l'URL (`https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/…`) à Claude, qui l'enregistre dans le coffre :
   `select vault.create_secret('<url>', 'faw_cloudflare_deploy_hook', 'Reconstruction du site');`
3. **Domaine frenchaiatwork.com** : Cloudflare › Ajouter un domaine › offre Free. Cloudflare importe les enregistrements DNS existants : vérifier que les enregistrements de messagerie (MX, SPF `TXT`, DKIM, `autodiscover`) de la zone OVH sont bien recopiés. Chez OVH (Domaines › frenchaiatwork.com › Serveurs DNS › Modifier), remplacer les serveurs DNS OVH par les deux serveurs indiqués par Cloudflare. Puis projet `frenchaiatwork` › Settings › Domains & Routes › ajouter les domaines personnalisés `frenchaiatwork.com` et `www.frenchaiatwork.com`.
4. **Domaine frenchaiatwork.fr** : l'ajouter de même comme zone Cloudflare, changer ses serveurs DNS chez OVH, puis créer une règle de redirection 301 de `frenchaiatwork.fr/*` (et `www.`) vers `https://frenchaiatwork.com/${1}`.

Les domaines restent enregistrés (et renouvelés) chez OVHcloud ; seule la gestion DNS passe chez Cloudflare.
