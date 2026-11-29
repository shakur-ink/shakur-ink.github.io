import { defineConfig } from 'vite';
import { renderContent } from './src/content.js';
import { SHOP } from './src/config.js';

// robots.txt and sitemap.xml follow SHOP.url, so changing the domain updates both.
function crawlFiles() {
  return {
    name: 'crawl-files',
    apply: 'build',
    generateBundle() {
      const sitemap = SHOP.url ? new URL('sitemap.xml', SHOP.url).href : '';
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\n${sitemap ? `\nSitemap: ${sitemap}\n` : ''}` });
      if (!SHOP.url) return;
      const today = new Date().toISOString().slice(0, 10);
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SHOP.url}</loc><lastmod>${today}</lastmod></url>
</urlset>
` });
    },
  };
}

export default defineConfig({
  plugins: [crawlFiles(), {
    name: 'studio-content',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const content = renderContent();
        return html.replace(/<!--@(\w+)-->/g, (_, key) => {
          if (!(key in content)) throw new Error(`Unknown studio template: ${key}`);
          return content[key];
        }).replaceAll('{{wa}}', content.wa).replaceAll('{{storeWa}}', content.storeWa);
      },
    },
  }],
  build: { chunkSizeWarningLimit: 900 },
});
