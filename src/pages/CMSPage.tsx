import { useState, useEffect, useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { supabase } from "@/integrations/supabase/client";
import { motion } from "framer-motion";
import { Tag, Headphones, ArrowRight, Mail, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import DOMPurify from "dompurify";
import Seo from "@/components/seo/Seo";

interface CMSData {
  title: string;
  subtitle: string | null;
  badge_label: string | null;
  hero_image_url: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  is_visible: boolean;
  content: string;
}

interface Section {
  id: string;
  title: string;
  html: string;
}

const DEFAULT_HERO =
  "https://images.unsplash.com/photo-1488459716781-31db52582fe9?auto=format&fit=crop&w=1600&q=80";

function parseSections(html: string): Section[] {
  if (typeof window === "undefined") return [];
  const tmp = document.createElement("div");
  tmp.innerHTML = DOMPurify.sanitize(html);
  const headings = Array.from(tmp.querySelectorAll("h2"));
  if (headings.length === 0) {
    return [{ id: "content", title: "Overview", html }];
  }
  const sections: Section[] = [];
  headings.forEach((h, idx) => {
    const id = `section-${idx + 1}`;
    const title = (h.textContent || "").trim();
    const parts: string[] = [];
    let node = h.nextSibling;
    while (node && !(node.nodeType === 1 && (node as Element).tagName === "H2")) {
      if (node.nodeType === 1) parts.push((node as Element).outerHTML);
      else if (node.nodeType === 3) parts.push((node.textContent || "").trim());
      node = node.nextSibling;
    }
    sections.push({ id, title, html: parts.join("") });
  });
  return sections;
}

const CMSPage = () => {
  const { slug } = useParams();
  const [page, setPage] = useState<CMSData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    supabase
      .from("cms_pages")
      .select("title, subtitle, badge_label, hero_image_url, contact_email, contact_phone, is_visible, content")
      .eq("slug", slug)
      .maybeSingle()
      .then(({ data }) => {
        setPage(data as any);
        setLoading(false);
      });
  }, [slug]);

  const sections = useMemo(() => (page ? parseSections(page.content) : []), [page]);

  const plainText = useMemo(() => {
    if (!page) return "";
    const tmp = document.createElement("div");
    tmp.innerHTML = DOMPurify.sanitize(page.content || "");
    return (tmp.textContent || "").replace(/\s+/g, " ").trim();
  }, [page]);

  const metaDescription =
    page?.subtitle?.trim() ||
    (plainText ? plainText.slice(0, 155) : `Read the ${page?.title || "information"} page on SokoFresh.`);

  return (
    <div className="min-h-screen bg-background">
      {page && (
        <Seo
          title={page.title}
          description={metaDescription}
          path={`/page/${slug}`}
          image={page.hero_image_url || undefined}
          imageAlt={page.title}
          type="article"
          noindex={!page.is_visible}
          jsonLd={{
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: page.title,
            description: metaDescription,
            url: `https://easyhop.lovable.app/page/${slug}`,
          }}
        />
      )}
      <Header />
      <main>
        {loading ? (
          <div className="py-32 flex justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        ) : !page || !page.is_visible ? (
          <div className="container py-32 text-center">
            <h1 className="text-2xl font-bold text-foreground">Page not available</h1>
            <p className="mt-2 text-muted-foreground">This page is currently hidden or doesn't exist.</p>
            <Button asChild className="mt-6"><Link to="/">Back to Home</Link></Button>
          </div>
        ) : (
          <>
            {/* Hero */}
            <section className="relative isolate overflow-hidden">
              <div className="absolute inset-0 -z-10">
                <img
                  src={page.hero_image_url || DEFAULT_HERO}
                  alt=""
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-foreground/85 via-foreground/60 to-foreground/30" />
              </div>
              <div className="container py-16 md:py-24 text-background">
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
                  <span className="inline-flex items-center gap-2 rounded-full bg-background/15 px-3 py-1 text-xs font-medium backdrop-blur-sm ring-1 ring-background/20">
                    <Tag className="h-3.5 w-3.5" />
                    {page.badge_label || page.title}
                  </span>
                  <h1 className="mt-4 text-4xl md:text-5xl font-bold tracking-tight">{page.title}</h1>
                  {page.subtitle && (
                    <p className="mt-4 max-w-2xl text-base md:text-lg text-background/85">{page.subtitle}</p>
                  )}
                </motion.div>
              </div>
            </section>

            {/* Body */}
            <section className="container py-12">
              <div className="grid gap-8 lg:grid-cols-[260px,1fr]">
                {/* TOC */}
                {sections.length > 1 && (
                  <aside className="lg:sticky lg:top-24 lg:self-start">
                    <div className="rounded-2xl border bg-card p-5 shadow-sm">
                      <h3 className="text-sm font-semibold text-foreground">On this page</h3>
                      <nav className="mt-3 space-y-1.5">
                        {sections.map((s, i) => (
                          <a
                            key={s.id}
                            href={`#${s.id}`}
                            className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                          >
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                              {i + 1}
                            </span>
                            <span className="truncate">{s.title}</span>
                          </a>
                        ))}
                      </nav>
                    </div>
                  </aside>
                )}

                {/* Sections */}
                <div className="space-y-4">
                  {sections.map((s, i) => (
                    <motion.article
                      key={s.id}
                      id={s.id}
                      initial={{ opacity: 0, y: 12 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, margin: "-50px" }}
                      transition={{ delay: i * 0.03 }}
                      className="scroll-mt-24 rounded-2xl border bg-card p-6 md:p-7 shadow-sm"
                    >
                      <header className="flex items-center gap-3">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-bold">
                          {i + 1}
                        </span>
                        <h2 className="text-lg md:text-xl font-bold text-primary">
                          {i + 1}. {s.title}
                        </h2>
                      </header>
                      <div
                        className="prose prose-sm max-w-none mt-3 text-foreground prose-headings:text-foreground prose-strong:text-foreground prose-a:text-primary"
                        dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(s.html) }}
                      />
                    </motion.article>
                  ))}

                  {/* Contact card */}
                  {(page.contact_email || page.contact_phone) && (
                    <div className="mt-2 rounded-2xl border bg-primary/5 p-5 md:p-6 flex flex-col md:flex-row md:items-center gap-4 md:gap-6">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-background shadow-sm">
                        <Headphones className="h-5 w-5 text-primary" />
                      </div>
                      <div className="flex-1">
                        <h4 className="font-semibold text-foreground">Need help?</h4>
                        <p className="text-sm text-muted-foreground">Our support team is here to help you with any questions.</p>
                        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-foreground">
                          {page.contact_email && (
                            <span className="inline-flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-primary" />{page.contact_email}</span>
                          )}
                          {page.contact_phone && (
                            <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-primary" />{page.contact_phone}</span>
                          )}
                        </div>
                      </div>
                      <Button asChild>
                        <Link to="/contact-support">Contact Support <ArrowRight className="ml-1 h-4 w-4" /></Link>
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </section>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default CMSPage;
