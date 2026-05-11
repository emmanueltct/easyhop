import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Quote, Star } from "lucide-react";

interface Section {
  id: string;
  section_type: string;
  title: string;
  content: any;
  image_url: string | null;
  sort_order: number;
}

const SECTION_META: Record<string, { heading: string; subheading: string }> = {
  partners: { heading: "Trusted Partners", subheading: "Working with the best to serve you" },
  clients: { heading: "Happy Clients", subheading: "Real people, real love for SokoFresh" },
  testimonials: { heading: "What Customers Say", subheading: "Hear it from them" },
};

const Card = ({ s }: { s: Section }) => {
  const text =
    typeof s.content === "string"
      ? s.content
      : s.content?.text || s.content?.quote || s.content?.body || "";
  const author = s.content?.author || s.content?.name || "";
  const role = s.content?.role || s.content?.company || "";

  return (
    <div className="h-full rounded-2xl border bg-card p-5 shadow-sm transition-all hover:shadow-md flex flex-col">
      {s.image_url && (
        <img
          src={s.image_url}
          alt={s.title}
          className="mb-3 h-14 w-14 rounded-full object-cover"
          loading="lazy"
        />
      )}
      <h3 className="font-semibold text-foreground">{s.title}</h3>
      {text && (
        <p className="mt-2 text-sm text-muted-foreground line-clamp-4 flex-1">
          <Quote className="inline h-3.5 w-3.5 text-primary/60 mr-1" />
          {text}
        </p>
      )}
      {(author || role) && (
        <div className="mt-3 border-t pt-2 text-xs">
          {author && <p className="font-medium text-foreground">{author}</p>}
          {role && <p className="text-muted-foreground">{role}</p>}
        </div>
      )}
    </div>
  );
};

const SectionGroup = ({ type, items }: { type: string; items: Section[] }) => {
  const meta = SECTION_META[type] || { heading: type, subheading: "" };
  const trackRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const pageCount = Math.ceil(items.length / 2);
  const pausedRef = useRef(false);

  // Auto slide on mobile
  useEffect(() => {
    if (pageCount <= 1) return;
    const id = setInterval(() => {
      if (pausedRef.current) return;
      setPage((p) => (p + 1) % pageCount);
    }, 4500);
    return () => clearInterval(id);
  }, [pageCount]);

  // Scroll to current page on mobile
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const w = el.clientWidth;
    el.scrollTo({ left: page * w, behavior: "smooth" });
  }, [page]);

  const onTouchStart = () => { pausedRef.current = true; };
  const onTouchEnd = () => { setTimeout(() => { pausedRef.current = false; }, 2000); };

  return (
    <section className="container py-10">
      <div className="mb-5 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-foreground md:text-3xl">{meta.heading}</h2>
          {meta.subheading && <p className="text-sm text-muted-foreground">{meta.subheading}</p>}
        </div>
        {pageCount > 1 && (
          <div className="hidden sm:flex md:hidden gap-1">
            <button
              onClick={() => setPage((p) => (p - 1 + pageCount) % pageCount)}
              className="flex h-8 w-8 items-center justify-center rounded-full border bg-background hover:bg-muted"
              aria-label="Previous"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => setPage((p) => (p + 1) % pageCount)}
              className="flex h-8 w-8 items-center justify-center rounded-full border bg-background hover:bg-muted"
              aria-label="Next"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Desktop grid */}
      <div className="hidden md:grid gap-4 grid-cols-3 lg:grid-cols-4">
        {items.map((s) => (
          <motion.div key={s.id} initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
            <Card s={s} />
          </motion.div>
        ))}
      </div>

      {/* Mobile / sm carousel: 2 cards per slide */}
      <div className="md:hidden">
        <div
          ref={trackRef}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          className="flex snap-x snap-mandatory overflow-x-auto scroll-smooth scrollbar-none"
          style={{ scrollbarWidth: "none" }}
        >
          {Array.from({ length: pageCount }).map((_, p) => (
            <div key={p} className="grid w-full shrink-0 snap-center grid-cols-2 gap-3 px-0.5">
              {items.slice(p * 2, p * 2 + 2).map((s) => (
                <Card key={s.id} s={s} />
              ))}
            </div>
          ))}
        </div>
        {pageCount > 1 && (
          <div className="mt-4 flex items-center justify-center gap-3">
            <button
              onClick={() => setPage((p) => (p - 1 + pageCount) % pageCount)}
              className="flex h-8 w-8 items-center justify-center rounded-full border bg-background"
              aria-label="Previous"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex gap-1.5">
              {Array.from({ length: pageCount }).map((_, i) => (
                <button
                  key={i}
                  onClick={() => setPage(i)}
                  className={`h-2 rounded-full transition-all ${i === page ? "w-6 bg-primary" : "w-2 bg-muted-foreground/30"}`}
                  aria-label={`Page ${i + 1}`}
                />
              ))}
            </div>
            <button
              onClick={() => setPage((p) => (p + 1) % pageCount)}
              className="flex h-8 w-8 items-center justify-center rounded-full border bg-background"
              aria-label="Next"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};

const DynamicSectionsRenderer = () => {
  const [sections, setSections] = useState<Section[]>([]);

  useEffect(() => {
    supabase
      .from("dynamic_sections")
      .select("*")
      .eq("active", true)
      .order("sort_order")
      .then(({ data }) => setSections((data as any[]) || []));
  }, []);

  if (sections.length === 0) return null;

  const grouped: Record<string, Section[]> = {};
  for (const s of sections) {
    (grouped[s.section_type] ||= []).push(s as any);
  }
  const order = ["clients", "testimonials", "partners"];
  const types = Object.keys(grouped).sort(
    (a, b) => (order.indexOf(a) === -1 ? 99 : order.indexOf(a)) - (order.indexOf(b) === -1 ? 99 : order.indexOf(b))
  );

  return (
    <>
      {types.map((t) => (
        <SectionGroup key={t} type={t} items={grouped[t]} />
      ))}
    </>
  );
};

export default DynamicSectionsRenderer;
