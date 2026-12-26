import { useState, useEffect } from "react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import PageIntro from "@/components/shared/PageIntro";
import EmptyState from "@/components/shared/EmptyState";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { Heart, Trash2, ShoppingCart, X, CheckCircle2, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import Seo from "@/components/seo/Seo";

const Wishlist = () => {
  const { user } = useAuth();
  const { addToCart, cart } = useCart();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchWishlist = async () => {
    if (!user) { setItems([]); setLoading(false); return; }
    setLoading(true);
    const { data } = await supabase
      .from("wishlists")
      .select("*, products:product_id(id, name, image_url, description)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    setItems(data || []);
    setLoading(false);
  };

  useEffect(() => { fetchWishlist(); }, [user]);

  const handleRemove = async (id: string) => {
    await supabase.from("wishlists").delete().eq("id", id);
    toast.success("Removed from wishlist");
    fetchWishlist();
  };

  const handleClearAll = async () => {
    if (!user) return;
    await supabase.from("wishlists").delete().eq("user_id", user.id);
    toast.success("Wishlist cleared");
    setItems([]);
  };

  const isInCart = (productId: string) => {
    return cart?.items.some(i => i.product_id === productId) || false;
  };

  const handleMoveToCart = async (item: any) => {
    if (!item.products?.id) return;
    if (isInCart(item.product_id)) return;

    const { data: listings } = await supabase
      .from("product_market_listings")
      .select("id, market_id, seller_id, status")
      .eq("product_id", item.product_id)
      .eq("status", "active");

    if (!listings || listings.length === 0) {
      toast.error("No active listings for this product");
      return;
    }

    const listingIds = listings.map((l: any) => l.id);
    const { data: variations } = await supabase
      .from("product_variations")
      .select("*")
      .in("listing_id", listingIds)
      .order("price", { ascending: true })
      .limit(1);

    if (!variations || variations.length === 0) {
      toast.error("No pricing available");
      return;
    }

    const cheapest = variations[0];
    const listing = listings.find((l: any) => l.id === cheapest.listing_id);
    if (!listing) return;

    await addToCart({
      productId: item.product_id,
      productName: item.products.name,
      variationId: cheapest.id,
      marketId: listing.market_id,
      unitPrice: cheapest.price,
      unit: cheapest.unit,
      unitQuantity: Number(cheapest.quantity),
    });

    await supabase.from("wishlists").delete().eq("id", item.id);
    fetchWishlist();
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-background pb-20 md:pb-0">
        <Header />
        <main className="container py-8">
          <EmptyState
            icon={Heart}
            title="Your wishlist"
            description="Please sign in to view and save your favourite fresh picks."
            action={
              <Button asChild className="rounded-xl">
                <Link to="/login">Sign In</Link>
              </Button>
            }
          />
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-20 md:pb-0">
      <Seo title="Wishlist" description="Your saved SokoFresh items." path="/wishlist" noindex />
      <Header />
      <main className="container py-6 sm:py-8">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          <PageIntro
            eyebrow="Saved for later"
            title="My wishlist"
            description={`${items.length} ${items.length === 1 ? "saved item" : "saved items"} ready when you are.`}
            icon={Heart}
            actions={items.length > 0 ? (
              <Button
                variant="outline"
                size="sm"
                className="rounded-full text-destructive hover:border-destructive/40 hover:bg-destructive/5 hover:text-destructive"
                onClick={handleClearAll}
              >
                <X className="h-3.5 w-3.5" /> Clear All
              </Button>
            ) : undefined}
          />
        </motion.div>

        {loading ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-hidden="true">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-soft">
                <div className="aspect-[4/3] animate-pulse bg-muted" />
                <div className="space-y-2.5 p-4">
                  <div className="h-4 w-3/4 animate-pulse rounded-full bg-muted" />
                  <div className="h-3 w-full animate-pulse rounded-full bg-muted" />
                  <div className="h-9 w-full animate-pulse rounded-xl bg-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            className="mt-6"
            icon={Heart}
            title="No items in your wishlist"
            description="Browse products and tap the heart icon to save items you love for later."
            action={
              <Button asChild className="rounded-xl">
                <Link to="/products">Browse Products</Link>
              </Button>
            }
          />
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <AnimatePresence>
              {items.map((item, i) => {
                const inCart = isInCart(item.product_id);
                return (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ delay: i * 0.04 }}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-lift"
                  >
                    <Link to={`/products/${item.product_id}`} className="relative block aspect-[4/3] overflow-hidden bg-muted">
                      {item.products?.image_url ? (
                        <img
                          src={item.products.image_url}
                          alt={item.products.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center bg-accent/60 text-primary/50">
                          <ShoppingBag className="h-10 w-10" aria-hidden="true" />
                        </div>
                      )}
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-background/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-primary shadow-soft backdrop-blur">
                        <Heart className="h-3 w-3 fill-current" aria-hidden="true" /> Saved
                      </span>
                    </Link>
                    <div className="flex flex-1 flex-col gap-3 p-4">
                      <div className="min-w-0">
                        <Link to={`/products/${item.product_id}`}>
                          <h3 className="line-clamp-1 text-base font-bold text-card-foreground transition-colors hover:text-primary">
                            {item.products?.name || "Product"}
                          </h3>
                        </Link>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                          {item.products?.description}
                        </p>
                      </div>
                      <div className="mt-auto flex gap-2">
                        {inCart ? (
                          <Button size="sm" className="flex-1 rounded-xl bg-accent text-accent-foreground hover:bg-accent/80" disabled>
                            <CheckCircle2 className="h-3.5 w-3.5" /> Added to Cart
                          </Button>
                        ) : (
                          <Button size="sm" className="flex-1 rounded-xl" onClick={() => handleMoveToCart(item)}>
                            <ShoppingCart className="h-3.5 w-3.5" /> Add to Cart
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-9 w-9 shrink-0 rounded-xl text-destructive hover:border-destructive/40 hover:bg-destructive/5 hover:text-destructive"
                          onClick={() => handleRemove(item.id)}
                          aria-label={`Remove ${item.products?.name || "item"} from wishlist`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default Wishlist;
