// Firebase Cloud Messaging service worker
// This file MUST be served from the root scope.
importScripts('https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyBlXMGS7pUh5JYCjKt4jfQsd0teqze1DB8",
  authDomain: "iostest-5a2eb.firebaseapp.com",
  projectId: "iostest-5a2eb",
  messagingSenderId: "1081038863934",
  appId: "1:1081038863934:web:eeea43b8c062a038959b6f",
});

const messaging = firebase.messaging();

// Background messages: show OS-level notification
messaging.onBackgroundMessage((payload) => {
  const data = payload.data || {};
  const title = (payload.notification && payload.notification.title) || data.title || 'Notification';
  const body = (payload.notification && payload.notification.body) || data.body || '';
  const url = data.url || '/';
  const tag = data.tag || data.dedup_key || `fcm-${Date.now()}`;

  return self.registration.showNotification(title, {
    body,
    icon: data.icon || '/placeholder.svg',
    badge: '/placeholder.svg',
    tag,
    renotify: true,
    requireInteraction: false,
    data: { url, ...data },
    vibrate: [200, 100, 200],
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) client.navigate(url);
          return;
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});
