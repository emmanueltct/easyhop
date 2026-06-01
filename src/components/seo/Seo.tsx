import { Helmet } from "react-helmet-async";

const SITE_URL = "https://easyhop.lovable.app";
const SITE_NAME = "SokoFresh";
const DEFAULT_IMAGE = `${SITE_URL}/og-default.jpg`;

interface SeoProps {
  title: string;
  description?: string;
  path?: string; // relative path, e.g. "/products/123"
  image?: string | null;
  type?: "website" | "article" | "product";
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
  noindex?: boolean;
}

const Seo = ({
  title,
  description = "SokoFresh — fresh food and goods from your local markets, delivered to your door.",
  path,
  image,
  type = "website",
  jsonLd,
  noindex,
}: SeoProps) => {
  const fullTitle = title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`;
  const url = path
    ? `${SITE_URL}${path.startsWith("/") ? "" : "/"}${path}`
    : typeof window !== "undefined"
    ? `${SITE_URL}${window.location.pathname}`
    : SITE_URL;
  const img = image || DEFAULT_IMAGE;
  const trimmedDesc = description.length > 160 ? description.slice(0, 157) + "..." : description;
  const jsonLdArray = Array.isArray(jsonLd) ? jsonLd : jsonLd ? [jsonLd] : [];

  return (
    <Helmet>
      <title>{fullTitle}</title>
      <meta name="description" content={trimmedDesc} />
      <link rel="canonical" href={url} />
      {noindex && <meta name="robots" content="noindex, nofollow" />}

      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={trimmedDesc} />
      <meta property="og:type" content={type} />
      <meta property="og:url" content={url} />
      <meta property="og:image" content={img} />
      <meta property="og:site_name" content={SITE_NAME} />

      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={trimmedDesc} />
      <meta name="twitter:image" content={img} />

      {jsonLdArray.map((data, i) => (
        <script key={i} type="application/ld+json">
          {JSON.stringify(data)}
        </script>
      ))}
    </Helmet>
  );
};

export default Seo;
