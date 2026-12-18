// Règles de feux (vert / orange / rouge), sans appel réseau : testables isolément.

export type Feu = "vert" | "orange" | "rouge";

export type Annonce = {
  id_annonce: string;
  date_parution: string | null;
  famille: string | null;
  type_annonce: string | null;
  nature_jugement: string | null;
  tribunal: string | null;
  url_annonce: string | null;
};

export function slugifier(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/&/g, " et ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "entreprise";
}

export const pire = (feux: (Feu | null)[]): Feu | null =>
  feux.includes("rouge") ? "rouge" : feux.includes("orange") ? "orange" : feux.includes("vert") ? "vert" : null;

export function evaluerProcedures(annonces: Annonce[]): { feu: Feu; detail: string } {
  const txt = (a: Annonce) => `${a.famille ?? ""} ${a.nature_jugement ?? ""}`.toLowerCase();
  const radiation = annonces.find((a) => (a.famille ?? "").toLowerCase().includes("radiation"));
  // Les annonces sont triées de la plus récente à la plus ancienne.
  const procedures = annonces.filter((a) => (a.famille ?? "").toLowerCase().includes("procédure"));
  if (procedures.length === 0 && radiation) {
    // Une radiation peut viser un établissement secondaire : la cessation de l'unité légale
    // est sanctionnée par le contrôle d'existence (SIRENE) ; ici, revue humaine.
    return { feu: "orange", detail: `Radiation publiée au BODACC le ${radiation.date_parution} : à examiner` };
  }
  if (procedures.length === 0) {
    return { feu: "vert", detail: "Aucune annonce de procédure collective ni de radiation" };
  }
  const derniere = procedures[0];
  const t = txt(derniere);
  const date = derniere.date_parution;
  // Procédure ancienne (plus de 5 ans) : sans incidence sur le feu, mais mentionnée.
  if (date && Date.now() - new Date(date).getTime() > 5 * 365.25 * 24 * 3600 * 1000) {
    return { feu: "vert", detail: `Aucune procédure depuis 5 ans (dernière annonce de procédure : ${date})` };
  }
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
  return {
    feu: "orange",
    detail: `Annonce de procédure collective à examiner (${date}) : ${
      derniere.nature_jugement ?? derniere.type_annonce
    }`,
  };
}

export function evaluerFinances(finances: Record<string, { ca?: number | null; resultat_net?: number | null }> | null) {
  const exercices = Object.entries(finances ?? {})
    .map(([annee, f]) => ({ exercice: Number(annee), ca: f?.ca ?? null, resultat_net: f?.resultat_net ?? null }))
    .filter((e) => Number.isFinite(e.exercice))
    .sort((a, b) => b.exercice - a.exercice);
  if (exercices.length === 0) {
    return {
      feu: "orange" as Feu,
      detail: "Comptes non publiés (confidentiels ou non déposés)",
      exercices,
      perimes: false,
    };
  }
  const dernier = exercices[0];
  // Comptes déposés en N+1 : en 2026, le dernier exercice attendu est 2025 (tolérance d'un an).
  const anneeLimite = new Date().getFullYear() - 3;
  if (dernier.exercice <= anneeLimite) {
    return {
      feu: "orange" as Feu,
      detail: `Derniers comptes publiés : exercice ${dernier.exercice} (comptes ultérieurs non publiés)`,
      exercices,
      perimes: true,
    };
  }
  const pertes = exercices.slice(0, 2).filter((e) => e.resultat_net !== null && e.resultat_net < 0).length;
  if (exercices.length >= 2 && pertes === 2) {
    return {
      feu: "orange" as Feu,
      detail:
        `Comptes publiés (dernier exercice ${dernier.exercice}) ; pertes sur les deux derniers exercices (indicatif)`,
      exercices,
      perimes: false,
    };
  }
  return {
    feu: "vert" as Feu,
    detail: `Comptes publiés, dernier exercice ${dernier.exercice}`,
    exercices,
    perimes: false,
  };
}
