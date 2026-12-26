import { useEffect, useState } from "react";
import { WifiOff, Wifi } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

/**
 * Connection status bar. Warns that cached content may be stale and that
 * server-backed actions (checkout, orders, payments) need connectivity.
 */
export default function OfflineBanner() {
  const [offline, setOffline] = useState(typeof navigator !== "undefined" && !navigator.onLine);
  const [reconnected, setReconnected] = useState(false);

  useEffect(() => {
    const goOffline = () => {
      setOffline(true);
      setReconnected(false);
    };
    const goOnline = () => {
      setOffline(false);
      setReconnected(true);
      window.setTimeout(() => setReconnected(false), 8000);
    };
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  return (
    <AnimatePresence>
      {(offline || reconnected) && (
        <motion.div
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -40, opacity: 0 }}
          transition={{ duration: 0.25 }}
          role="status"
          aria-live="polite"
          className={`fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium shadow-md ${
            offline
              ? "bg-destructive text-destructive-foreground"
              : "bg-primary text-primary-foreground"
          }`}
        >
          {offline ? <WifiOff className="h-4 w-4 shrink-0" /> : <Wifi className="h-4 w-4 shrink-0" />}
          <span>
            {offline
              ? "You're offline — showing saved pages. Prices, stock and orders may be out of date, and checkout needs a connection."
              : "Back online — refresh to load live data."}
          </span>
          {reconnected && !offline && (
            <button
              type="button"
              className="rounded px-2 py-1 underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
              onClick={() => window.location.reload()}
            >
              Refresh
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
