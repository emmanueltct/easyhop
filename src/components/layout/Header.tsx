import { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShoppingCart, ShoppingBag, Heart, User, X, MapPin, Search, LogOut, LayoutDashboard, ClipboardList,
  Wallet, Store, Tag, Package, ChevronRight, ArrowRight, Truck, Home, LayoutGrid, PackageSearch, CreditCard,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { useWishlist } from "@/hooks/useWishlist";
import { supabase } from "@/integrations/supabase/client";
import NotificationBell from "@/components/layout/NotificationBell";
import BrandLogo from "@/components/shared/BrandLogo";
import CategoryIcon from "@/components/shared/CategoryIcon";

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
  const { itemCount, setIsOpen, isOpen: cartOpen } = useCart();
  const { wishlistIds } = useWishlist();
  const wishlistCount = wishlistIds.size;
  const [lastViewedProduct, setLastViewedProduct] = useState<string | null>(() => {
    try { return localStorage.getItem("sokofresh.lastProduct"); } catch { return null; }
  });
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

  // Remember the most recent product so the "Product details" tab can return to it.
  useEffect(() => {
    const match = location.pathname.match(/^\/products\/([^/]+)$/);
    if (match?.[1]) {
      setLastViewedProduct(match[1]);
      try { localStorage.setItem("sokofresh.lastProduct", match[1]); } catch { /* ignore */ }
    }
  }, [location.pathname]);

  // Keyboard shortcut: Ctrl/Cmd + K opens the product search
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        navigate("/products?focus=search");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate]);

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
          className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-2xl border border-border bg-popover p-1.5 shadow-lift"
        >
          {searching && (
            <div className="p-4 text-center text-sm text-muted-foreground">Searching…</div>
          )}
          {!searching && totalResults === 0 && (
            <div className="p-4 text-center text-sm text-muted-foreground">No results for "{searchQuery}"</div>
          )}
          {!searching && totalResults > 0 && (
            <div className="divide-y divide-border/70">
              {searchResults!.products.length > 0 && (
                <div className="p-1.5">
                  <p className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
                    <Package className="h-3.5 w-3.5" /> Products
                  </p>
                  {searchResults!.products.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => handleResultClick(`/products/${p.id}`)}
                      className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-accent"
                    >
                      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-muted">
                        {p.image_url ? (
                          <img src={p.image_url} alt={p.name} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-accent/60 text-primary"><ShoppingBag className="h-4 w-4" /></div>
                        )}
                      </div>
                      <span className="flex-1 truncate text-sm font-medium text-foreground">{p.name}</span>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </button>
                  ))}
                </div>
              )}
              {searchResults!.markets.length > 0 && (
                <div className="p-1.5">
                  <p className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
                    <Store className="h-3.5 w-3.5" /> Markets
                  </p>
                  {searchResults!.markets.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => handleResultClick(`/markets/${m.id}`)}
                      className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-accent"
                    >
                      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-muted">
                        {m.image_url ? (
                          <img src={m.image_url} alt={m.name} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center"><Store className="h-4 w-4 text-muted-foreground" /></div>
                        )}
                      </div>
                      <span className="flex-1 truncate text-sm font-medium text-foreground">{m.name}</span>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </button>
                  ))}
                </div>
              )}
              {searchResults!.categories.length > 0 && (
                <div className="p-1.5">
                  <p className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
                    <Tag className="h-3.5 w-3.5" /> Categories
                  </p>
                  {searchResults!.categories.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => handleResultClick(`/products?category=${c.id}`)}
                      className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-accent"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                        <CategoryIcon name={c.name} className="h-4 w-4" />
                      </div>
                      <span className="flex-1 truncate text-sm font-medium text-foreground">{c.name}</span>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </button>
                  ))}
                </div>
              )}
              <button
                onClick={() => submitSearch()}
                className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-primary transition-colors hover:bg-accent"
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
          className="flex items-center gap-2 rounded-full p-1 pr-2 transition-colors hover:bg-accent focus:outline-none focus:ring-2 focus:ring-primary/40"
        >
          <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-accent ring-2 ring-card">
            {profileAvatar ? (
              <img src={profileAvatar} alt={profileName || "User"} className="h-full w-full object-cover" />
            ) : (
              <span className="text-xs font-bold text-primary">{userInitials}</span>
            )}
          </div>
          <div className="hidden sm:flex flex-col items-start">
            <span className="max-w-[120px] truncate text-xs font-semibold leading-tight text-foreground">{profileName || "User"}</span>
            {role && (
              <Badge variant="outline" className="h-4 px-1.5 py-0 text-[10px] capitalize text-primary">{role}</Badge>
            )}
          </div>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 z-[60] rounded-2xl border-border p-1.5 shadow-lift">
        <DropdownMenuLabel className="flex flex-col">
          <span className="truncate">{profileName || "User"}</span>
          <span className="truncate text-xs font-normal text-muted-foreground">{user?.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => navigate("/profile")} className="rounded-xl">
          <User className="mr-2 h-4 w-4" /> My Profile
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate("/my-orders")} className="rounded-xl">
          <ClipboardList className="mr-2 h-4 w-4" /> My Orders
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate("/wallet")} className="rounded-xl">
          <Wallet className="mr-2 h-4 w-4" /> My Wallet
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate("/wishlist")} className="rounded-xl">
          <Heart className="mr-2 h-4 w-4" /> Wishlist
        </DropdownMenuItem>
        {dashboardPath && (
          <DropdownMenuItem onClick={() => navigate(dashboardPath)} className="rounded-xl">
            <LayoutDashboard className="mr-2 h-4 w-4" /> Dashboard
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleSignOut} className="rounded-xl text-destructive focus:text-destructive">
          <LogOut className="mr-2 h-4 w-4" /> Sign Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const appTabs: Array<{
    key: string;
    label: string;
    icon: LucideIcon;
    to?: string;
    action?: () => void;
    active: boolean;
  }> = [
    { key: "home", label: "Homepage", icon: Home, to: "/", active: location.pathname === "/" },
    { key: "products", label: "Product listing", icon: LayoutGrid, to: "/products", active: location.pathname === "/products" },
    { key: "details", label: "Product details", icon: PackageSearch, to: lastViewedProduct ? `/products/${lastViewedProduct}` : "/products", active: /^\/products\/[^/]+/.test(location.pathname) },
    { key: "cart", label: "Shopping cart", icon: ShoppingBag, action: () => setIsOpen(true), active: cartOpen },
    { key: "checkout", label: "Checkout", icon: CreditCard, action: () => setIsOpen(true), active: false },
    { key: "tracking", label: "Order tracking", icon: Truck, to: "/my-orders", active: location.pathname.startsWith("/my-orders") },
  ];

  return (
    <header className={`sticky top-0 ${mobileOpen ? "z-[110]" : "z-50"} border-b border-border/70 bg-background/90 backdrop-blur-xl`}>
      <div className="container flex h-16 items-center justify-between gap-3 sm:gap-4 md:h-[4.75rem]">
        <BrandLogo className="min-w-0 shrink-0" />

        <nav
          className="hidden items-center gap-1 rounded-full border border-border/70 bg-card p-1 shadow-soft md:flex"
          aria-label="Shared app screens"
        >
          {appTabs.map((tab) => {
            const className = `inline-flex items-center gap-1.5 rounded-full px-2.5 py-2 text-[12.5px] font-semibold transition-all duration-200 xl:px-3.5 ${
              tab.active
                ? "bg-primary text-primary-foreground shadow-soft"
                : "text-muted-foreground hover:bg-accent hover:text-primary"
            }`;
            const content = (
              <>
                <tab.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden whitespace-nowrap xl:inline">{tab.label}</span>
              </>
            );
            return tab.to ? (
              <Link
                key={tab.key}
                to={tab.to}
                className={className}
                title={tab.label}
                aria-label={tab.label}
                aria-current={tab.active ? "page" : undefined}
              >
                {content}
              </Link>
            ) : (
              <button
                key={tab.key}
                type="button"
                onClick={tab.action}
                className={className}
                title={tab.label}
                aria-label={tab.label}
              >
                {content}
              </button>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            onClick={() => navigate("/products?focus=search")}
            aria-label="Search products"
            title="Search products (Ctrl K)"
            className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full text-foreground/75 transition-colors hover:bg-accent hover:text-primary md:flex"
          >
            <Search className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
          <Link
            to="/wishlist"
            aria-label={wishlistCount > 0 ? `Wishlist, ${wishlistCount} saved items` : "Wishlist"}
            className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-foreground/75 transition-colors hover:bg-accent hover:text-primary"
          >
            <Heart className="h-5 w-5" aria-hidden="true" />
            {wishlistCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-brand-citrus px-1 text-[11px] font-bold text-brand-ink ring-2 ring-background">
                {wishlistCount}
              </span>
            )}
          </Link>
          {user && (
            <span className="hidden xl:block">
              <NotificationBell />
            </span>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="relative size-10 shrink-0 rounded-full p-0 text-foreground/80 hover:bg-accent hover:text-primary"
            onClick={() => setIsOpen(true)}
            aria-label={itemCount > 0 ? `Open cart, ${itemCount} item${itemCount === 1 ? "" : "s"}` : "Open cart"}
          >
            <ShoppingCart className="h-5 w-5" aria-hidden="true" />
            {itemCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground ring-2 ring-background">
                {itemCount}
              </span>
            )}
          </Button>

          {user ? (
            <div className="hidden sm:block">{userMenu}</div>
          ) : (
            <Link to="/login" className="hidden md:block" aria-label="Sign in to your account">
              <Button variant="outline" size="sm" className="h-10 rounded-full border-primary/25 px-3 text-primary hover:border-primary hover:bg-primary hover:text-primary-foreground xl:px-4">
                <User className="h-4 w-4" aria-hidden="true" />
                <span className="hidden xl:inline">Sign in</span>
              </Button>
            </Link>
          )}

          {/* Animated hamburger */}
          <Button
            variant="ghost"
            size="icon"
            className="relative size-10 shrink-0 rounded-full p-0 md:hidden"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle menu"
          >
            <motion.div
              className="relative h-5 w-5"
              animate={mobileOpen ? "open" : "closed"}
            >
              <motion.span
                className="absolute left-0 top-1 h-0.5 w-5 rounded bg-foreground"
                variants={{ closed: { rotate: 0, y: 0 }, open: { rotate: 45, y: 6 } }}
                transition={{ duration: 0.25 }}
              />
              <motion.span
                className="absolute left-0 top-[10px] h-0.5 w-5 rounded bg-foreground"
                variants={{ closed: { opacity: 1, x: 0 }, open: { opacity: 0, x: -10 } }}
                transition={{ duration: 0.2 }}
              />
              <motion.span
                className="absolute left-0 top-[18px] h-0.5 w-5 rounded bg-foreground"
                variants={{ closed: { rotate: 0, y: 0 }, open: { rotate: -45, y: -6 } }}
                transition={{ duration: 0.25 }}
              />
            </motion.div>
          </Button>
        </div>
      </div>

      <div className="px-4 pb-3 md:hidden">
        <Link
          to="/markets"
          className="mb-2 inline-flex w-fit items-center gap-2 rounded-full border border-border/70 bg-card py-1.5 pl-2.5 pr-3 shadow-soft"
        >
          <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span className="flex flex-col leading-tight">
            <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Deliver to</span>
            <span className="text-xs font-bold text-foreground">Kigali · Kimironko</span>
          </span>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
        <form
          onSubmit={submitSearch}
          className="flex h-11 items-center gap-2 rounded-full border border-border bg-muted/60 pl-3.5 pr-1.5 transition-colors focus-within:border-primary/40 focus-within:bg-card"
        >
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search fresh groceries..."
            aria-label="Search products"
            className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/80"
          />
          <button type="submit" aria-label="Search" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90">
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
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
              className="fixed right-0 top-0 z-[101] flex h-[100dvh] w-[88%] max-w-sm flex-col overflow-y-auto border-l border-border bg-background shadow-2xl md:hidden"
            >
              {/* Close bar */}
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border/70 bg-background/95 px-4 py-3 backdrop-blur">
                <span className="text-sm font-bold text-foreground">Menu</span>
                <button
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close menu"
                  className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-accent"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {/* User block */}
              {user ? (
                <div className="border-b border-border/70 bg-accent/40 p-4">
                  <button
                    onClick={() => { setMobileOpen(false); navigate("/profile"); }}
                    className="flex w-full items-center gap-3 rounded-2xl bg-card p-3 text-left shadow-soft transition-colors hover:bg-card/80"
                  >
                    <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-accent">
                      {profileAvatar ? (
                        <img src={profileAvatar} alt={profileName || "User"} className="h-full w-full object-cover" />
                      ) : (
                        <span className="text-base font-bold text-primary">{userInitials}</span>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-semibold text-foreground">{profileName || "User"}</span>
                      <span className="truncate text-xs text-muted-foreground">{user.email}</span>
                      {role && <Badge variant="outline" className="mt-1 w-fit text-[10px] capitalize text-primary">{role}</Badge>}
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </button>
                </div>
              ) : (
                <div className="flex gap-2 border-b border-border/70 p-4">
                  <Button variant="outline" className="flex-1" size="sm" onClick={() => { setMobileOpen(false); navigate("/login"); }}>
                    Sign In
                  </Button>
                  <Button className="flex-1" size="sm" onClick={() => { setMobileOpen(false); navigate("/signup"); }}>
                    Sign Up
                  </Button>
                </div>
              )}

              {/* Mobile search */}
              <div className="border-b border-border/70 p-3" ref={searchRef}>
                <div className="relative">
                  <form onSubmit={submitSearch}>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => { setSearchQuery(e.target.value); setSearchOpen(true); }}
                        onFocus={() => setSearchOpen(true)}
                        placeholder="Search..."
                        aria-label="Search products"
                        className="h-11 w-full rounded-full border border-border bg-muted/60 pl-10 pr-4 text-sm outline-none transition-colors focus:border-primary/40 focus:bg-card"
                      />
                    </div>
                  </form>
                  {renderSearchResults()}
                </div>
              </div>

              {/* Nav links */}
              <nav className="flex flex-col gap-1 p-3" aria-label="Mobile">
                {navLinks.map((link, idx) => {
                  const active = link.to === "/" ? location.pathname === "/" : location.pathname.startsWith(link.to);
                  return (
                    <motion.div
                      key={link.to}
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.05 * idx }}
                    >
                      <Link
                        to={link.to}
                        onClick={() => setMobileOpen(false)}
                        className={`flex items-center justify-between rounded-xl px-4 py-3 text-sm font-semibold transition-colors ${
                          active ? "bg-accent text-primary" : "text-foreground hover:bg-accent/60"
                        }`}
                      >
                        {link.label}
                        <ChevronRight className="h-4 w-4 opacity-50" />
                      </Link>
                    </motion.div>
                  );
                })}
              </nav>

              {user && (
                <>
                  <div className="mx-4 my-2 border-t border-border/70" />
                  <nav className="flex flex-col gap-1 p-3" aria-label="Account">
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
                          className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-accent/60"
                        >
                          <item.icon className="h-4 w-4 text-primary" />
                          <span className="flex-1 text-left">{item.label}</span>
                          <ChevronRight className="h-4 w-4 opacity-50" />
                        </button>
                      </motion.div>
                    ))}
                  </nav>

                  <div className="mt-auto border-t border-border/70 p-3">
                    <Button
                      variant="outline"
                      className="w-full text-destructive hover:border-destructive/40 hover:bg-destructive/5 hover:text-destructive"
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
