import type { APIRoute } from 'astro';
import { chargerDonnees } from '../lib/donnees';
import { chemins } from '../lib/i18n';
import type { Langue } from '../lib/types';

export const GET: APIRoute = async ({ site }) => {
  const { fiches, taxonomie } = await chargerDonnees();
  const paires: [(l: Langue) => string, string?][] = [
    [chemins.accueil], [chemins.catalogue], [chemins.methode], [chemins.aPropos], [chemins.proposer], [chemins.mentions],
    ...taxonomie.fonctions.map((t) => [(l: Langue) => chemins.fonction(l, t.code)] as [(l: Langue) => string]),
    ...taxonomie.secteurs.filter((t) => t.code !== 'tous')
      .map((t) => [(l: Langue) => chemins.secteur(l, t.code)] as [(l: Langue) => string]),
    ...fiches.map((f) => [(l: Langue) => chemins.fiche(l, f.slug), f.majLe.slice(0, 10)] as [(l: Langue) => string, string]),
  ];
  const abs = (p: string) => new URL(p, site).href;
  const urls = paires.flatMap(([c, mod]) =>
    (['fr', 'en'] as Langue[]).map((l) =>
      `<url><loc>${abs(c(l))}</loc>${mod ? `<lastmod>${mod}</lastmod>` : ''}` +
      `<xhtml:link rel="alternate" hreflang="fr" href="${abs(c('fr'))}"/>` +
      `<xhtml:link rel="alternate" hreflang="en" href="${abs(c('en'))}"/></url>`
    )
  );
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
