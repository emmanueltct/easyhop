import { Link, useLocation } from "react-router-dom";
import { Home, LayoutGrid, ShoppingCart, ClipboardList, UserRound } from "lucide-react";
import { useCart } from "@/contexts/CartContext";

const MobileNav = () => {
  const location = useLocation();
  const { itemCount, setIsOpen } = useCart();
  const navItems = [
    { to: "/", icon: Home, label: "Home" },
    { to: "/products", icon: LayoutGrid, label: "Categories" },
    { action: () => setIsOpen(true), icon: ShoppingCart, label: "Cart", count: itemCount },
    { to: "/my-orders", icon: ClipboardList, label: "Orders" },
    { to: "/profile", icon: UserRound, label: "Account" },
  ];

  return (
    <nav aria-label="Main navigation" className="soko-mobile-nav fixed bottom-0 left-0 right-0 z-50 border-t glass md:hidden">
      <div className="flex items-center justify-around px-1 pb-[max(5px,env(safe-area-inset-bottom))] pt-2">
        {navItems.map((item) => {
          const active = item.to ? (item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to)) : false;
          const className = `relative flex min-w-[52px] flex-col items-center gap-1 rounded-xl px-2 py-1 text-[10px] transition-colors ${active ? "text-primary" : "text-muted-foreground"}`;
          const content = <><span className="relative"><item.icon className={`h-[19px] w-[19px] ${active ? "text-primary" : ""}`} />{item.count ? <span className="absolute -right-2 -top-2 grid h-[15px] min-w-[15px] place-items-center rounded-full bg-primary px-1 text-[8px] font-bold text-white">{item.count}</span> : null}</span><span className="font-semibold">{item.label}</span></>;
          return item.to ? <Link key={item.label} to={item.to} className={className} aria-current={active ? "page" : undefined}>{content}</Link> : <button key={item.label} type="button" onClick={item.action} className={className} aria-label={item.count ? `Open cart, ${item.count} items` : "Open cart"}>{content}</button>;
        })}
      </div>
    </nav>
  );
};

export default MobileNav;
