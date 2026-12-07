/* Borgmästaren – service worker: spelet går att spela offline och att installera som app.
 *
 * VERSION: höj den vid varje ny release (t.ex. '1.0.1'). Då installeras en ny service worker
 * som hämtar alla filer på nytt och raderar cachen från den gamla versionen. Spelare som har
 * spelet öppet får en notis och kan ladda om, och de som går till huvudmenyn får den nya
 * versionen direkt.
 *
 * Filerna hämtas alltid från nätet först, och cachen används bara när nätet inte svarar.
 * Därför får den som är online alltid de senaste filerna, även om man glömmer att höja VERSION.
 */
'use strict';

const VERSION = '1.0.0';
const CACHE = 'borgmastaren-' + VERSION;
const PREFIX = 'borgmastaren-';
// Hur länge nätet får ta innan cachen används (dålig uppkoppling)
const NET_TIMEOUT = 4000;
// Filer som inte står i index.html men behövs offline
const EXTRA = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];

/** Alla lokala filer som index.html laddar (skript, stilmall, ikoner). Listan följer med automatiskt när nya filer läggs till. */
async function filesToCache() {
  const res = await fetch('index.html', { cache: 'reload' });
  if (!res.ok) throw new Error('index.html kunde inte hämtas');
  const html = await res.text();
  const files = new Set(EXTRA);
  for (const m of html.matchAll(/\s(?:src|href)="([^"#?:]+)"/g)) files.add(m[1]);
  return [...files];
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const files = await filesToCache();
      // cache: 'reload' går förbi webbläsarens vanliga cache, så att den nya versionen inte blandas med gamla filer
      await Promise.all(
        files.map(async (f) => {
          const res = await fetch(f, { cache: 'reload' });
          if (!res.ok) throw new Error(f + ' kunde inte hämtas (' + res.status + ')');
          await cache.put(f, res);
        })
      );
      // Filerna hämtas från nätet först, så den nya versionen kan ta över direkt utan att sidor som är öppna går sönder
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'version' && event.source) event.source.postMessage({ type: 'version', version: VERSION });
});

/** Nätet först (med tidsgräns), annars cachen. Lyckade svar sparas i cachen så att den alltid är så färsk som möjligt. */
async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  const net = fetch(request, { cache: 'no-cache' }).then((res) => {
    if (res.ok && res.type === 'basic') cache.put(request, res.clone());
    return res;
  });
  // Om cachen svarar först ska ett senare nätfel inte loggas som ett ohanterat fel
  net.catch(() => {});
  const timeout = new Promise((resolve) => setTimeout(resolve, NET_TIMEOUT));
  try {
    const res = await Promise.race([net, timeout]);
    if (res) return res;
  } catch (e) {
    // Offline – vi använder cachen nedan
  }
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  if (request.mode === 'navigate') {
    const page = (await cache.match('index.html')) || (await cache.match('./'));
    if (page) return page;
  }
  // Inget i cachen: vänta in nätet (som kan vara långsamt) eller ge upp
  return net;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Bara spelets egna filer. Service workern själv kontrolleras av webbläsaren.
  if (url.origin !== self.location.origin || url.pathname.endsWith('/sw.js')) return;
  event.respondWith(networkFirst(req));
});
