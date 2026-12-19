import type { APIRoute } from 'astro';
import { chargerDonnees } from '../lib/donnees';

export const GET: APIRoute = async ({ site }) => {
  const { indexable } = await chargerDonnees();
  const corps = !indexable
    ? 'User-agent: *\nDisallow: /\n'
    : `User-agent: *\nAllow: /\n\nSitemap: ${new URL('/sitemap.xml', site)}\n`;
  return new Response(corps, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
