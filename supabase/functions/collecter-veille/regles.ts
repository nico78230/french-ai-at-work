// Veille : lecture des flux RSS/Atom et score de pertinence, sans appel réseau (testable isolément).
//
// Le score (0-100) ne qualifie pas : il trie. Seuls les articles qui mentionnent l'IA sont conservés ;
// la qualification « solution IA B2B française pour commerçants, TPE, PME, ETI » reste faite par Claude,
// puis validée par un humain.

import { XMLParser } from "npm:fast-xml-parser@4.5.0";

export type Article = {
  url: string;
  titre: string;
  extrait: string | null;
  date_publication: string | null;
};

export type Score = { score: number; mots_cles: string[] };

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  textNodeName: "#text",
  processEntities: true,
  htmlEntities: true,
  trimValues: true,
});

const liste = <T>(x: T | T[] | undefined | null): T[] => (x == null ? [] : Array.isArray(x) ? x : [x]);

function texte(x: unknown): string {
  if (x == null) return "";
  if (typeof x === "string" || typeof x === "number") return String(x);
  if (Array.isArray(x)) return texte(x[0]);
  if (typeof x === "object") return texte((x as Record<string, unknown>)["#text"]);
  return "";
}

const ENTITES: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&rsquo;": "’",
  "&lsquo;": "‘",
  "&laquo;": "«",
  "&raquo;": "»",
  "&hellip;": "…",
  "&eacute;": "é",
  "&egrave;": "è",
  "&agrave;": "à",
};

/** Retire les balises HTML et normalise les espaces ; tronque à `max` caractères. */
export function nettoyer(html: string, max = 500): string {
  let t = html.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  t = t.replace(/&[a-z]+;|&#\d+;/gi, (e) => {
    if (ENTITES[e.toLowerCase()]) return ENTITES[e.toLowerCase()];
    const m = e.match(/^&#(\d+);$/);
    return m ? String.fromCodePoint(Number(m[1])) : " ";
  });
  t = t.replace(/\s+/g, " ").trim();
  if (t.length > max) t = t.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
  return t;
}

function dateIso(s: string): string | null {
  if (!s) return null;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

/** Retire les paramètres de suivi (utm_*, xtor…) pour dédoublonner les URL. */
export function normaliserUrl(u: string): string | null {
  try {
    const url = new URL(u.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    for (const k of [...url.searchParams.keys()]) {
      if (/^(utm_|xtor|at_|fbclid|gclid|mc_)/i.test(k)) url.searchParams.delete(k);
    }
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

/** Lit un flux RSS 2.0, RSS 1.0 (RDF) ou Atom. */
export function lireFlux(xml: string): { titre_flux: string; articles: Article[] } {
  const doc = parser.parse(xml);
  const articles: Article[] = [];
  const ajouter = (lien: string, titre: string, resume: string, date: string) => {
    const url = normaliserUrl(lien);
    const t = nettoyer(titre, 300);
    if (!url || !t) return;
    articles.push({ url, titre: t, extrait: nettoyer(resume) || null, date_publication: dateIso(date) });
  };

  if (doc.rss?.channel || doc["rdf:RDF"]) {
    const canal = doc.rss?.channel ?? doc["rdf:RDF"].channel;
    const items = liste(doc.rss?.channel?.item ?? doc["rdf:RDF"]?.item);
    for (const it of items) {
      const lien = texte(it.link) || (it.guid?.["@isPermaLink"] !== "false" ? texte(it.guid) : "");
      ajouter(
        lien,
        texte(it.title),
        texte(it.description) || texte(it["content:encoded"]),
        texte(it.pubDate) || texte(it["dc:date"]),
      );
    }
    return { titre_flux: nettoyer(texte(canal?.title), 200), articles };
  }
  if (doc.feed) {
    for (const e of liste(doc.feed.entry)) {
      const liens = liste(e.link) as Record<string, string>[];
      const lien = (liens.find((l) => !l["@rel"] || l["@rel"] === "alternate") ?? liens[0])?.["@href"] ?? "";
      ajouter(lien, texte(e.title), texte(e.summary) || texte(e.content), texte(e.published) || texte(e.updated));
    }
    return { titre_flux: nettoyer(texte(doc.feed.title), 200), articles };
  }
  throw new Error("Format de flux non reconnu (RSS ou Atom attendu)");
}

// ---------------------------------------------------------------------------
// Score de pertinence
// ---------------------------------------------------------------------------

/** Minuscules, sans accents ni apostrophes (« l'IA » devient « l ia »), entouré d'espaces pour les recherches de mots entiers. */
export const normaliser = (s: string) =>
  " " + s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9+\-]+/g, " ") +
  " ";

// Chaque terme est cherché en mot entier dans le texte normalisé.
const TERMES_IA = [
  "ia",
  "ai",
  "intelligence artificielle",
  "artificial intelligence",
  "ia generative",
  "generative ai",
  "genai",
  "llm",
  "llms",
  "machine learning",
  "apprentissage automatique",
  "deep learning",
  "agent ia",
  "agents ia",
  "ai agent",
  "ai agents",
  "agentique",
  "agentic",
  "chatbot",
  "chatbots",
  "assistant conversationnel",
  "copilote",
  "vision par ordinateur",
  "computer vision",
  "traitement automatique du langage",
  "nlp",
  "modele de langage",
  "modeles de langage",
  "modele de fondation",
  "modeles de fondation",
  "reconnaissance vocale",
  "ocr",
];
const TERMES_CIBLE = [
  "pme",
  "tpe",
  "eti",
  "pme-eti",
  "commercant",
  "commercants",
  "artisan",
  "artisans",
  "independants",
  "petites entreprises",
  "b2b",
  "saas",
  "logiciel",
  "editeur",
  "plateforme",
  "solution",
  "outil",
  "sme",
  "smes",
  "small businesses",
  "retailers",
  "startup",
  "startups",
  "start-up",
  "start-ups",
  "jeune pousse",
  "scale-up",
];
const TERMES_FONCTION = [
  "rh",
  "recrutement",
  "paie",
  "comptabilite",
  "comptable",
  "finance",
  "tresorerie",
  "facturation",
  "marketing",
  "prospection",
  "commercial",
  "commerciaux",
  "vente",
  "service client",
  "relation client",
  "support client",
  "logistique",
  "supply chain",
  "stock",
  "stocks",
  "juridique",
  "cybersecurite",
  "maintenance",
  "qualite",
  "achats",
  "e-commerce",
  "commerce",
  "restauration",
  "industrie",
  "btp",
  "immobilier",
  "assurance",
];
const TERMES_EVENEMENT = [
  "leve",
  "levee",
  "levee de fonds",
  "millions d'euros",
  "million d'euros",
  "lance",
  "lancement",
  "devoile",
  "annonce",
  "deploie",
  "client",
  "clients",
  "partenariat",
  "rachete",
  "rachat",
  "acquisition",
  "laureat",
  "laureats",
  "prix",
  "label",
  "seed",
  "pre-seed",
  "amorcage",
  "pre-amorcage",
  "serie a",
  "raises",
  "launches",
  "funding",
];
const TERMES_FRANCE = [
  "francais",
  "francaise",
  "francaises",
  "french",
  "france",
  "tricolore",
  "hexagonal",
  "hexagonale",
  "paris",
  "parisien",
  "parisienne",
  "lyon",
  "lyonnais",
  "lyonnaise",
  "nantes",
  "nantais",
  "nantaise",
  "bordeaux",
  "bordelais",
  "bordelaise",
  "lille",
  "lillois",
  "lilloise",
  "toulouse",
  "toulousain",
  "toulousaine",
  "marseille",
  "rennes",
  "rennais",
  "rennaise",
  "grenoble",
  "montpellier",
  "montpellierain",
  "nice",
  "sophia antipolis",
  "strasbourg",
  "station f",
  "french tech",
  "bpifrance",
];
// Sujets hors périmètre : infrastructure IA, géants étrangers, cabinets de conseil.
const TERMES_HORS_PERIMETRE = [
  "openai",
  "chatgpt",
  "nvidia",
  "google",
  "gemini",
  "microsoft",
  "meta",
  "amazon",
  "aws",
  "apple",
  "anthropic",
  "xai",
  "deepseek",
  "datacenter",
  "datacenters",
  "data center",
  "centre de donnees",
  "centres de donnees",
  "gpu",
  "gpus",
  "semi-conducteur",
  "semi-conducteurs",
  "puces",
  "supercalculateur",
  "cabinet de conseil",
  "cabinets de conseil",
  "esn",
  "consulting",
];

function trouver(txt: string, termes: string[]): string[] {
  return termes.filter((t) => txt.includes(normaliser(t)));
}

/**
 * Score de 0 à 100. 0 si l'article ne mentionne pas l'IA (il n'est alors pas conservé), sauf pour un média
 * spécialisé en IA (`sujetIa`), dont tous les articles sont réputés traiter d'IA.
 */
export function scorer(titre: string, extrait: string | null, sujetIa = false): Score {
  const txtTitre = normaliser(titre);
  const txt = normaliser(`${titre} ${extrait ?? ""}`);
  const ia = trouver(txt, TERMES_IA);
  if (ia.length === 0 && !sujetIa) return { score: 0, mots_cles: [] };
  const cible = trouver(txt, TERMES_CIBLE);
  const fonction = trouver(txt, TERMES_FONCTION);
  const evenement = trouver(txt, TERMES_EVENEMENT);
  const france = trouver(txt, TERMES_FRANCE);
  const hors = trouver(txt, TERMES_HORS_PERIMETRE);

  let score = 30;
  if (sujetIa || trouver(txtTitre, TERMES_IA).length > 0) score += 10;
  score += Math.min(15, cible.length * 5);
  score += Math.min(15, fonction.length * 5);
  score += Math.min(15, evenement.length * 5);
  score += Math.min(15, france.length * 8);
  score -= Math.min(30, hors.length * 10);
  score = Math.max(1, Math.min(100, score));
  return {
    score,
    mots_cles: [...new Set([...ia, ...cible, ...fonction, ...evenement, ...france, ...hors.map((h) => `-${h}`)])],
  };
}
