// French AI at Work : vérification automatique d'une entreprise.
//
// Contrôles (grille de la note de cadrage du 18/12/2026) :
//   1. existence        : API Recherche d'entreprises (DINUM, données Insee/INPI)
//   2. procedures       : API BODACC (DILA), annonces commerciales
//   3. sante_financiere : comptes publiés (ratios BCE/INPI exposés par l'API Recherche d'entreprises)
//   4. inpi             : API RNE de l'INPI, si les identifiants INPI_USERNAME / INPI_PASSWORD sont configurés
//
// Actions (corps JSON) :
//   { "action": "rechercher", "q": "nom ou SIREN" }               -> candidats, sans écriture
//   { "action": "verifier", "siren": "123456789", "nom_commercial"?: "...", "site_web"?: "..." }
//   { "action": "verifier_lot", "sirens": ["…", "…"] }            -> plusieurs SIREN (20 max)
//   { "action": "reverifier_publiees" }                             -> contrôle périodique des fiches publiées
//
// Authentification : en-tête x-faw-jeton, comparé au secret du coffre (vault) par la fonction SQL
// public.jeton_valide(). Le jeton n'est jamais stocké dans le code.

import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

const API_RECHERCHE = "https://recherche-entreprises.api.gouv.fr/search";
const API_BODACC =
  "https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales/records";
const API_INPI = "https://registre-national-entreprises.inpi.fr/api";

type Feu = "vert" | "orange" | "rouge";
type Controle = {
  controle: "existence" | "procedures" | "sante_financiere" | "inpi";
  resultat: Feu | null;
  detail: string;
  donnees?: unknown;
  source: string;
  source_url?: string;
};

// Codes NAF usuels d'un éditeur de logiciels ou d'une entreprise du numérique (NAF rév. 2).
const NAF_EDITEUR = new Set([
  "58.21Z", "58.29A", "58.29B", "58.29C", "62.01Z", "62.02A", "62.02B", "62.03Z", "62.09Z",
  "63.11Z", "63.12Z", "72.11Z", "72.19Z", "73.11Z", "73.12Z", "73.20Z", "70.22Z", "71.12B", "74.90B",
]);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson(url: string, init?: RequestInit, essais = 3): Promise<any> {
  for (let i = 0; i < essais; i++) {
    const r = await fetch(url, {
      ...init,
      headers: { Accept: "application/json", "User-Agent": "french-ai-at-work/0.1", ...(init?.headers ?? {}) },
    });
    if (r.status === 429 || r.status >= 500) {
      await pause(1000 * (i + 1));
      continue;
    }
    if (!r.ok) throw new Error(`${url.split("?")[0]} : HTTP ${r.status}`);
    return await r.json();
  }
  throw new Error(`${url.split("?")[0]} : indisponible après ${essais} essais`);
}

export function slugifier(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/&/g, " et ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "entreprise";
}

const pire = (feux: (Feu | null)[]): Feu | null =>
  feux.includes("rouge") ? "rouge" : feux.includes("orange") ? "orange" : feux.includes("vert") ? "vert" : null;

// ---------------------------------------------------------------------------
// 1. Existence (API Recherche d'entreprises)
// ---------------------------------------------------------------------------
async function rechercher(q: string, parPage = 5) {
  const url = `${API_RECHERCHE}?q=${encodeURIComponent(q)}&page=1&per_page=${parPage}`;
  const data = await getJson(url);
  return (data.results ?? []).map((e: any) => ({
    siren: e.siren,
    nom_complet: e.nom_complet,
    sigle: e.sigle,
    commune: e.siege?.libelle_commune,
    code_postal: e.siege?.code_postal,
    naf: e.activite_principale,
    date_creation: e.date_creation,
    etat_administratif: e.etat_administratif,
    tranche_effectif: e.tranche_effectif_salarie,
    categorie_entreprise: e.categorie_entreprise,
  }));
}

async function controleExistence(siren: string): Promise<{ c: Controle; unite: any | null }> {
  const url = `${API_RECHERCHE}?q=${siren}&page=1&per_page=1`;
  const source = "API Recherche d'entreprises (DINUM)";
  const data = await getJson(url);
  const unite = (data.results ?? []).find((e: any) => e.siren === siren) ?? null;
  if (!unite) {
    return { c: { controle: "existence", resultat: "rouge", detail: "SIREN introuvable", source, source_url: url }, unite };
  }
  const siege = unite.siege ?? {};
  const motifs: string[] = [];
  let feu: Feu = "vert";
  if (unite.etat_administratif !== "A") {
    feu = "rouge";
    motifs.push("unité légale cessée");
  }
  if (siege.code_pays_etranger || siege.libelle_pays_etranger) {
    feu = "rouge";
    motifs.push(`siège à l'étranger (${siege.libelle_pays_etranger ?? siege.code_pays_etranger})`);
  }
  if (feu !== "rouge") {
    if (unite.date_creation) {
      const ageMois = (Date.now() - new Date(unite.date_creation).getTime()) / (30.44 * 24 * 3600 * 1000);
      if (ageMois < 12) {
        feu = "orange";
        motifs.push("création de moins de 12 mois");
      }
    }
    if (unite.activite_principale && !NAF_EDITEUR.has(unite.activite_principale)) {
      feu = "orange";
      motifs.push(`code NAF atypique pour un éditeur (${unite.activite_principale})`);
    }
  }
  const detail = feu === "vert"
    ? `Unité légale active, siège en France (${siege.libelle_commune ?? "commune inconnue"})`
    : motifs.join(" ; ");
  return {
    c: {
      controle: "existence",
      resultat: feu,
      detail,
      donnees: {
        nom_complet: unite.nom_complet,
        etat_administratif: unite.etat_administratif,
        date_creation: unite.date_creation,
        activite_principale: unite.activite_principale,
        siege_commune: siege.libelle_commune,
      },
      source,
      source_url: `https://annuaire-entreprises.data.gouv.fr/entreprise/${siren}`,
    },
    unite,
  };
}

// ---------------------------------------------------------------------------
// 2. Procédures (API BODACC)
// ---------------------------------------------------------------------------
type Annonce = {
  id_annonce: string;
  date_parution: string | null;
  famille: string | null;
  type_annonce: string | null;
  nature_jugement: string | null;
  tribunal: string | null;
  url_annonce: string | null;
};

function parseJugement(j: unknown): any {
  if (!j) return null;
  if (typeof j === "object") return j;
  try {
    return JSON.parse(String(j));
  } catch {
    return null;
  }
}

async function annoncesBodacc(siren: string): Promise<{ annonces: Annonce[]; url: string }> {
  const where = encodeURIComponent(`registre like "${siren}"`);
  const url = `${API_BODACC}?where=${where}&order_by=dateparution%20desc&limit=100`;
  const data = await getJson(url);
  const annonces = (data.results ?? []).map((a: any): Annonce => {
    const j = parseJugement(a.jugement);
    return {
      id_annonce: String(a.id ?? `${a.publicationavis}-${a.parution}-${a.numeroannonce}`),
      date_parution: a.dateparution ?? null,
      famille: a.familleavis_lib ?? a.familleavis ?? null,
      type_annonce: a.typeavis_lib ?? a.typeavis ?? null,
      nature_jugement: j ? [j.famille, j.nature].filter(Boolean).join(" : ") || null : null,
      tribunal: a.tribunal ?? null,
      url_annonce: a.url_complete ?? null,
    };
  });
  return { annonces, url };
}

export function evaluerProcedures(annonces: Annonce[]): { feu: Feu; detail: string } {
  const txt = (a: Annonce) => `${a.famille ?? ""} ${a.nature_jugement ?? ""}`.toLowerCase();
  const radiation = annonces.find((a) => (a.famille ?? "").toLowerCase().includes("radiation"));
  // Les annonces sont triées de la plus récente à la plus ancienne.
  const procedures = annonces.filter((a) => (a.famille ?? "").toLowerCase().includes("procédure"));
  if (radiation) {
    return { feu: "rouge", detail: `Radiation publiée au BODACC le ${radiation.date_parution}` };
  }
  if (procedures.length === 0) {
    return { feu: "vert", detail: "Aucune annonce de procédure collective ni de radiation" };
  }
  const derniere = procedures[0];
  const t = txt(derniere);
  const date = derniere.date_parution;
  if (/cl[ôo]ture/.test(t) && /extinction du passif/.test(t)) {
    return { feu: "orange", detail: `Procédure clôturée pour extinction du passif (${date}) : revue humaine` };
  }
  if (/liquidation/.test(t)) {
    return { feu: "rouge", detail: `Liquidation judiciaire (${date}) : ${derniere.nature_jugement}` };
  }
  if (/plan de (sauvegarde|redressement)|arr[êe]tant le plan|homologu/.test(t)) {
    return { feu: "orange", detail: `Plan arrêté et en cours d'exécution (${date}) : ${derniere.nature_jugement}` };
  }
  if (/redressement|sauvegarde|ouverture/.test(t)) {
    return { feu: "rouge", detail: `Procédure collective ouverte (${date}) : ${derniere.nature_jugement}` };
  }
  return { feu: "orange", detail: `Annonce de procédure collective à examiner (${date}) : ${derniere.nature_jugement ?? derniere.type_annonce}` };
}

// ---------------------------------------------------------------------------
// 3. Santé financière (comptes publiés, ratios BCE/INPI)
// ---------------------------------------------------------------------------
export function evaluerFinances(finances: Record<string, { ca?: number | null; resultat_net?: number | null }> | null) {
  const exercices = Object.entries(finances ?? {})
    .map(([annee, f]) => ({ exercice: Number(annee), ca: f?.ca ?? null, resultat_net: f?.resultat_net ?? null }))
    .filter((e) => Number.isFinite(e.exercice))
    .sort((a, b) => b.exercice - a.exercice);
  if (exercices.length === 0) {
    return { feu: "orange" as Feu, detail: "Comptes non publiés (confidentiels ou non déposés)", exercices };
  }
  const dernier = exercices[0];
  const pertes = exercices.slice(0, 2).filter((e) => e.resultat_net !== null && e.resultat_net < 0).length;
  if (exercices.length >= 2 && pertes === 2) {
    return {
      feu: "orange" as Feu,
      detail: `Comptes publiés (dernier exercice ${dernier.exercice}) ; pertes sur les deux derniers exercices (indicatif)`,
      exercices,
    };
  }
  return { feu: "vert" as Feu, detail: `Comptes publiés, dernier exercice ${dernier.exercice}`, exercices };
}

// ---------------------------------------------------------------------------
// 4. INPI (facultatif : nécessite un compte data.inpi.fr)
// ---------------------------------------------------------------------------
let jetonInpi: string | null = null;
async function controleInpi(siren: string): Promise<Controle> {
  const username = Deno.env.get("INPI_USERNAME");
  const password = Deno.env.get("INPI_PASSWORD");
  const source = "API RNE (INPI)";
  if (!username || !password) {
    return { controle: "inpi", resultat: null, detail: "Non effectué : identifiants INPI non configurés", source };
  }
  try {
    if (!jetonInpi) {
      const r = await fetch(`${API_INPI}/sso/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (!r.ok) throw new Error(`connexion INPI : HTTP ${r.status}`);
      jetonInpi = (await r.json()).token;
    }
    const d = await getJson(`${API_INPI}/companies/${siren}/attachments`, {
      headers: { Authorization: `Bearer ${jetonInpi}` },
    });
    const bilans = (d.bilans ?? []) as any[];
    const publics = bilans.filter((b) => !b.confidentiality || b.confidentiality === "Public");
    const confidentiels = bilans.length - publics.length;
    return {
      controle: "inpi",
      resultat: publics.length > 0 ? "vert" : "orange",
      detail: `${bilans.length} dépôt(s) de comptes au RNE, dont ${confidentiels} confidentiel(s)`,
      donnees: bilans.map((b) => ({ date_cloture: b.dateCloture, confidentialite: b.confidentiality, type: b.typeBilan })),
      source,
      source_url: `https://data.inpi.fr/entreprises/${siren}`,
    };
  } catch (e) {
    return { controle: "inpi", resultat: null, detail: `Erreur INPI : ${(e as Error).message}`, source };
  }
}

// ---------------------------------------------------------------------------
// Orchestration et écriture en base
// ---------------------------------------------------------------------------
async function verifier(
  db: SupabaseClient,
  siren: string,
  opts: { nom_commercial?: string; site_web?: string } = {},
) {
  if (!/^\d{9}$/.test(siren)) throw new Error(`SIREN invalide : ${siren}`);
  const lot_id = crypto.randomUUID();
  const controles: Controle[] = [];

  const { c: existence, unite } = await controleExistence(siren);
  controles.push(existence);

  let annonces: Annonce[] = [];
  try {
    const r = await annoncesBodacc(siren);
    annonces = r.annonces;
    const ev = evaluerProcedures(annonces);
    controles.push({
      controle: "procedures",
      resultat: ev.feu,
      detail: ev.detail,
      donnees: { nombre_annonces: annonces.length },
      source: "API BODACC (DILA)",
      source_url: r.url,
    });
  } catch (e) {
    controles.push({ controle: "procedures", resultat: "orange", detail: `BODACC indisponible : ${(e as Error).message}`, source: "API BODACC (DILA)" });
  }

  const fin = evaluerFinances(unite?.finances ?? null);
  controles.push({
    controle: "sante_financiere",
    resultat: unite ? fin.feu : null,
    detail: unite ? fin.detail : "Non effectué : entreprise introuvable",
    donnees: fin.exercices,
    source: "Ratios financiers BCE/INPI via l'API Recherche d'entreprises",
  });

  controles.push(await controleInpi(siren));

  const feu_global = pire(controles.map((c) => c.resultat));
  const maintenant = new Date().toISOString();
  const dernier = fin.exercices[0];

  // Upsert de l'entreprise (les champs éditoriaux existants ne sont pas écrasés)
  const { data: existante } = await db.from("entreprise").select("id, slug, nom_commercial, statut, site_web")
    .eq("siren", siren).maybeSingle();
  const siege = unite?.siege ?? {};
  const nom = opts.nom_commercial ?? existante?.nom_commercial ?? unite?.nom_complet ?? siren;
  let slug = existante?.slug ?? slugifier(nom);
  if (!existante) {
    const { data: doublon } = await db.from("entreprise").select("id").eq("slug", slug).maybeSingle();
    if (doublon) slug = `${slug}-${siren.slice(-4)}`;
  }
  const ligne: Record<string, unknown> = {
    siren,
    slug,
    nom_commercial: nom,
    denomination: unite?.nom_raison_sociale ?? unite?.nom_complet ?? null,
    nature_juridique: unite?.nature_juridique ?? null,
    siege_siret: siege.siret ?? null,
    siege_commune: siege.libelle_commune ?? null,
    siege_code_postal: siege.code_postal ?? null,
    siege_departement: siege.departement ?? null,
    siege_region: siege.region ?? null,
    code_naf: unite?.activite_principale ?? null,
    libelle_naf: unite?.libelle_activite_principale ?? null,
    date_creation: unite?.date_creation ?? null,
    tranche_effectif: unite?.tranche_effectif_salarie ?? null,
    annee_effectif: unite?.annee_tranche_effectif_salarie ? Number(unite.annee_tranche_effectif_salarie) : null,
    categorie_entreprise: unite?.categorie_entreprise ?? null,
    etat_administratif: unite?.etat_administratif ?? null,
    site_web: opts.site_web ?? existante?.site_web ?? null,
    feu_global,
    derniere_verification: maintenant,
    comptes_publies: fin.exercices.length > 0,
    tranche_ca: null,
    exercice_ca: dernier?.exercice ?? null,
  };
  // Suspension automatique d'une fiche publiée dont un contrôle passe au rouge
  if (existante?.statut === "publiee" && feu_global === "rouge") {
    ligne.statut = "suspendue";
    ligne.statut_motif = `Suspension automatique : ${controles.filter((c) => c.resultat === "rouge").map((c) => c.detail).join(" ; ")}`;
  } else if (!existante) {
    ligne.statut = "detectee";
  }
  const { data: ent, error: errEnt } = await db.from("entreprise").upsert(ligne, { onConflict: "siren" })
    .select("id").single();
  if (errEnt) throw new Error(`écriture entreprise : ${errEnt.message}`);
  const entreprise_id = ent.id as string;

  // Tranche de CA calculée en base (fonction public.tranche_ca)
  if (dernier?.ca !== null && dernier?.ca !== undefined) {
    const { data: tranche } = await db.rpc("tranche_ca", { montant: Math.round(dernier.ca) });
    await db.from("entreprise").update({ tranche_ca: tranche }).eq("id", entreprise_id);
  }

  const erreurs: string[] = [];
  const { error: e1 } = await db.from("verification").insert(
    controles.map((c) => ({ ...c, entreprise_id, lot_id, donnees: c.donnees ?? null })),
  );
  if (e1) erreurs.push(`verification : ${e1.message}`);

  if (fin.exercices.length) {
    const { error: e2 } = await db.from("finances").upsert(
      fin.exercices.map((f) => ({
        entreprise_id,
        exercice: f.exercice,
        chiffre_affaires: f.ca === null ? null : Math.round(f.ca),
        resultat_net: f.resultat_net === null ? null : Math.round(f.resultat_net),
        source: "Ratios financiers BCE/INPI (API Recherche d'entreprises)",
        date_collecte: maintenant,
      })),
      { onConflict: "entreprise_id,exercice" },
    );
    if (e2) erreurs.push(`finances : ${e2.message}`);
  }

  if (annonces.length) {
    const { error: e3 } = await db.from("bodacc_annonce").upsert(
      annonces.map((a) => ({ ...a, entreprise_id, date_collecte: maintenant })),
      { onConflict: "id_annonce" },
    );
    if (e3) erreurs.push(`bodacc_annonce : ${e3.message}`);
  }

  return {
    siren,
    entreprise_id,
    nom: nom,
    feu_global,
    controles: controles.map(({ controle, resultat, detail }) => ({ controle, resultat, detail })),
    erreurs,
  };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erreur: "Méthode non autorisée" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const cle = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY");
  if (!cle) return json({ erreur: "Clé de service indisponible" }, 500);
  const db = createClient(url, cle, { auth: { persistSession: false } });

  const jeton = req.headers.get("x-faw-jeton") ?? "";
  const { data: valide, error: errJeton } = await db.rpc("jeton_valide", { jeton });
  if (errJeton || valide !== true) return json({ erreur: "Non autorisé" }, 401);

  let corps: any;
  try {
    corps = await req.json();
  } catch {
    return json({ erreur: "Corps JSON attendu" }, 400);
  }

  try {
    switch (corps.action) {
      case "rechercher":
        return json({ q: corps.q, candidats: await rechercher(String(corps.q ?? ""), corps.par_page ?? 5) });
      case "verifier":
        return json(await verifier(db, String(corps.siren), corps));
      case "verifier_lot": {
        const sirens: string[] = (corps.sirens ?? []).slice(0, 20);
        const resultats = [];
        for (const s of sirens) {
          try {
            resultats.push(await verifier(db, s));
          } catch (e) {
            resultats.push({ siren: s, erreur: (e as Error).message });
          }
          await pause(400); // API Recherche d'entreprises : 7 appels par seconde maximum
        }
        return json({ resultats });
      }
      case "reverifier_publiees": {
        const { data } = await db.from("entreprise").select("siren").in("statut", ["publiee", "suspendue"])
          .order("derniere_verification", { ascending: true, nullsFirst: true }).limit(40);
        const resultats = [];
        for (const { siren } of data ?? []) {
          try {
            const r = await verifier(db, siren);
            resultats.push({ siren, feu_global: r.feu_global });
          } catch (e) {
            resultats.push({ siren, erreur: (e as Error).message });
          }
          await pause(400);
        }
        return json({ resultats });
      }
      default:
        return json({ erreur: "Action inconnue" }, 400);
    }
  } catch (e) {
    return json({ erreur: (e as Error).message }, 500);
  }
});
