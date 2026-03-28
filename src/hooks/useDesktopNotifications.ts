import { useCallback, useEffect, useState } from "react";

export function useDesktopNotifications() {
  const [permission, setPermission] = useState<NotificationPermission>(
    typeof Notification !== "undefined" ? Notification.permission : "denied"
  );

  const requestPermission = useCallback(async () => {
    if (typeof Notification === "undefined") return "denied" as const;
    const result = await Notification.requestPermission();
    setPermission(result);
    return result;
  }, []);

  const showNotification = useCallback(
    (title: string, body: string) => {
      if (permission !== "granted") return;
      if (document.visibilityState === "visible") {
        // Still show if tab is visible but user might not be looking
      }
      try {
        new Notification(title, {
          body,
          icon: "/placeholder.svg",
          badge: "/placeholder.svg",
        });
      } catch {
        // Notification API not available
      }
    },
    [permission]
  );

  return { permission, requestPermission, showNotification };
}
