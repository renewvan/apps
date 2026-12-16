import { defineConfig } from 'vite-plus'

// One file for Node, with every dependency inside (`@renewvan/core` is TypeScript source and mqtt
// is bundled too), so the image needs no node_modules.
export default defineConfig({
  build: {
    ssr: 'src/main.ts',
    target: 'node22',
    outDir: 'dist',
    rollupOptions: { output: { entryFileNames: 'main.js' } },
  },
  ssr: { noExternal: true },
})
