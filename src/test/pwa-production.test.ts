import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const manifest = JSON.parse(
  readFileSync("public/manifest.webmanifest", "utf8"),
) as {
  id: string;
  name: string;
  short_name: string;
  start_url: string;
  scope: string;
  display: string;
  icons: { src: string; sizes: string; type: string; purpose?: string }[];
};
const viteConfig = readFileSync("vite.config.ts", "utf8");
const pwaRegistrar = readFileSync("src/lib/pwa.ts", "utf8");

describe("production PWA configuration", () => {
  it("has a valid root-scoped SokoFresh manifest and existing correctly sized icons", () => {
    expect(manifest.name).toContain("SokoFresh");
    expect(manifest.short_name).toBe("SokoFresh");
    expect(manifest.id).toBe("/");
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.display).toBe("standalone");

    for (const icon of manifest.icons) {
      const path = `public/${icon.src.replace(/^\//, "")}`;
      expect(existsSync(path), `${path} should exist`).toBe(true);
      const data = readFileSync(path);
      if (icon.type === "image/x-icon") {
        expect(icon.sizes).toBe("64x64");
        expect(data.readUInt16LE(0)).toBe(0);
        expect(data.readUInt16LE(2)).toBe(1);
        continue;
      }
      expect(icon.type).toBe("image/png");
      expect(data.subarray(0, 8)).toEqual(
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      );
      const [expectedWidth, expectedHeight] = icon.sizes.split("x").map(Number);
      expect(data.readUInt32BE(16)).toBe(expectedWidth);
      expect(data.readUInt32BE(20)).toBe(expectedHeight);
    }
  });

  it("uses one root app worker with offline shell fallback and no API caching", () => {
    expect(viteConfig).toContain('filename: "sw.js"');
    expect(viteConfig).toContain('navigateFallback: "index.html"');
    expect(viteConfig).toContain("navigateFallbackDenylist");
    expect(viteConfig).toContain('url.pathname.startsWith("/assets/")');
    expect(viteConfig).not.toContain('cacheName: "sokofresh-html"');
    expect(pwaRegistrar).toContain('const APP_SW_PATH = "/sw.js"');
    expect(pwaRegistrar).toContain('navigator.serviceWorker.register(APP_SW_PATH, { scope: "/" })');
  });

  it("uses the SokoFresh production domain in sitemap and canonical metadata", () => {
    expect(readFileSync("scripts/generate-sitemap.ts", "utf8")).toContain(
      'const BASE_URL = "https://sokofresh.rw"',
    );
    expect(readFileSync("public/robots.txt", "utf8")).toContain(
      "Sitemap: https://sokofresh.rw/sitemap.xml",
    );
    expect(readFileSync("src/components/seo/Seo.tsx", "utf8")).toContain(
      'const SITE_URL = "https://sokofresh.rw"',
    );
    expect(readFileSync("supabase/functions/product-share/index.ts", "utf8")).toContain(
      'const SITE_URL = "https://sokofresh.rw"',
    );
  });
});
