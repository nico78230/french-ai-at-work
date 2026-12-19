export type Langue = 'fr' | 'en';
export type Bilingue = { fr: string; en: string };

export type Terme = { code: string; libelle: Bilingue; ordre: number };

export type Taxonomie = {
  fonctions: Terme[];
  secteurs: Terme[];
  tailles: Terme[];
  typesIa: Terme[];
};

export type Solution = {
  slug: string;
  nom: string;
  accroche: Bilingue;
  description: Bilingue;
  benefices: { fr: string[]; en: string[] };
  modesDeploiement: string[];
  tarification: 'publique' | 'sur_devis' | 'freemium' | 'non_communiquee';
  url: string | null;
  fonctions: string[];
  secteurs: string[];
  tailles: string[];
  typesIa: string[];
};

export type Reference = {
  nomClient: string;
  typePreuve: string;
  niveauPreuve: 'verifiee' | 'declaree';
  urlSource: string;
  dateCapture: string;
};

export type Distinction = {
  code: string;
  nom: Bilingue;
  organisme: string;
  categorie: string;
  annee: number | null;
  detail: string | null;
  niveauPreuve: 'verifiee' | 'declaree';
  urlPreuve: string | null;
};

export type Fiche = {
  slug: string;
  siren: string;
  nom: string;
  denomination: string | null;
  commune: string | null;
  codePostal: string | null;
  departement: string | null;
  region: string | null;
  dateCreation: string | null;
  trancheEffectif: string | null;
  categorie: string | null;
  siteWeb: string | null;
  logoUrl: string | null;
  derniereVerification: string | null;
  comptesPublies: boolean | null;
  trancheCa: string | null;
  exerciceCa: number | null;
  majLe: string;
  solutions: Solution[];
  references: Reference[];
  distinctions: Distinction[];
};

export type Donnees = {
  fiches: Fiche[];
  taxonomie: Taxonomie;
  demo: boolean;
  indexable: boolean; // false : pages en noindex et robots.txt fermé (avant l'ouverture publique)
  genereLe: string;
};
