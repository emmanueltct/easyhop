import { useState, useEffect } from "react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { Heart, Trash2, ShoppingCart, X, CheckCircle2 } from "lucide-react";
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
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container py-20 text-center">
          <Heart className="mx-auto h-16 w-16 text-muted-foreground/30 mb-4" />
          <h1 className="text-2xl font-bold text-foreground">Your Wishlist</h1>
          <p className="text-muted-foreground mt-2">Please sign in to view your wishlist</p>
          <Link to="/login"><Button className="mt-4 rounded-xl">Sign In</Button></Link>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Seo title="Wishlist" description="Your saved SokoFresh items." path="/wishlist" noindex />
      <Header />
      <main className="container py-8">
        <div className="mb-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-destructive/10">
              <Heart className="h-6 w-6 text-destructive" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">My Wishlist</h1>
              <p className="text-sm text-muted-foreground">{items.length} saved items</p>
            </div>
          </div>
          {items.length > 0 && (
            <Button variant="outline" size="sm" className="rounded-xl text-destructive hover:text-destructive" onClick={handleClearAll}>
              <X className="h-3 w-3 mr-1" /> Clear All
            </Button>
          )}
        </div>

        {loading ? (
          <div className="py-16 text-center"><div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground">
            <Heart className="mx-auto h-16 w-16 opacity-20 mb-4" />
            <p className="text-lg font-medium">No items in your wishlist</p>
            <p className="text-sm mt-1">Browse products and tap the heart icon to save items</p>
            <Link to="/products"><Button variant="outline" className="mt-4 rounded-xl">Browse Products</Button></Link>
          </div>
        ) : (
          <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <AnimatePresence>
              {items.map((item, i) => {
                const inCart = isInCart(item.product_id);
                return (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ delay: i * 0.05 }}
                    className="rounded-2xl border bg-card shadow-sm overflow-hidden"
                  >
                    <Link to={`/products/${item.product_id}`} className="block h-40 bg-muted overflow-hidden">
                      {item.products?.image_url ? (
                        <img src={item.products.image_url} alt={item.products.name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-6xl">🛒</div>
                      )}
                    </Link>
                    <div className="p-4">
                      <Link to={`/products/${item.product_id}`}>
                        <h3 className="font-bold text-card-foreground hover:text-primary transition-colors">{item.products?.name || "Product"}</h3>
                      </Link>
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{item.products?.description}</p>
                      <div className="mt-3 flex gap-2">
                        {inCart ? (
                          <Button size="sm" className="flex-1 rounded-xl bg-accent text-accent-foreground" disabled>
                            <CheckCircle2 className="h-3 w-3 mr-1" /> Added to Cart
                          </Button>
                        ) : (
                          <Button size="sm" className="flex-1 rounded-xl" onClick={() => handleMoveToCart(item)}>
                            <ShoppingCart className="h-3 w-3 mr-1" /> Add to Cart
                          </Button>
                        )}
                        <Button variant="outline" size="sm" className="rounded-xl text-destructive hover:text-destructive" onClick={() => handleRemove(item.id)}>
                          <Trash2 className="h-3 w-3" />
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