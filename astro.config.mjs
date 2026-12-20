import { defineConfig } from 'astro/config';
import node from '@astrojs/node';

export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  server: { port: 4321 },
  vite: {
    // sharp & prisma adalah paket native, jangan di-bundle
    ssr: { external: ['sharp', '@prisma/client'] },
  },
});
