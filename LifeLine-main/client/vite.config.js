import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

function staticServiceWorker() {
  return {
    name: 'lifeline-static-service-worker',
    apply: 'build',
    generateBundle: {
      order: 'post',
      async handler(_options, bundle) {
        const readPublic = (file) => readFile(new URL(`./public/${file}`, import.meta.url));
        const manifest = await readPublic('manifest.webmanifest');
        const template = await readPublic('service-worker.js');
        const shell = bundle['index.html'].source;
        const publicAssets = Object.fromEntries(await Promise.all(
          JSON.parse(manifest).icons.map(async ({ src }) => [src, await readPublic(src)]),
        ));
        const files = { 'index.html': shell, 'manifest.webmanifest': manifest, ...publicAssets };
        for (const [name, output] of Object.entries(bundle)) {
          if (name.startsWith('assets/') && /\.(js|css|png|svg|webp|avif|jpe?g|gif|woff2?)$/.test(name)) {
            files[name] = output.type === 'chunk' ? output.code : output.source;
          }
        }
        const assets = Object.keys(files).sort().map((path) => ({
          path,
          integrity: `sha256-${createHash('sha256').update(files[path]).digest('base64')}`,
        }));
        const version = createHash('sha256').update(template).update(JSON.stringify(assets)).digest('hex');
        this.emitFile({
          type: 'asset',
          fileName: 'service-worker.js',
          source: template.toString().replace('/* build data */ null', JSON.stringify({ version, assets })),
        });
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const { API_PROXY_TARGET: target = 'http://127.0.0.1:3001' } =
    loadEnv(mode, process.cwd(), 'API_PROXY_TARGET');
  const proxy = { '/api': { target } };

  return {
    plugins: [react(), staticServiceWorker()],
    server: { port: 5173, strictPort: true, proxy },
    preview: { port: 4173, strictPort: true, proxy },
  };
});
