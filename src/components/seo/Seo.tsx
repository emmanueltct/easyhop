import { Helmet } from "react-helmet-async";

const SITE_URL = "https://sokofresh.rw";
const SITE_NAME = "SokoFresh";
const DEFAULT_IMAGE = `${SITE_URL}/og-default.jpg`;

interface SeoProps {
  title: string;
  description?: string;
  path?: string;
  image?: string | null;
  imageAlt?: string;
  type?: "website" | "article" | "product";
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
  noindex?: boolean;
  extraMeta?: Array<{ property?: string; name?: string; content: string }>;
}

const toAbsolute = (u?: string | null) => {
  if (!u) return DEFAULT_IMAGE;
  if (/^https?:\/\//i.test(u)) return u;
  return `${SITE_URL}${u.startsWith("/") ? "" : "/"}${u}`;
};

const Seo = ({
  title,
  description = "SokoFresh — Fresher, cheaper, closer to you. Fresh food and goods from your local markets, delivered to your door.",
  path,
  image,
  imageAlt,
  type = "website",
  jsonLd,
  noindex,
  extraMeta,
}: SeoProps) => {
  const fullTitle = title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`;
  const url = path
    ? `${SITE_URL}${path.startsWith("/") ? "" : "/"}${path}`
    : typeof window !== "undefined"
    ? `${SITE_URL}${window.location.pathname}`
    : SITE_URL;
  const img = toAbsolute(image);
  const trimmedDesc = description.length > 160 ? description.slice(0, 157) + "..." : description;
  const jsonLdArray = Array.isArray(jsonLd) ? jsonLd : jsonLd ? [jsonLd] : [];
  const altText = imageAlt || title;

  return (
    <Helmet prioritizeSeoTags>
      <title>{fullTitle}</title>
      <meta name="description" content={trimmedDesc} />
      <link rel="canonical" href={url} />
      {noindex && <meta name="robots" content="noindex, nofollow" />}

      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={trimmedDesc} />
      <meta property="og:type" content={type} />
      <meta property="og:url" content={url} />
      <meta property="og:image" content={img} />
      <meta property="og:image:secure_url" content={img} />
      <meta property="og:image:alt" content={altText} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:locale" content="en_US" />

      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={trimmedDesc} />
      <meta name="twitter:image" content={img} />
      <meta name="twitter:image:alt" content={altText} />

      {extraMeta?.map((m, i) =>
        m.property ? (
          <meta key={`p${i}`} property={m.property} content={m.content} />
        ) : (
          <meta key={`n${i}`} name={m.name!} content={m.content} />
        )
      )}

      {jsonLdArray.map((data, i) => (
        <script key={i} type="application/ld+json">
          {JSON.stringify(data)}
        </script>
      ))}
    </Helmet>
  );
};

export default Seo;
