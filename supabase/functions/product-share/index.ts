// Prerendered share endpoint that returns HTML with per-product OG tags so
// social crawlers (WhatsApp, Facebook, LinkedIn, Twitter, Slack) get an
// accurate preview. Humans hitting it are redirected to the SPA.
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE_URL = "https://easyhop.lovable.app";
const SITE_NAME = "SokoFresh";
const DEFAULT_IMAGE = `${SITE_URL}/og-default.jpg`;

const esc = (s: string) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const BOT_RE =
  /bot|crawler|spider|facebookexternalhit|whatsapp|slackbot|twitterbot|linkedinbot|telegrambot|discordbot|pinterest|embedly|quora link preview|skypeuripreview|preview|googlebot|bingbot|duckduckbot|applebot|redditbot/i;

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  const ua = req.headers.get("user-agent") || "";
  const isBot = BOT_RE.test(ua);
  const targetUrl = id ? `${SITE_URL}/products/${id}` : SITE_URL;

  // Humans: send straight to the SPA so they never see this page.
  if (!isBot && id) {
    return new Response(null, { status: 302, headers: { Location: targetUrl } });
  }

  let title = SITE_NAME;
  let description =
    "SokoFresh — fresh food and goods from your local markets, delivered to your door.";
  let image = DEFAULT_IMAGE;
  let category = "";

  if (id) {
    try {
      const supabase = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      );
      const { data } = await supabase
        .from("products")
        .select("name, description, image_url, categories(name)")
        .eq("id", id)
        .maybeSingle();
      if (data) {
        title = `${data.name} | ${SITE_NAME}`;
        const d = (data.description || `${data.name} available on ${SITE_NAME}.`).trim();
        description = d.length > 160 ? d.slice(0, 157) + "..." : d;
        if (data.image_url) image = data.image_url;
        category = (data as any).categories?.name || "";
      }
    } catch (_) {
      // fall through to defaults
    }
  }

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<link rel="canonical" href="${esc(targetUrl)}" />

<meta property="og:type" content="product" />
<meta property="og:site_name" content="${SITE_NAME}" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:url" content="${esc(targetUrl)}" />
<meta property="og:image" content="${esc(image)}" />
<meta property="og:image:secure_url" content="${esc(image)}" />
<meta property="og:image:alt" content="${esc(title)}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:locale" content="en_US" />
${category ? `<meta property="product:category" content="${esc(category)}" />` : ""}

<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(title)}" />
<meta name="twitter:description" content="${esc(description)}" />
<meta name="twitter:image" content="${esc(image)}" />

<meta http-equiv="refresh" content="0; url=${esc(targetUrl)}" />
</head>
<body>
<p>Redirecting to <a href="${esc(targetUrl)}">${esc(title)}</a>…</p>
<script>window.location.replace(${JSON.stringify(targetUrl)});</script>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=300, s-maxage=600",
    },
  });
});
