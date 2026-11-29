// Service worker do Escalare Chamados no celular.
// Deixa o app instalável na tela inicial e mostra as notificações push
// (o envio pelo Supabase entra na próxima etapa).

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { corpo: e.data && e.data.text() }; }
  const titulo = d.titulo || 'Escalare Chamados';
  e.waitUntil(self.registration.showNotification(titulo, {
    body: d.corpo || '',
    icon: 'icone-192.png',
    badge: 'icone-192.png',
    tag: d.chamado ? `chamado-${d.chamado}` : undefined,
    data: { url: d.chamado ? `./#/chamado/${d.chamado}` : './' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil((async () => {
    const abertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of abertas) { if ('focus' in c) { c.navigate(url); return c.focus(); } }
    return self.clients.openWindow(url);
  })());
});
