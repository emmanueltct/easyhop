import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ShoppingCart, Heart, User, Menu, X, MapPin, Search, LogOut, LayoutDashboard, ClipboardList, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { useWishlist } from "@/hooks/useWishlist";
import { supabase } from "@/integrations/supabase/client";
import NotificationBell from "@/components/layout/NotificationBell";
import InstallAppButton from "@/components/layout/InstallAppButton";

const Header = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, role, signOut } = useAuth();
  const { itemCount, setIsOpen } = useCart();
  const { wishlistIds } = useWishlist();
  const wishlistCount = wishlistIds.size;
  const [profileName, setProfileName] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const submitSearch = (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = searchQuery.trim();
    if (!q) return navigate("/products");
    navigate(`/products?q=${encodeURIComponent(q)}`);
    setMobileOpen(false);
  };

  useEffect(() => {
    if (user) {
      supabase.from("profiles").select("full_name").eq("user_id", user.id).maybeSingle().then(({ data }) => {
        setProfileName(data?.full_name || user.user_metadata?.full_name || user.email?.split("@")[0] || null);
      });
    } else {
      setProfileName(null);
    }
  }, [user]);

  const navLinks = [
    { to: "/", label: "Home" },
    { to: "/markets", label: "Markets" },
    { to: "/products", label: "Products" },
  ];

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <header className="sticky top-0 z-50 glass border-b">
      <div className="container flex h-16 items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
            <MapPin className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="text-xl font-bold text-foreground">SokoFresh</span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors hover:bg-muted ${
                location.pathname === link.to ? "bg-primary/10 text-primary" : "text-muted-foreground"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <form onSubmit={submitSearch} className="hidden flex-1 max-w-md md:block">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products, markets, categories..."
              className="w-full rounded-xl border bg-muted/50 py-2 pl-10 pr-4 text-sm outline-none transition-colors focus:border-primary focus:bg-background"
            />
          </div>
        </form>

        <div className="flex items-center gap-2">
          <InstallAppButton />
          {user && <NotificationBell />}
          <Button variant="ghost" size="icon" className="relative hidden sm:flex" onClick={() => navigate("/wishlist")}>
            <Heart className="h-5 w-5" />
            {wishlistCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground">
                {wishlistCount}
              </span>
            )}
          </Button>
          <Button variant="ghost" size="icon" className="relative" onClick={() => setIsOpen(true)}>
            <ShoppingCart className="h-5 w-5" />
            {itemCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
                {itemCount}
              </span>
            )}
          </Button>

          {user ? (
            <>
              <div className="hidden sm:flex items-center gap-2 px-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10">
                  <User className="h-4 w-4 text-primary" />
                </div>
                <div className="flex flex-col">
                  <span className="text-xs font-medium text-foreground leading-tight">{profileName || "User"}</span>
                  {role && (
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 capitalize">
                      {role}
                    </Badge>
                  )}
                </div>
              </div>
              {user && (
                <Button variant="ghost" size="icon" className="hidden sm:flex" onClick={() => navigate("/profile")} title="My Profile">
                  <User className="h-5 w-5" />
                </Button>
              )}
              {user && (
                <Button variant="ghost" size="icon" className="hidden sm:flex" onClick={() => navigate("/my-orders")} title="My Orders">
                  <ClipboardList className="h-5 w-5" />
                </Button>
              )}
              {user && (
                <Button variant="ghost" size="icon" className="hidden sm:flex" onClick={() => navigate("/wallet")} title="My Wallet">
                  <Wallet className="h-5 w-5" />
                </Button>
              )}
              {role && ["admin", "seller", "agent", "driver"].includes(role) && (
                <Button variant="ghost" size="icon" className="hidden sm:flex" onClick={() => {
                  if (role === "admin") navigate("/admin");
                  else navigate(`/${role}`);
                }}>
                  <LayoutDashboard className="h-5 w-5" />
                </Button>
              )}
              <Button variant="ghost" size="icon" className="hidden sm:flex" onClick={handleSignOut}>
                <LogOut className="h-5 w-5" />
              </Button>
            </>
          ) : (
            <Link to="/login">
              <Button variant="ghost" size="icon" className="hidden sm:flex">
                <User className="h-5 w-5" />
              </Button>
            </Link>
          )}

          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setMobileOpen(!mobileOpen)}>
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t md:hidden"
          >
            <nav className="container flex flex-col gap-1 py-4">
              {navLinks.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={() => setMobileOpen(false)}
                  className={`rounded-lg px-4 py-3 text-sm font-medium transition-colors ${
                    location.pathname === link.to ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {link.label}
                </Link>
              ))}
              <div className="mt-2 flex gap-2">
                {user ? (
                  <>
                    <div className="flex items-center gap-2 px-2 py-1">
                      <User className="h-4 w-4 text-primary" />
                      <span className="text-sm font-medium">{profileName || "User"}</span>
                      {role && <Badge variant="outline" className="text-[10px] capitalize">{role}</Badge>}
                    </div>
                    {role && ["admin", "seller", "agent", "driver"].includes(role) && (
                      <Button variant="outline" className="flex-1" size="sm" onClick={() => { setMobileOpen(false); navigate(role === "admin" ? "/admin" : `/${role}`); }}>
                        <LayoutDashboard className="mr-2 h-4 w-4" /> Dashboard
                      </Button>
                    )}
                    <Button variant="destructive" className="flex-1" size="sm" onClick={() => { setMobileOpen(false); handleSignOut(); }}>
                      <LogOut className="mr-2 h-4 w-4" /> Sign Out
                    </Button>
                  </>
                ) : (
                  <>
                    <Button variant="outline" className="flex-1" size="sm" onClick={() => { setMobileOpen(false); navigate("/login"); }}>
                      <Heart className="mr-2 h-4 w-4" /> Wishlist
                    </Button>
                    <Button className="flex-1" size="sm" onClick={() => { setMobileOpen(false); navigate("/login"); }}>
                      <User className="mr-2 h-4 w-4" /> Sign In
                    </Button>
                  </>
                )}
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};

export default Header;
