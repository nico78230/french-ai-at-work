import type { Bilingue, Langue, Terme } from './types';

export const CONTACT = 'contact@frenchaiatwork.com';

const slugCode = (code: string) => code.replaceAll('_', '-');
export const codeDepuisSlug = (slug: string) => slug.replaceAll('-', '_');

// Chemins publics, par langue
export const chemins = {
  accueil: (l: Langue) => `/${l}/`,
  catalogue: (l: Langue) => `/${l}/solutions/`,
  fonction: (l: Langue, code: string) => `/${l}/${l === 'fr' ? 'fonctions' : 'functions'}/${slugCode(code)}/`,
  secteur: (l: Langue, code: string) => `/${l}/${l === 'fr' ? 'secteurs' : 'sectors'}/${slugCode(code)}/`,
  fiche: (l: Langue, slug: string) => `/${l}/${l === 'fr' ? 'entreprises' : 'companies'}/${slug}/`,
  methode: (l: Langue) => (l === 'fr' ? '/fr/methode/' : '/en/methodology/'),
  aPropos: (l: Langue) => (l === 'fr' ? '/fr/a-propos/' : '/en/about/'),
  proposer: (l: Langue) => (l === 'fr' ? '/fr/proposer-une-solution/' : '/en/submit-a-solution/'),
  mentions: (l: Langue) => (l === 'fr' ? '/fr/mentions-legales/' : '/en/legal-notice/'),
};

export const autre = (l: Langue): Langue => (l === 'fr' ? 'en' : 'fr');
export const lib = (b: Bilingue, l: Langue) => b[l] || b.fr;
export const libTerme = (termes: Terme[], code: string, l: Langue) =>
  lib(termes.find((t) => t.code === code)?.libelle ?? { fr: code, en: code }, l);

export function dateLongue(iso: string | null, l: Langue) {
  if (!iso) return null;
  return new Intl.DateTimeFormat(l === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(iso));
}

// Tranches d'effectif salarié (nomenclature Insee)
const EFFECTIFS: Record<string, Bilingue> = {
  '00': { fr: '0 salarié', en: 'No employees' },
  '01': { fr: '1 ou 2 salariés', en: '1 to 2 employees' },
  '02': { fr: '3 à 5 salariés', en: '3 to 5 employees' },
  '03': { fr: '6 à 9 salariés', en: '6 to 9 employees' },
  '11': { fr: '10 à 19 salariés', en: '10 to 19 employees' },
  '12': { fr: '20 à 49 salariés', en: '20 to 49 employees' },
  '21': { fr: '50 à 99 salariés', en: '50 to 99 employees' },
  '22': { fr: '100 à 199 salariés', en: '100 to 199 employees' },
  '31': { fr: '200 à 249 salariés', en: '200 to 249 employees' },
  '32': { fr: '250 à 499 salariés', en: '250 to 499 employees' },
  '41': { fr: '500 à 999 salariés', en: '500 to 999 employees' },
  '42': { fr: '1 000 à 1 999 salariés', en: '1,000 to 1,999 employees' },
  '51': { fr: '2 000 à 4 999 salariés', en: '2,000 to 4,999 employees' },
  '52': { fr: '5 000 à 9 999 salariés', en: '5,000 to 9,999 employees' },
  '53': { fr: '10 000 salariés et plus', en: '10,000 employees or more' },
};
export const libEffectif = (code: string | null, l: Langue) => (code && EFFECTIFS[code] ? EFFECTIFS[code][l] : null);

// Tranches de chiffre d'affaires (fonction SQL public.tranche_ca)
const CA: Record<string, Bilingue> = {
  moins_1m: { fr: 'Moins de 1 M€', en: 'Under €1m' },
  '1m_5m': { fr: '1 à 5 M€', en: '€1m to €5m' },
  '5m_20m': { fr: '5 à 20 M€', en: '€5m to €20m' },
  '20m_50m': { fr: '20 à 50 M€', en: '€20m to €50m' },
  '50m_250m': { fr: '50 à 250 M€', en: '€50m to €250m' },
  plus_250m: { fr: 'Plus de 250 M€', en: 'Over €250m' },
};
export const libCa = (code: string | null, l: Langue) => (code && CA[code] ? CA[code][l] : null);

export const DEPLOIEMENT: Record<string, Bilingue> = {
  saas: { fr: 'SaaS', en: 'SaaS' },
  sur_site: { fr: 'Sur site', en: 'On-premises' },
  cloud_prive: { fr: 'Cloud privé', en: 'Private cloud' },
  api: { fr: 'API', en: 'API' },
  application_mobile: { fr: 'Application mobile', en: 'Mobile app' },
};
export const TARIFICATION: Record<string, Bilingue> = {
  publique: { fr: 'Tarifs publics', en: 'Public pricing' },
  sur_devis: { fr: 'Sur devis', en: 'Quote on request' },
  freemium: { fr: 'Offre gratuite et payante', en: 'Free and paid plans' },
  non_communiquee: { fr: 'Non communiquée', en: 'Not disclosed' },
};

// Libellés d'interface
const T = {
  slogan: {
    fr: 'Solutions d’intelligence artificielle françaises pour les entreprises',
    en: 'French artificial intelligence solutions for businesses',
  },
  menuCatalogue: { fr: 'Solutions', en: 'Solutions' },
  menuFonctions: { fr: 'Par fonction', en: 'By function' },
  menuSecteurs: { fr: 'Par secteur', en: 'By sector' },
  menuMethode: { fr: 'Méthode', en: 'Methodology' },
  menuAPropos: { fr: 'À propos', en: 'About' },
  menuProposer: { fr: 'Proposer une solution', en: 'Submit a solution' },
  menuMentions: { fr: 'Mentions légales', en: 'Legal notice' },
  autreLangue: { fr: 'English', en: 'Français' },
  autreLangueAria: { fr: 'Read this page in English', en: 'Lire cette page en français' },
  evitement: { fr: 'Aller au contenu', en: 'Skip to content' },
  demo: {
    fr: 'Aperçu avec données fictives : aucune entreprise présentée ici n’existe.',
    en: 'Preview with fictitious data: none of the companies shown here exist.',
  },
  voirFiche: { fr: 'Voir la fiche', en: 'View profile' },
  verifieeLe: { fr: 'Vérifiée le', en: 'Checked on' },
  creeeEn: { fr: 'Créée en', en: 'Founded' },
  aucuneFiche: {
    fr: 'Les premières fiches sont en cours de vérification. Elles seront publiées ici après validation.',
    en: 'The first profiles are being checked. They will be published here once approved.',
  },
  aucunResultat: { fr: 'Aucune solution ne correspond à ces critères.', en: 'No solution matches these criteria.' },
  rechercher: { fr: 'Rechercher', en: 'Search' },
  rechercherAide: { fr: 'Nom, besoin, ville…', en: 'Name, need, city…' },
  toutes: { fr: 'Toutes', en: 'All' },
  tous: { fr: 'Tous', en: 'All' },
  fonction: { fr: 'Fonction', en: 'Function' },
  secteur: { fr: 'Secteur', en: 'Sector' },
  taille: { fr: 'Taille de votre entreprise', en: 'Your company size' },
  region: { fr: 'Région', en: 'Region' },
  reinitialiser: { fr: 'Réinitialiser', en: 'Reset' },
  resultats: { fr: 'solution(s)', en: 'solution(s)' },
  // Fiche
  identite: { fr: 'Identité', en: 'Company details' },
  siren: { fr: 'SIREN', en: 'SIREN (French company ID)' },
  siege: { fr: 'Siège', en: 'Head office' },
  creation: { fr: 'Création', en: 'Founded' },
  effectif: { fr: 'Effectif', en: 'Headcount' },
  ca: { fr: 'Chiffre d’affaires', en: 'Revenue' },
  exercice: { fr: 'exercice', en: 'financial year' },
  siteWeb: { fr: 'Site web', en: 'Website' },
  annuaireOfficiel: { fr: 'Voir sur l’annuaire des entreprises', en: 'View in the official French company directory' },
  description: { fr: 'Description', en: 'Description' },
  benefices: { fr: 'Bénéfices annoncés', en: 'Stated benefits' },
  pourQui: { fr: 'Pour qui', en: 'Who it is for' },
  typeIa: { fr: 'Type d’IA', en: 'Type of AI' },
  deploiement: { fr: 'Déploiement', en: 'Deployment' },
  tarification: { fr: 'Tarification', en: 'Pricing' },
  voirSolution: { fr: 'Site de la solution', en: 'Solution website' },
  references: { fr: 'Clients de référence', en: 'Client references' },
  referencesVide: { fr: 'Aucune référence publique recensée à ce jour.', en: 'No public reference recorded to date.' },
  declaree: { fr: 'Déclaré par l’éditeur', en: 'Stated by the vendor' },
  verifiee: { fr: 'Vérifié', en: 'Verified' },
  source: { fr: 'source', en: 'source' },
  distinctions: { fr: 'Labels, certifications et distinctions', en: 'Labels, certifications and awards' },
  controles: { fr: 'Contrôles effectués', en: 'Checks performed' },
  controlesTexte: {
    fr: 'Existence et activité au répertoire SIRENE, absence de procédure collective en cours au BODACC, publication des comptes. Fiche validée par un relecteur avant publication.',
    en: 'Active registration in the SIRENE register, no ongoing insolvency proceedings in the BODACC, filing of accounts. Profile approved by a human reviewer before publication.',
  },
  derniereVerif: { fr: 'Dernière vérification', en: 'Last checked' },
  signaler: { fr: 'Signaler une erreur sur cette fiche', en: 'Report an error on this profile' },
  autresSolutions: { fr: 'Dans la même fonction', en: 'In the same function' },
};
export type Cle = keyof typeof T;
export const tr = (cle: Cle, l: Langue) => T[cle][l];
