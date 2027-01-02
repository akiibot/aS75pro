import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';

// Service worker for the installed app: caches every built file, so it opens with no
// server running. A reload while online shows a rebuilt app at once; its offline copy
// takes over once all app windows have been closed.
const offline = (): Plugin => ({
  name: 'offline', apply: 'build', enforce: 'post',
  generateBundle(_, bundle) {
    const files = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', ...Object.keys(bundle).filter((f) => f !== 'index.html')];
    const version = Date.now().toString(36);
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: `
const CACHE = 's75studio-${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('s75studio-') && k !== CACHE).map((k) => caches.delete(k))))));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? './' : e.request;
  const cached = () => caches.open(CACHE).then((c) => c.match(key, { ignoreVary: true }));
  // The page itself comes from the network when there is one, so a reload shows the latest version.
  e.respondWith(e.request.mode === 'navigate'
    ? fetch(e.request).then((r) => (r.ok ? r : cached().then((hit) => hit || r)), () => cached())
    : cached().then((hit) => hit || fetch(e.request)));
});
` });
  },
});

export default defineConfig({
  base: './',
  plugins: [preact(), offline()],
  server: { host: '127.0.0.1', port: 5175, strictPort: true },
  // Same address as development, so saved profiles and keyboard permission carry over.
  preview: { host: '127.0.0.1', port: 5175, strictPort: true },
});
