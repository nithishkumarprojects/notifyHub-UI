/* global firebase */
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyAAM8AdqUTUqT3ZNhmBy9wH22qjZ2QI1JQ',
  authDomain: 'notifyhub-3fb68.firebaseapp.com',
  projectId: 'notifyhub-3fb68',
  storageBucket: 'notifyhub-3fb68.firebasestorage.app',
  messagingSenderId: '782496803677',
  appId: '1:782496803677:web:50e9ebf9bd463192d616b4'
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || payload.data?.title || 'NotifyHub Reminder';
  const body = payload.notification?.body || payload.data?.body || 'You have a due reminder.';

  self.registration.showNotification(title, {
    body,
    icon: '/favicon.ico',
    data: payload.data || {}
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow('/');
      }
      return undefined;
    })
  );
});
