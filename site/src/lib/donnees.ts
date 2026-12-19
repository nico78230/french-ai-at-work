// Chargement des données au moment de la construction.
// Source : API REST de Supabase, avec la clé publiable (rôle anon). Les règles RLS du lot 1
// garantissent que seules les fiches au statut « publiee » et les colonnes publiques sont lisibles.
// En développement, FAW_DEMO=1 remplace la base par des données fictives (src/lib/demo.ts).
import type { Distinction, Donnees, Fiche, Reference, Solution, Taxonomie, Terme } from './types';
import { demo } from './demo';

let cache: Promise<Donnees> | undefined;

export function chargerDonnees(): Promise<Donnees> {
  cache ??= charger();
  return cache;
}

async function charger(): Promise<Donnees> {
  if (process.env.FAW_DEMO === '1') return demo();
  if (process.env.FAW_DEMO === 'vide') return { ...demo(), fiches: [] }; // test de l'état sans fiche publiée

  const url = process.env.SUPABASE_URL;
  const cle = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !cle) {
    throw new Error(
      'SUPABASE_URL et SUPABASE_PUBLISHABLE_KEY doivent être définies (ou FAW_DEMO=1 pour les données de démonstration).',
    );
  }

  const lire = async <T>(chemin: string): Promise<T> => {
    const rep = await fetch(`${url}/rest/v1/${chemin}`, {
      headers: { apikey: cle, Authorization: `Bearer ${cle}`, Accept: 'application/json' },
    });
    if (!rep.ok) throw new Error(`Supabase ${rep.status} sur ${chemin.split('?')[0]} : ${await rep.text()}`);
    return rep.json() as Promise<T>;
  };

  const terme = 'select=code,libelle_fr,libelle_en,ordre&order=ordre';
  const [fonctions, secteurs, tailles, typesIa, lignes] = await Promise.all([
    lire<TermeBrut[]>(`taxo_fonction?${terme}`),
    lire<TermeBrut[]>(`taxo_secteur?${terme}`),
    lire<TermeBrut[]>(`taxo_taille_cible?${terme}`),
    lire<TermeBrut[]>(`taxo_type_ia?${terme}`),
    lire<EntrepriseBrute[]>(`entreprise?select=${SELECTION}&statut=eq.publiee&order=nom_commercial`),
  ]);

  const taxonomie: Taxonomie = {
    fonctions: fonctions.map(versTerme),
    secteurs: secteurs.map(versTerme),
    tailles: tailles.map(versTerme),
    typesIa: typesIa.map(versTerme),
  };
  return {
    fiches: lignes.map(versFiche),
    taxonomie,
    demo: false,
    indexable: process.env.FAW_NOINDEX !== '1',
    genereLe: new Date().toISOString(),
  };
}

// Colonnes publiques uniquement (cf. GRANT de la migration 20261218170000_schema_initial.sql)
const SELECTION = [
  'siren,slug,denomination,nom_commercial,siege_commune,siege_code_postal,siege_departement,siege_region',
  'date_creation,tranche_effectif,categorie_entreprise,site_web,logo_url,derniere_verification',
  'comptes_publies,tranche_ca,exercice_ca,updated_at',
  'solution(slug,nom,accroche_fr,accroche_en,description_fr,description_en,benefices_fr,benefices_en,' +
  'mode_deploiement,tarification,url,active,' +
  'solution_fonction(code),solution_secteur(code),solution_taille_cible(code),solution_type_ia(code))',
  'reference_client(nom_client,type_preuve,niveau_preuve,url_source,date_capture)',
  'distinction(annee,detail,niveau_preuve,url_preuve,referentiel_distinction(code,nom,nom_en,organisme,categorie))',
].join(',');

type TermeBrut = { code: string; libelle_fr: string; libelle_en: string; ordre: number };
type SolutionBrute = {
  slug: string;
  nom: string;
  accroche_fr: string | null;
  accroche_en: string | null;
  description_fr: string | null;
  description_en: string | null;
  benefices_fr: string[] | null;
  benefices_en: string[] | null;
  mode_deploiement: string[] | null;
  tarification: Solution['tarification'];
  url: string | null;
  active: boolean;
  solution_fonction: { code: string }[];
  solution_secteur: { code: string }[];
  solution_taille_cible: { code: string }[];
  solution_type_ia: { code: string }[];
};
type EntrepriseBrute = {
  siren: string;
  slug: string;
  denomination: string | null;
  nom_commercial: string;
  siege_commune: string | null;
  siege_code_postal: string | null;
  siege_departement: string | null;
  siege_region: string | null;
  date_creation: string | null;
  tranche_effectif: string | null;
  categorie_entreprise: string | null;
  site_web: string | null;
  logo_url: string | null;
  derniere_verification: string | null;
  comptes_publies: boolean | null;
  tranche_ca: string | null;
  exercice_ca: number | null;
  updated_at: string;
  solution: SolutionBrute[];
  reference_client: {
    nom_client: string;
    type_preuve: string;
    niveau_preuve: Reference['niveauPreuve'];
    url_source: string;
    date_capture: string;
  }[];
  distinction: {
    annee: number | null;
    detail: string | null;
    niveau_preuve: Distinction['niveauPreuve'];
    url_preuve: string | null;
    referentiel_distinction: { code: string; nom: string; nom_en: string | null; organisme: string; categorie: string } | null;
  }[];
};

const versTerme = (t: TermeBrut): Terme => ({
  code: t.code,
  libelle: { fr: t.libelle_fr, en: t.libelle_en },
  ordre: t.ordre,
});

// Une traduction manquante retombe sur le français : la revue humaine reste la garantie de qualité.
const bi = (fr: string | null, en: string | null) => ({ fr: fr ?? '', en: en || fr || '' });

function versFiche(e: EntrepriseBrute): Fiche {
  return {
    slug: e.slug,
    siren: e.siren,
    nom: e.nom_commercial,
    denomination: e.denomination,
    commune: e.siege_commune,
    codePostal: e.siege_code_postal,
    departement: e.siege_departement,
    region: e.siege_region,
    dateCreation: e.date_creation,
    trancheEffectif: e.tranche_effectif,
    categorie: e.categorie_entreprise,
    siteWeb: e.site_web,
    logoUrl: e.logo_url,
    derniereVerification: e.derniere_verification,
    comptesPublies: e.comptes_publies,
    trancheCa: e.tranche_ca,
    exerciceCa: e.exercice_ca,
    majLe: e.updated_at,
    solutions: e.solution.filter((s) => s.active).map((s) => ({
      slug: s.slug,
      nom: s.nom,
      accroche: bi(s.accroche_fr, s.accroche_en),
      description: bi(s.description_fr, s.description_en),
      benefices: { fr: s.benefices_fr ?? [], en: s.benefices_en?.length ? s.benefices_en : s.benefices_fr ?? [] },
      modesDeploiement: s.mode_deploiement ?? [],
      tarification: s.tarification,
      url: s.url,
      fonctions: s.solution_fonction.map((x) => x.code),
      secteurs: s.solution_secteur.map((x) => x.code),
      tailles: s.solution_taille_cible.map((x) => x.code),
      typesIa: s.solution_type_ia.map((x) => x.code),
    })),
    references: e.reference_client.map((r) => ({
      nomClient: r.nom_client,
      typePreuve: r.type_preuve,
      niveauPreuve: r.niveau_preuve,
      urlSource: r.url_source,
      dateCapture: r.date_capture,
    })),
    distinctions: e.distinction
      .filter((d) => d.referentiel_distinction)
      .map((d) => ({
        code: d.referentiel_distinction!.code,
        nom: bi(d.referentiel_distinction!.nom, d.referentiel_distinction!.nom_en),
        organisme: d.referentiel_distinction!.organisme,
        categorie: d.referentiel_distinction!.categorie,
        annee: d.annee,
        detail: d.detail,
        niveauPreuve: d.niveau_preuve,
        urlPreuve: d.url_preuve,
      })),
  };
}

// Agrégats utiles aux filtres : codes portés par au moins une solution de la fiche
export const codesFiche = (f: Fiche, cle: 'fonctions' | 'secteurs' | 'tailles' | 'typesIa') =>
  [...new Set(f.solutions.flatMap((s) => s[cle]))];
