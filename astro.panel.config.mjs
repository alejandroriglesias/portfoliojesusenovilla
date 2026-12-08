// Panel de Keystatic en local (npm run panel → http://localhost:4323/keystatic).
// Sin el adaptador de Cloudflare: con él, en desarrollo, las rutas del panel
// fallan («exports is not defined» en el runner de workerd). La web pública
// también se ve aquí, pero la que vale para comprobar la publicación es npm run dev.
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import markdoc from '@astrojs/markdoc';
import keystatic from '@keystatic/astro';

export default defineConfig({
  site: 'https://jesusenovilla.com',
  output: 'static',
  integrations: [react(), markdoc(), keystatic()],
  trailingSlash: 'never',
  build: { format: 'file' },
  server: { port: 4323 },
});
