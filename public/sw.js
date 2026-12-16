const prefix = "augurai-shell-";
const version = new URL(self.location.href).searchParams.get("v");
const cacheName = prefix + version;
const shell = "/offline";

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const page = await fetch(shell, { cache: "reload", credentials: "omit" });
    if (!page.ok || page.redirected) throw new Error("Offline shell unavailable");
    // Next fingerprints scripts and styles on each build. Only collect the
    // public shell's dependencies, never assets from a signed-in navigation.
    const html = await page.clone().text();
    const assets = new Set(["/icon.svg", "/icon-192.png", "/icon-512.png", "/manifest.json"]);
    for (const match of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)) {
      assets.add(match[1]);
    }
    const cache = await caches.open(cacheName);
    await cache.addAll([...assets].map(url => new Request(url, { credentials: "omit" })));
    await cache.put(shell, page);
  })());
});

// Wait for old windows to close before replacing their shell. Never reload
// an open form to activate an update.
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") {
    // A real HTTP response, including a redirect or role denial, always wins.
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(shell)) || Response.error();
    }));
  } else if (url.pathname.startsWith("/_next/static/") || url.pathname === "/icon.svg") {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(request)) || fetch(request);
    })());
  }
});
