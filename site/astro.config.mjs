import { defineConfig } from 'astro/config';

// Site statique : toutes les pages sont générées au moment de la construction,
// à partir des fiches publiées dans Supabase (voir src/lib/donnees.ts).
export default defineConfig({
  site: 'https://frenchaiatwork.com',
  trailingSlash: 'always',
  build: { format: 'directory' },
});
