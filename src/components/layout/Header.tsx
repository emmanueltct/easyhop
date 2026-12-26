import { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ShoppingCart, Heart, User, Menu, X, MapPin, Search, LogOut, LayoutDashboard, ClipboardList, Wallet, Store, Tag, Package, ChevronRight, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { useWishlist } from "@/hooks/useWishlist";
import { supabase } from "@/integrations/supabase/client";
import NotificationBell from "@/components/layout/NotificationBell";
import InstallAppButton from "@/components/layout/InstallAppButton";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface SearchResults {
  products: Array<{ id: string; name: string; image_url: string | null }>;
  markets: Array<{ id: string; name: string; image_url: string | null }>;
  categories: Array<{ id: string; name: string; icon: string | null }>;
}

const Header = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, role, signOut } = useAuth();
  const { itemCount, setIsOpen } = useCart();
  const { wishlistIds } = useWishlist();
  const wishlistCount = wishlistIds.size;
  const [profileName, setProfileName] = useState<string | null>(null);
  const [profileAvatar, setProfileAvatar] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  // Lock body scroll while mobile menu open
  useEffect(() => {
    if (mobileOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => { document.body.style.overflow = prev; };
    }
  }, [mobileOpen]);

  const submitSearch = (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = searchQuery.trim();
    setSearchOpen(false);
    if (!q) return navigate("/products");
    navigate(`/products?q=${encodeURIComponent(q)}`);
    setMobileOpen(false);
  };

  // Live search (debounced)
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      const like = `%${q}%`;
      const [{ data: products }, { data: markets }, { data: categories }] = await Promise.all([
        supabase.from("products").select("id, name, image_url").ilike("name", like).limit(5),
        supabase.from("markets").select("id, name, image_url").ilike("name", like).limit(5),
        supabase.from("categories").select("id, name, icon").ilike("name", like).limit(5),
      ]);
      setSearchResults({
        products: (products as any) || [],
        markets: (markets as any) || [],
        categories: (categories as any) || [],
      });
      setSearching(false);
    }, 250);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Click outside to close search
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  useEffect(() => {
    if (user) {
      supabase.from("profiles").select("full_name, avatar_url").eq("user_id", user.id).maybeSingle().then(({ data }) => {
        setProfileName((data as any)?.full_name || user.user_metadata?.full_name || user.email?.split("@")[0] || null);
        setProfileAvatar((data as any)?.avatar_url || user.user_metadata?.avatar_url || null);
      });
    } else {
      setProfileName(null);
      setProfileAvatar(null);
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

  const dashboardPath = role === "admin" ? "/admin" : role === "order_support" ? "/order-support" : role && ["seller", "agent", "driver"].includes(role) ? `/${role}` : null;

  const handleResultClick = (path: string) => {
    setSearchOpen(false);
    setSearchQuery("");
    setMobileOpen(false);
    navigate(path);
  };

  const totalResults = searchResults
    ? searchResults.products.length + searchResults.markets.length + searchResults.categories.length
    : 0;

  const renderSearchResults = () => (
    <AnimatePresence>
      {searchOpen && searchQuery.trim().length >= 2 && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.15 }}
          className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-2xl border bg-card shadow-xl"
        >
          {searching && (
            <div className="p-4 text-center text-sm text-muted-foreground">Searching…</div>
          )}
          {!searching && totalResults === 0 && (
            <div className="p-4 text-center text-sm text-muted-foreground">No results for "{searchQuery}"</div>
          )}
          {!searching && totalResults > 0 && (
            <div className="divide-y">
              {searchResults!.products.length > 0 && (
                <div className="p-2">
                  <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                    <Package className="h-3 w-3" /> Products
                  </p>
                  {searchResults!.products.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => handleResultClick(`/products/${p.id}`)}
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-muted"
                    >
                      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md bg-muted">
                        {p.image_url ? (
                          <img src={p.image_url} alt={p.name} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-base">🛒</div>
                        )}
                      </div>
                      <span className="flex-1 truncate text-sm text-foreground">{p.name}</span>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </button>
                  ))}
                </div>
              )}
              {searchResults!.markets.length > 0 && (
                <div className="p-2">
                  <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                    <Store className="h-3 w-3" /> Markets
                  </p>
                  {searchResults!.markets.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => handleResultClick(`/markets/${m.id}`)}
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-muted"
                    >
                      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md bg-muted">
                        {m.image_url ? (
                          <img src={m.image_url} alt={m.name} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center"><Store className="h-4 w-4 text-muted-foreground" /></div>
                        )}
                      </div>
                      <span className="flex-1 truncate text-sm text-foreground">{m.name}</span>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </button>
                  ))}
                </div>
              )}
              {searchResults!.categories.length > 0 && (
                <div className="p-2">
                  <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                    <Tag className="h-3 w-3" /> Categories
                  </p>
                  {searchResults!.categories.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => handleResultClick(`/products?category=${c.id}`)}
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-muted"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted text-lg">
                        {c.icon || "📦"}
                      </div>
                      <span className="flex-1 truncate text-sm text-foreground">{c.name}</span>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </button>
                  ))}
                </div>
              )}
              <button
                onClick={() => submitSearch()}
                className="flex w-full items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-primary hover:bg-muted"
              >
                <Search className="h-4 w-4" /> See all results for "{searchQuery}"
              </button>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );

  const userInitials = (profileName || "U").split(" ").map((s) => s[0]).join("").slice(0, 2).toUpperCase();

  const userMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label={`Account menu for ${profileName || "your account"}`}
          className="flex items-center gap-2 rounded-full p-1 pr-2 transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary/40"
        >
          <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-primary/10">
            {profileAvatar ? (
              <img src={profileAvatar} alt={profileName || "User"} className="h-full w-full object-cover" />
            ) : (
              <span className="text-xs font-semibold text-primary">{userInitials}</span>
            )}
          </div>
          <div className="hidden sm:flex flex-col items-start">
            <span className="text-xs font-medium text-foreground leading-tight max-w-[120px] truncate">{profileName || "User"}</span>
            {role && (
              <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 capitalize">{role}</Badge>
            )}
          </div>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 z-[60]">
        <DropdownMenuLabel className="flex flex-col">
          <span className="truncate">{profileName || "User"}</span>
          <span className="text-xs font-normal text-muted-foreground truncate">{user?.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => navigate("/profile")}>
          <User className="mr-2 h-4 w-4" /> My Profile
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate("/my-orders")}>
          <ClipboardList className="mr-2 h-4 w-4" /> My Orders
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate("/wallet")}>
          <Wallet className="mr-2 h-4 w-4" /> My Wallet
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate("/wishlist")}>
          <Heart className="mr-2 h-4 w-4" /> Wishlist
        </DropdownMenuItem>
        {dashboardPath && (
          <DropdownMenuItem onClick={() => navigate(dashboardPath)}>
            <LayoutDashboard className="mr-2 h-4 w-4" /> Dashboard
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleSignOut} className="text-destructive focus:text-destructive">
          <LogOut className="mr-2 h-4 w-4" /> Sign Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <header className={`sticky top-0 ${mobileOpen ? "z-[110]" : "z-50"} glass border-b`}>
      <div className="container flex h-16 items-center justify-between gap-2 px-3 sm:gap-4">
        {/* <Link to="/" className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
            <MapPin className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="text-xl font-bold text-foreground">SokoFresh</span>
        </Link> */}

          <Link to="/" className="flex min-w-0 shrink-0 items-center gap-2">
          <div className="flex h-full w-[clamp(5.5rem,32vw,8.25rem)] sm:w-52">
            {/* <MapPin className="h-5 w-5 text-primary-foreground" /> */}
            <img
            src="/SokoFresh_Full_HD_Logo.png"
            alt="E-SOKO"
            className="block h-full w-full object-contain p-1 sm:p-2"
          />
          </div>
          {/* <span className="text-xl font-bold text-foreground">SokoFresh</span> */}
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

        <div ref={searchRef} className="relative hidden flex-1 max-w-md md:block">
          <form onSubmit={submitSearch}>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setSearchOpen(true); }}
                onFocus={() => setSearchOpen(true)}
                placeholder="Search products, markets, categories..."
                className="w-full rounded-xl border bg-muted/50 py-2 pl-10 pr-4 text-sm outline-none transition-colors focus:border-primary focus:bg-background"
              />
            </div>
          </form>
          {renderSearchResults()}
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
          
          <InstallAppButton />
          {user && <NotificationBell />}
          <Button
            variant="ghost"
            size="icon"
            className="relative size-9 shrink-0 p-0"
            onClick={() => setIsOpen(true)}
            aria-label={itemCount > 0 ? `Open cart, ${itemCount} item${itemCount === 1 ? "" : "s"}` : "Open cart"}
          >
            <ShoppingCart className="h-5 w-5" aria-hidden="true" />
            {itemCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
                {itemCount}
              </span>
            )}
          </Button>

          {user ? (
            <div className="hidden sm:block">{userMenu}</div>
          ) : (
            <Link to="/login" className="hidden sm:block" aria-label="Sign in to your account">
              <Button variant="ghost" size="icon" aria-label="Sign in to your account">
                <User className="h-5 w-5" aria-hidden="true" />
              </Button>
            </Link>
          )}

          {/* Animated hamburger */}
          <Button
            variant="ghost"
            size="icon"
            className="relative size-9 shrink-0 p-0 md:hidden"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle menu"
          >
            <motion.div
              className="relative h-5 w-5"
              animate={mobileOpen ? "open" : "closed"}
            >
              <motion.span
                className="absolute left-0 top-1 h-0.5 w-5 rounded bg-foreground"
                variants={{
                  closed: { rotate: 0, y: 0 },
                  open: { rotate: 45, y: 6 },
                }}
                transition={{ duration: 0.25 }}
              />
              <motion.span
                className="absolute left-0 top-[10px] h-0.5 w-5 rounded bg-foreground"
                variants={{
                  closed: { opacity: 1, x: 0 },
                  open: { opacity: 0, x: -10 },
                }}
                transition={{ duration: 0.2 }}
              />
              <motion.span
                className="absolute left-0 top-[18px] h-0.5 w-5 rounded bg-foreground"
                variants={{
                  closed: { rotate: 0, y: 0 },
                  open: { rotate: -45, y: -6 },
                }}
                transition={{ duration: 0.25 }}
              />
            </motion.div>
          </Button>
        </div>
      </div>

      <div className="soko-mobile-search px-3 pb-3 md:hidden">
        <Link to="/markets" className="soko-location-row"><MapPin size={15} /><span><small>DELIVERING TO</small><b>Kigali, Rwanda</b></span><ChevronRight size={15} /></Link>
        <form onSubmit={submitSearch} className="soko-mobile-searchbox">
          <Search size={17} aria-hidden="true" />
          <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search fresh groceries..." aria-label="Search products" />
          <button type="submit" aria-label="Search"><ArrowRight size={16} /></button>
        </form>
      </div>

      {/* Mobile menu */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            {/* Backdrop covers EVERYTHING incl. bottom nav */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-[100] bg-foreground/60 backdrop-blur-sm md:hidden"
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 280 }}
              className="fixed right-0 top-0 z-[101] flex h-[100dvh] w-[88%] max-w-sm flex-col overflow-y-auto border-l bg-background shadow-2xl md:hidden"
            >
              {/* Close bar */}
              <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-background/95 px-4 py-3 backdrop-blur">
                <span className="text-sm font-semibold text-foreground">Menu</span>
                <button
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close menu"
                  className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-muted"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {/* User block */}
              {user ? (
                <div className="border-b bg-muted/30 p-4">
                  <button
                    onClick={() => { setMobileOpen(false); navigate("/profile"); }}
                    className="flex w-full items-center gap-3 rounded-xl bg-background p-3 text-left shadow-sm hover:bg-muted"
                  >
                    <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-primary/10">
                      {profileAvatar ? (
                        <img src={profileAvatar} alt={profileName || "User"} className="h-full w-full object-cover" />
                      ) : (
                        <span className="text-base font-semibold text-primary">{userInitials}</span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col min-w-0">
                      <span className="truncate text-sm font-semibold text-foreground">{profileName || "User"}</span>
                      <span className="truncate text-xs text-muted-foreground">{user.email}</span>
                      {role && <Badge variant="outline" className="mt-1 w-fit text-[10px] capitalize">{role}</Badge>}
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </button>
                </div>
              ) : (
                <div className="border-b p-4 flex gap-2">
                  <Button variant="outline" className="flex-1" size="sm" onClick={() => { setMobileOpen(false); navigate("/login"); }}>
                    Sign In
                  </Button>
                  <Button className="flex-1" size="sm" onClick={() => { setMobileOpen(false); navigate("/signup"); }}>
                    Sign Up
                  </Button>
                </div>
              )}

              {/* Mobile search */}
              <div className="border-b p-3" ref={searchRef}>
                <div className="relative">
                  <form onSubmit={submitSearch}>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => { setSearchQuery(e.target.value); setSearchOpen(true); }}
                        onFocus={() => setSearchOpen(true)}
                        placeholder="Search..."
                        className="w-full rounded-xl border bg-muted/50 py-2 pl-10 pr-4 text-sm outline-none focus:border-primary focus:bg-background"
                      />
                    </div>
                  </form>
                  {renderSearchResults()}
                </div>
              </div>

              {/* Nav links */}
              <nav className="flex flex-col gap-1 p-3">
                {navLinks.map((link, idx) => (
                  <motion.div
                    key={link.to}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.05 * idx }}
                  >
                    <Link
                      to={link.to}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center justify-between rounded-xl px-4 py-3 text-sm font-medium transition-colors ${
                        location.pathname === link.to ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted"
                      }`}
                    >
                      {link.label}
                      <ChevronRight className="h-4 w-4 opacity-50" />
                    </Link>
                  </motion.div>
                ))}
              </nav>

              {user && (
                <>
                  <div className="my-2 border-t" />
                  <nav className="flex flex-col gap-1 p-3">
                    {[
                      { to: "/my-orders", label: "My Orders", icon: ClipboardList },
                      { to: "/wallet", label: "My Wallet", icon: Wallet },
                      { to: "/wishlist", label: `Wishlist${wishlistCount ? ` (${wishlistCount})` : ""}`, icon: Heart },
                      ...(dashboardPath ? [{ to: dashboardPath, label: "Dashboard", icon: LayoutDashboard }] : []),
                    ].map((item, idx) => (
                      <motion.div
                        key={item.to}
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.05 * (idx + navLinks.length) }}
                      >
                        <button
                          onClick={() => { setMobileOpen(false); navigate(item.to); }}
                          className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                        >
                          <item.icon className="h-4 w-4 text-muted-foreground" />
                          <span className="flex-1 text-left">{item.label}</span>
                          <ChevronRight className="h-4 w-4 opacity-50" />
                        </button>
                      </motion.div>
                    ))}
                  </nav>

                  <div className="mt-auto border-t p-3">
                    <Button
                      variant="destructive"
                      className="w-full"
                      onClick={() => { setMobileOpen(false); handleSignOut(); }}
                    >
                      <LogOut className="mr-2 h-4 w-4" /> Sign Out
                    </Button>
                  </div>
                </>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </header>
  );
};

export default Header;
