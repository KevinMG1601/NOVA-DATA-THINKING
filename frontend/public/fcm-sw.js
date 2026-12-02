function payloadFrom(event) {
  if (!event.data) return {};
  try {
    return event.data.json();
  } catch {
    return {};
  }
}

function pickText(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim() && !/^carbones(\s+app)?$/i.test(value.trim())) {
      return value.trim();
    }
  }
  return '';
}

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    const payload = payloadFrom(event);
    const data = payload.data && typeof payload.data === 'object' ? payload.data : {};
    const notification = payload.notification && typeof payload.notification === 'object' ? payload.notification : {};
    const title = pickText(notification.title, data.title, payload.title) || 'Aviso';
    const body = pickText(notification.body, data.body, payload.body);
    const url = pickText(data.url, payload.url, notification.click_action) || '/app/notificaciones';
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows.some((client) => client.focused)) return;
    await self.registration.showNotification(title, {
      body,
      tag: url,
      renotify: false,
      data: { url },
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data && event.notification.data.url
    ? event.notification.data.url
    : '/app/notificaciones';
  event.waitUntil((async () => {
    const url = new URL(target, self.location.origin).href;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        await client.focus();
        if ('navigate' in client) await client.navigate(url);
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
