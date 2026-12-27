import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import App from "./App.tsx";
import "@fontsource/noto-color-emoji";
import "./App.css";
import "./index.css";
import { registerAppServiceWorker } from "./lib/pwa";

createRoot(document.getElementById("root")!).render(
  <HelmetProvider>
    <App />
  </HelmetProvider>
);

// Guarded: never registers in dev, iframes or Lovable preview hosts.
void registerAppServiceWorker();
