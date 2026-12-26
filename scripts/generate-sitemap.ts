// Runs before `vite dev` and `vite build` (predev/prebuild hooks); writes public/sitemap.xml.
// Static public routes are always included. Public dynamic routes (markets, products,
// visible CMS pages, village vendors) are fetched from the backend when it is reachable.

import { writeFileSync } from "fs";
import { resolve } from "path";
import { loadEnv } from "vite";

const mode = process.env.npm_lifecycle_event === "predev" ? "development" : "production";
const env = loadEnv(mode, process.cwd(), "VITE_");
const BASE_URL = "https://sokofresh.rw";

const SUPABASE_URL = env.VITE_SUPABASE_URL || "";
const SUPABASE_KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY || "";

interface SitemapEntry {
  path: string;
  changefreq?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: string;
}

const staticEntries: SitemapEntry[] = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/products", changefreq: "daily", priority: "0.9" },
  { path: "/markets", changefreq: "weekly", priority: "0.9" },
  { path: "/village", changefreq: "weekly", priority: "0.8" },
  { path: "/village/vendors", changefreq: "weekly", priority: "0.7" },
  { path: "/village/track", changefreq: "monthly", priority: "0.4" },
  { path: "/contact", changefreq: "monthly", priority: "0.5" },
  { path: "/wishlist", changefreq: "monthly", priority: "0.3" },
  { path: "/login", changefreq: "yearly", priority: "0.2" },
  { path: "/signup", changefreq: "yearly", priority: "0.2" },
];

type PublicRouteRow = { id?: string; slug?: string };

async function fetchRows(table: string, select: string, filter = ""): Promise<PublicRouteRow[]> {
  if (!SUPABASE_URL || !SUPABASE_KEY) return [];
  try {
    const url = `${SUPABASE_URL}/rest/v1/${table}?select=${select}${filter}`;
    const res = await fetch(url, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const rows: unknown = await res.json();
    if (!Array.isArray(rows)) return [];
    return rows.filter(
      (row: unknown): row is PublicRouteRow =>
        typeof row === "object" && row !== null && ("id" in row || "slug" in row),
    );
  } catch {
    return [];
  }
}

async function dynamicEntries(): Promise<SitemapEntry[]> {
  const [markets, products, pages, vendors] = await Promise.all([
    fetchRows("markets", "id"),
    fetchRows("products", "id"),
    fetchRows("cms_pages", "slug", "&is_visible=eq.true"),
    fetchRows("village_vendors", "id", "&blocked=eq.false"),
  ]);

  return [
    ...markets.filter((row) => row.id).map((m) => ({ path: `/markets/${m.id}`, changefreq: "weekly" as const, priority: "0.7" })),
    ...products.filter((row) => row.id).map((p) => ({ path: `/products/${p.id}`, changefreq: "daily" as const, priority: "0.8" })),
    ...pages.filter((row) => row.slug).map((p) => ({ path: `/page/${p.slug}`, changefreq: "monthly" as const, priority: "0.5" })),
    ...vendors.filter((row) => row.id).map((v) => ({ path: `/village/vendors/${v.id}`, changefreq: "weekly" as const, priority: "0.6" })),
  ];
}

function generateSitemap(entries: SitemapEntry[]) {
  const urls = entries.map((e) =>
    [
      `  <url>`,
      `    <loc>${BASE_URL}${e.path}</loc>`,
      e.changefreq ? `    <changefreq>${e.changefreq}</changefreq>` : null,
      e.priority ? `    <priority>${e.priority}</priority>` : null,
      `  </url>`,
    ]
      .filter(Boolean)
      .join("\n"),
  );

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    ...urls,
    `</urlset>`,
  ].join("\n");
}

const entries = [...staticEntries, ...(await dynamicEntries())];
writeFileSync(resolve("public/sitemap.xml"), generateSitemap(entries));
console.log(`sitemap.xml written (${entries.length} entries)`);
