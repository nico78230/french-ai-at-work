// French AI at Work : collecte de la veille (flux RSS/Atom propres au projet).
//
// Actions (corps JSON) :
//   { "action": "tester", "url": "https://…/feed", "sujet_ia"?: true }   -> lit un flux et renvoie ses 10 premiers articles scorés, sans écriture
//   { "action": "tester_sources" }                      -> teste toutes les sources enregistrées (actives ou non), sans écriture d'articles
//   { "action": "collecter", "jours"?: 30 }             -> collecte les sources actives et enregistre les articles qui mentionnent l'IA
//
// Seuls le lien, le titre, le média, la date, un extrait de 500 caractères au plus et le score sont conservés.
// Authentification : en-tête x-faw-jeton, comparé au secret du coffre par public.jeton_valide().

import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { type Article, lireFlux, scorer } from "./regles.ts";

type Source = {
  id: string;
  code: string;
  nom: string;
  url_flux: string;
  langue: string;
  categorie: string;
  erreurs_consecutives: number;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });

async function telecharger(url: string): Promise<string> {
  const r = await fetch(url, {
    headers: {
      Accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5",
      "User-Agent": "Mozilla/5.0 (compatible; french-ai-at-work-veille/0.1)",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const texte = await r.text();
  if (texte.length > 5_000_000) throw new Error("Flux trop volumineux");
  return texte;
}

async function tester(url: string, sujetIa = false) {
  const { titre_flux, articles } = lireFlux(await telecharger(url));
  const datees = articles.map((a) => a.date_publication).filter(Boolean).sort() as string[];
  return {
    url,
    titre_flux,
    nb_articles: articles.length,
    plus_recent: datees.at(-1) ?? null,
    nb_mentionnant_ia: articles.filter((a) => scorer(a.titre, a.extrait, sujetIa).score > 0).length,
    exemples: articles.slice(0, 10).map((a) => ({
      titre: a.titre,
      date: a.date_publication,
      ...scorer(a.titre, a.extrait, sujetIa),
    })),
  };
}

async function collecterSource(db: SupabaseClient, s: Source, depuis: number) {
  let articles: Article[];
  try {
    articles = lireFlux(await telecharger(s.url_flux)).articles;
  } catch (e) {
    const statut = `Erreur : ${(e as Error).message}`;
    await db.from("source_veille").update({
      derniere_collecte: new Date().toISOString(),
      dernier_statut: statut,
      dernier_nb_articles: 0,
      erreurs_consecutives: s.erreurs_consecutives + 1,
    }).eq("id", s.id);
    return { source: s.code, erreur: statut };
  }
  const lignes = articles
    .filter((a) => !a.date_publication || new Date(a.date_publication).getTime() >= depuis)
    .map((a) => ({ a, ...scorer(a.titre, a.extrait, s.categorie === "ia") }))
    .filter((x) => x.score > 0)
    .map(({ a, score, mots_cles }) => ({
      url: a.url,
      titre: a.titre,
      extrait: a.extrait,
      date_publication: a.date_publication,
      media: s.nom,
      source_id: s.id,
      langue: s.langue,
      score_pertinence: score,
      mots_cles,
    }));
  let nouveaux = 0;
  if (lignes.length > 0) {
    const { data, error } = await db.from("signal_veille").upsert(lignes, { onConflict: "url", ignoreDuplicates: true })
      .select("id");
    if (error) throw new Error(`${s.code} : ${error.message}`);
    nouveaux = data?.length ?? 0;
  }
  await db.from("source_veille").update({
    derniere_collecte: new Date().toISOString(),
    dernier_statut: `OK : ${articles.length} articles lus, ${lignes.length} sur l'IA, ${nouveaux} nouveaux`,
    dernier_nb_articles: articles.length,
    erreurs_consecutives: 0,
  }).eq("id", s.id);
  return { source: s.code, lus: articles.length, ia: lignes.length, nouveaux };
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
      case "tester": {
        const cible = String(corps.url ?? "");
        if (!/^https:\/\//.test(cible)) return json({ erreur: "URL https attendue" }, 400);
        try {
          return json(await tester(cible, corps.sujet_ia === true));
        } catch (e) {
          return json({ url: cible, erreur: (e as Error).message });
        }
      }
      case "tester_sources": {
        const { data, error } = await db.from("source_veille").select("code, url_flux, categorie").order("code");
        if (error) throw error;
        const resultats = await Promise.all((data ?? []).map(async (s) => {
          try {
            const t = await tester(s.url_flux, s.categorie === "ia");
            return { code: s.code, nb_articles: t.nb_articles, plus_recent: t.plus_recent, nb_ia: t.nb_mentionnant_ia };
          } catch (e) {
            return { code: s.code, erreur: (e as Error).message };
          }
        }));
        return json({ resultats });
      }
      case "collecter": {
        const jours = Math.min(90, Math.max(1, Number(corps.jours ?? 30)));
        const depuis = Date.now() - jours * 24 * 3600 * 1000;
        const { data, error } = await db.from("source_veille")
          .select("id, code, nom, url_flux, langue, categorie, erreurs_consecutives").eq("active", true);
        if (error) throw error;
        const resultats = await Promise.all((data ?? []).map((s) => collecterSource(db, s as Source, depuis)));
        return json({ sources: resultats.length, resultats });
      }
      default:
        return json({ erreur: "Action inconnue" }, 400);
    }
  } catch (e) {
    return json({ erreur: (e as Error).message }, 500);
  }
});
