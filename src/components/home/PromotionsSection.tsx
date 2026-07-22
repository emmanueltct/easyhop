import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Sparkles, Flame, Tag, ThumbsUp, TrendingUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { tField } from "@/i18n/config";

interface PromoRow {
  id: string;
  reason: string;
  score: number;
  product: {
    id: string;
    name: string;
    name_rw: string | null;
    image_url: string | null;
    description: string | null;
  } | null;
}

const REASON_META: Record<string, { key: string; icon: React.ComponentType<{ className?: string }>; className: string }> = {
  discount: { key: "promo.discount", icon: Tag, className: "bg-rose-100 text-rose-700 border-rose-200" },
  promotional: { key: "promo.promotional", icon: Sparkles, className: "bg-amber-100 text-amber-700 border-amber-200" },
  recommended: { key: "promo.recommended", icon: ThumbsUp, className: "bg-emerald-100 text-emerald-700 border-emerald-200" },
  trending_today: { key: "promo.trending_today", icon: Flame, className: "bg-orange-100 text-orange-700 border-orange-200" },
  trending_yesterday: { key: "promo.trending_yesterday", icon: TrendingUp, className: "bg-sky-100 text-sky-700 border-sky-200" },
};

export default function PromotionsSection() {
  const { t } = useTranslation();
  const [promos, setPromos] = useState<PromoRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("product_promotions")
        .select("id, reason, score, product:products(id, name, name_rw, image_url, description)")
        .eq("hidden", false)
        .order("score", { ascending: false })
        .limit(12);
      setPromos(((data as any) || []).filter((r: PromoRow) => r.product));
      setLoading(false);
    })();
  }, []);

  if (loading) return null;
  if (promos.length === 0) return null;

  return (
    <section className="py-10">
      <div className="container">
        <div className="mb-5 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-foreground flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              {t("home.promotions")}
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">{t("home.promotionsSubtitle")}</p>
          </div>
          <Link to="/products" className="text-sm font-semibold text-primary hover:underline whitespace-nowrap">
            {t("home.seeAll")} →
          </Link>
        </div>
        <div className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-3 lg:grid-cols-4 sm:overflow-visible">
          {promos.map((p) => {
            const meta = REASON_META[p.reason] || REASON_META.recommended;
            const Icon = meta.icon;
            const name = tField(p.product as any, "name");
            return (
              <Link
                key={p.id}
                to={`/products/${p.product!.id}`}
                className="group relative snap-start shrink-0 w-40 sm:w-auto overflow-hidden rounded-2xl border bg-card shadow-sm hover:shadow-md transition-shadow"
              >
                <div className="aspect-[4/3] w-full bg-muted overflow-hidden">
                  {p.product!.image_url ? (
                    <img
                      src={p.product!.image_url}
                      alt={name}
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-3xl">🛒</div>
                  )}
                </div>
                <span
                  className={`absolute top-2 left-2 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.className}`}
                >
                  <Icon className="h-3 w-3" />
                  {t(meta.key)}
                </span>
                <div className="p-2.5">
                  <p className="text-sm font-semibold text-foreground line-clamp-2 leading-snug">{name}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
