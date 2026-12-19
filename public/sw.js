/* ChurchFlow service worker: Web Push only, no offline caching. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const windows = () => self.clients.matchAll({ type: "window", includeUncontrolled: true });

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data.json();
  } catch {
    /* A push must always show something, even with an unreadable payload. */
  }
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(data.title || "ChurchFlow", {
        body: data.body || "You have a new notification.",
        icon: "/icon-192.png",
        data: { href: data.href || "/notifications" },
      }),
      windows().then((list) => list.forEach((client) => client.postMessage({ type: "push" }))),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.href || "/notifications", self.location.origin);
  // Never leave the app, whatever the payload says.
  const url = target.origin === self.location.origin ? target.href : self.location.origin;
  event.waitUntil(
    windows().then(async ([client]) => {
      if (client) {
        try {
          await client.focus();
          await client.navigate(url);
          return;
        } catch {
          /* An uncontrolled window can't be navigated: open a new one. */
        }
      }
      await self.clients.openWindow(url);
    }),
  );
});
