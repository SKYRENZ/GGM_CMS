/* GGM CMS Push Notification Service Worker */

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

function resolveSafeSameOriginUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl || "/calendar", self.location.origin);
    if (parsed.origin !== self.location.origin) {
      return new URL("/calendar", self.location.origin).href;
    }
    return parsed.href;
  } catch {
    return new URL("/calendar", self.location.origin).href;
  }
}

self.addEventListener("push", (event) => {
  let payload = {
    title: "GGM CMS Calendar",
    body: "You have an upcoming church event.",
    url: "/calendar",
    tag: "ggm-calendar-reminder",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const safeUrl = resolveSafeSameOriginUrl(payload.url);

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/images/ggm-logo.jpg",
      badge: "/images/ggm-logo.jpg",
      tag: payload.tag || "ggm-calendar-reminder",
      renotify: true,
      data: { url: safeUrl },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = resolveSafeSameOriginUrl(
    event.notification.data && event.notification.data.url
  );

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (
            client.url &&
            client.url.startsWith(self.location.origin) &&
            "focus" in client
          ) {
            if ("navigate" in client) {
              return client.navigate(targetUrl).then((navigated) => {
                if (navigated && "focus" in navigated) {
                  return navigated.focus();
                }
                return client.focus();
              });
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
