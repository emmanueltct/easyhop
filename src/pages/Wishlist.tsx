import { useState, useEffect } from "react";
import Header from "@/components/layout/Header";
import MobileNav from "@/components/layout/MobileNav";
import Footer from "@/components/layout/Footer";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Heart, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import { toast } from "sonner";

const Wishlist = () => {
  const { user } = useAuth();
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
        <MobileNav />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container py-8">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-destructive/10">
            <Heart className="h-6 w-6 text-destructive" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">My Wishlist</h1>
            <p className="text-sm text-muted-foreground">{items.length} saved items</p>
          </div>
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
              {items.map((item, i) => (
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
                    <Button variant="outline" size="sm" className="mt-3 w-full rounded-xl text-destructive hover:text-destructive" onClick={() => handleRemove(item.id)}>
                      <Trash2 className="h-3 w-3 mr-1" /> Remove
                    </Button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </main>
      <Footer />
      <MobileNav />
    </div>
  );
};

export default Wishlist;
