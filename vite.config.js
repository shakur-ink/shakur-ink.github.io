import { defineConfig } from 'vite';
import { renderContent } from './src/content.js';

export default defineConfig({
  plugins: [{
    name: 'studio-content',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const content = renderContent();
        return html.replace(/<!--@(\w+)-->/g, (_, key) => {
          if (!(key in content)) throw new Error(`Unknown studio template: ${key}`);
          return content[key];
        }).replaceAll('{{wa}}', content.wa).replaceAll('{{storeWa}}', content.storeWa)
          .replaceAll('{{privateWa}}', content.privateWa);
      },
    },
  }],
  build: { chunkSizeWarningLimit: 900 },
});
