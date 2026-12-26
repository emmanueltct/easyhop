import { Link, useLocation } from "react-router-dom";
import { Home, LayoutGrid, ShoppingCart, ClipboardList, UserRound } from "lucide-react";
import { useCart } from "@/contexts/CartContext";

const MobileNav = () => {
  const location = useLocation();
  const { itemCount, setIsOpen } = useCart();
  // Product detail uses a sticky add-to-cart bar instead of the tab dock.
  const isProductDetail = /^\/products\/[^/]+$/.test(location.pathname);
  const navItems = [
    { to: "/", icon: Home, label: "Home" },
    { to: "/products", icon: LayoutGrid, label: "Shop" },
    { action: () => setIsOpen(true), icon: ShoppingCart, label: "Cart", count: itemCount },
    { to: "/my-orders", icon: ClipboardList, label: "Orders" },
    { to: "/profile", icon: UserRound, label: "Account" },
  ];

  if (isProductDetail) return null;

  return (
    <nav aria-label="Main navigation" className="fixed inset-x-3 bottom-3 z-50 md:hidden">
      <div className="flex items-center justify-around gap-1 rounded-2xl border border-border/70 bg-background/95 px-2 pb-[max(6px,env(safe-area-inset-bottom))] pt-2 shadow-lift backdrop-blur-xl">
        {navItems.map((item) => {
          const active = item.to ? (item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to)) : false;
          const className = `relative flex min-w-[3.25rem] flex-col items-center gap-1 rounded-xl px-2.5 py-1.5 text-[10px] font-semibold transition-colors ${
            active ? "bg-accent text-primary" : "text-muted-foreground hover:text-foreground"
          }`;
          const content = (
            <>
              <span className="relative">
                <item.icon className={`h-[19px] w-[19px] ${active ? "text-primary" : ""}`} aria-hidden="true" />
                {item.count ? (
                  <span className="absolute -right-2.5 -top-2 grid h-4 min-w-[1rem] place-items-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground ring-2 ring-background">
                    {item.count}
                  </span>
                ) : null}
              </span>
              <span>{item.label}</span>
            </>
          );
          return item.to ? (
            <Link key={item.label} to={item.to} className={className} aria-current={active ? "page" : undefined}>
              {content}
            </Link>
          ) : (
            <button
              key={item.label}
              type="button"
              onClick={item.action}
              className={className}
              aria-label={item.count ? `Open cart, ${item.count} items` : "Open cart"}
            >
              {content}
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export default MobileNav;
