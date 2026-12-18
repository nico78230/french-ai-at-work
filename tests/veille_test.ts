// Tests unitaires de la veille (lecture des flux et score), sans appel réseau : deno test tests/
import { assert, assertEquals } from "jsr:@std/assert@1";
import { lireFlux, nettoyer, normaliserUrl, scorer } from "../supabase/functions/collecter-veille/regles.ts";

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
<channel><title>Média test</title>
<item><title><![CDATA[La start-up lyonnaise Exemple lève 3 millions d'euros pour son IA de comptabilité]]></title>
<link>https://media.test/article-1?utm_source=rss&amp;id=4</link>
<description><![CDATA[<p>Son logiciel aide les PME &amp; TPE à automatiser la saisie&nbsp;comptable.</p>]]></description>
<pubDate>Thu, 17 Dec 2026 08:00:00 +0100</pubDate></item>
<item><title>Météo du week-end</title><link>https://media.test/meteo</link></item>
</channel></rss>`;

const ATOM = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom"><title>Flux Atom</title>
<entry><title>Nvidia ouvre un datacenter</title>
<link rel="alternate" href="https://atom.test/a"/><updated>2026-12-16T10:00:00Z</updated>
<summary>Des GPU pour l'IA générative.</summary></entry></feed>`;

Deno.test("lecture RSS 2.0 : titre, lien sans utm, extrait nettoyé, date ISO", () => {
  const { titre_flux, articles } = lireFlux(RSS);
  assertEquals(titre_flux, "Média test");
  assertEquals(articles.length, 2);
  assertEquals(articles[0].url, "https://media.test/article-1?id=4");
  assertEquals(articles[0].extrait, "Son logiciel aide les PME & TPE à automatiser la saisie comptable.");
  assertEquals(articles[0].date_publication, "2026-12-17T07:00:00.000Z");
});

Deno.test("lecture Atom", () => {
  const { articles } = lireFlux(ATOM);
  assertEquals(articles[0].url, "https://atom.test/a");
  assertEquals(articles[0].date_publication, "2026-12-16T10:00:00.000Z");
});

Deno.test("format inconnu : erreur", () => {
  let erreur = false;
  try {
    lireFlux("<html><body>pas un flux</body></html>");
  } catch {
    erreur = true;
  }
  assert(erreur);
});

Deno.test("score : article hors IA écarté", () => {
  assertEquals(scorer("Météo du week-end", "Soleil sur Paris").score, 0);
});

Deno.test("score : éditeur français d'IA pour PME mieux classé que l'infrastructure", () => {
  const { articles } = lireFlux(RSS);
  const pme = scorer(articles[0].titre, articles[0].extrait);
  const infra = scorer("Nvidia ouvre un datacenter", "Des GPU pour l'IA générative.");
  assert(pme.score >= 70, `score PME ${pme.score}`);
  assert(infra.score < 40, `score infra ${infra.score}`);
  assert(pme.mots_cles.includes("lyonnaise"));
});

Deno.test("mots entiers : « ia » ne se déclenche pas dans « social »", () => {
  assertEquals(scorer("Réseau social et média", null).score, 0);
});

Deno.test("nettoyage : troncature à 500 caractères", () => {
  assert(nettoyer("mot ".repeat(300)).length <= 500);
  assertEquals(normaliserUrl("javascript:alert(1)"), null);
});

Deno.test("élision : « l'IA » et « d’IA » sont reconnus", () => {
  assert(scorer("Capital-risque : l'IA fait le tri", null).score > 0);
  assert(scorer("Les agents d’IA coûtent plus que prévu", null).score > 0);
  assert(scorer("Levée de 2 millions d'euros pour une IA RH", null).mots_cles.includes("millions d'euros"));
});

Deno.test("média spécialisé IA : article retenu même sans le mot « IA »", () => {
  assertEquals(scorer("Un modèle de 35 milliards de paramètres", null).score, 0);
  assert(scorer("Un modèle de 35 milliards de paramètres", null, true).score > 0);
});

Deno.test("jeune pousse française en levée : au-dessus du seuil de la file (40)", () => {
  const s = scorer(
    "BLYNT lève 5,6 millions d’euros pour apprendre aux agents vocaux le langage des métiers",
    "La jeune pousse veut permettre aux entreprises d’adapter leurs modèles de reconnaissance vocale. DAPHNI mène ce tour de pré-amorçage.",
  );
  assert(s.score >= 50, `score ${s.score}`);
});
