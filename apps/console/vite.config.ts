import { noStyleElements } from '@iraven/odin-ui/vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { readFile } from 'node:fs/promises';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

// The mail preview shows the templates without their style blocks, which the content policy would
// refuse. They are left out of the bundle, so that it holds no text that could make one.
const mailWithoutStyles: Plugin = {
  name: 'odin:mail-without-styles',
  enforce: 'pre',
  async load(id) {
    if (!/\/mail\/[a-z]+\/[a-z_]+\.html\?raw$/.test(id)) return;
    const html = await readFile(id.slice(0, -'?raw'.length), 'utf8');
    return `export default ${JSON.stringify(html.replace(/<style[\s\S]*?<\/style>/g, ''))}`;
  },
};

export default defineConfig({
  base: '/console/',
  plugins: [mailWithoutStyles, noStyleElements(), react(), tailwindcss()],
  // One copy each, or a component of @iraven/odin-ui does not see the page's own.
  resolve: { dedupe: ['react', 'react-dom', 'react-router'] },
});
