import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Quote, Star, BadgeCheck } from "lucide-react";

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

const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

const Card = ({ s, type }: { s: Section; type: string }) => {
  const text =
    typeof s.content === "string"
      ? s.content
      : s.content?.text || s.content?.quote || s.content?.body || "";
  const author = s.content?.author || s.content?.name || s.title || "";
  const role = s.content?.role || s.content?.company || "";
  const showStars = type !== "partners";

  return (
    <div className="group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-card p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg hover:shadow-primary/10">
      {/* Decorative quote watermark */}
      <Quote className="absolute -right-2 -top-2 h-16 w-16 rotate-180 text-primary/5 transition-colors group-hover:text-primary/10" />

      <div className="flex items-center gap-3">
        {s.image_url ? (
          <img
            src={s.image_url}
            alt={s.title}
            className="h-12 w-12 rounded-full border-2 border-primary/20 object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
            {initials(author) || <Quote className="h-5 w-5" />}
          </div>
        )}
        <div className="min-w-0">
          <h3 className="font-semibold text-foreground text-sm md:text-base leading-tight line-clamp-2">{author}</h3>
          {role && <p className="truncate text-xs text-muted-foreground">{role}</p>}
          {showStars && (
            <div className="mt-0.5 flex gap-0.5" aria-label="5 star review">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} className="h-3 w-3 fill-amber-400 text-amber-400" />
              ))}
            </div>
          )}
        </div>
      </div>

      {text && (
        <p className="mt-3 flex-1 text-sm leading-relaxed text-muted-foreground line-clamp-5">
          {text}
        </p>
      )}

      {showStars && (
        <div className="mt-3 flex items-center gap-1.5 border-t pt-2.5 text-[11px] font-medium text-primary">
          <BadgeCheck className="h-3.5 w-3.5" />
          Verified customer
        </div>
      )}
    </div>
  );
};

const usePerView = () => {
  const get = () => (typeof window === "undefined" ? 4 : window.innerWidth < 768 ? 2 : window.innerWidth < 1024 ? 3 : 4);
  const [perView, setPerView] = useState(get);
  useEffect(() => {
    const onResize = () => setPerView(get());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return perView;
};

const SectionGroup = ({ type, items }: { type: string; items: Section[] }) => {
  const meta = SECTION_META[type] || { heading: type, subheading: "" };
  const trackRef = useRef<HTMLDivElement>(null);
  const perView = usePerView();
  const maxIndex = Math.max(0, items.length - perView);
  const [index, setIndex] = useState(0);
  const pausedRef = useRef(false);
  const autoSlide = items.length > perView;

  // Clamp index when perView or item count changes
  useEffect(() => {
    setIndex((i) => Math.min(i, maxIndex));
  }, [maxIndex]);

  // Auto slide one card at a time when there are more items than fit
  useEffect(() => {
    if (!autoSlide) return;
    const id = setInterval(() => {
      if (pausedRef.current) return;
      setIndex((i) => (i >= maxIndex ? 0 : i + 1));
    }, 4000);
    return () => clearInterval(id);
  }, [autoSlide, maxIndex]);

  // Scroll to current card
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const card = el.children[0] as HTMLElement | undefined;
    if (!card) return;
    el.scrollTo({ left: index * card.offsetWidth, behavior: "smooth" });
  }, [index]);

  const prev = () => setIndex((i) => (i <= 0 ? maxIndex : i - 1));
  const next = () => setIndex((i) => (i >= maxIndex ? 0 : i + 1));
  const pause = () => { pausedRef.current = true; };
  const resume = () => { setTimeout(() => { pausedRef.current = false; }, 1500); };

  return (
    <section className="container py-10">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className="mb-6 flex items-end justify-between gap-3"
      >
        <div>
          <div className="mb-1 flex items-center gap-2">
            <span className="h-1 w-8 rounded-full bg-primary" />
            <span className="h-1 w-3 rounded-full bg-primary/40" />
          </div>
          <h2 className="text-2xl font-bold text-foreground md:text-3xl">{meta.heading}</h2>
          {meta.subheading && <p className="mt-1 text-sm text-muted-foreground">{meta.subheading}</p>}
        </div>
        {autoSlide && (
          <div className="hidden gap-1.5 md:flex">
            <button
              onClick={prev}
              className="flex h-9 w-9 items-center justify-center rounded-full border bg-background text-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
              aria-label="Previous"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={next}
              className="flex h-9 w-9 items-center justify-center rounded-full border bg-background text-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
              aria-label="Next"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </motion.div>

      <div
        ref={trackRef}
        onMouseEnter={pause}
        onMouseLeave={resume}
        onTouchStart={pause}
        onTouchEnd={resume}
        className="flex snap-x snap-mandatory overflow-x-auto scroll-smooth scrollbar-none"
        style={{ scrollbarWidth: "none" }}
      >
        {Array.from({ length: pageCount }).map((_, p) => (
          <div
            key={p}
            className="grid w-full shrink-0 snap-center grid-cols-2 gap-3 px-0.5 md:grid-cols-3 md:gap-4 lg:grid-cols-4"
          >
            {items.slice(p * perView, p * perView + perView).map((s) => (
              <Card key={s.id} s={s} type={type} />
            ))}
          </div>
        ))}
      </div>

      {autoSlide && (
        <div className="mt-5 flex items-center justify-center gap-3">
          <button
            onClick={prev}
            className="flex h-8 w-8 items-center justify-center rounded-full border bg-background text-foreground transition-colors hover:bg-primary hover:text-primary-foreground md:hidden"
            aria-label="Previous"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="flex gap-1.5">
            {Array.from({ length: pageCount }).map((_, i) => (
              <button
                key={i}
                onClick={() => setPage(i)}
                className={`h-2 rounded-full transition-all duration-300 ${i === page ? "w-7 bg-primary" : "w-2 bg-muted-foreground/30 hover:bg-muted-foreground/50"}`}
                aria-label={`Page ${i + 1}`}
              />
            ))}
          </div>
          <button
            onClick={next}
            className="flex h-8 w-8 items-center justify-center rounded-full border bg-background text-foreground transition-colors hover:bg-primary hover:text-primary-foreground md:hidden"
            aria-label="Next"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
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
