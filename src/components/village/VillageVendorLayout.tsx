import { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { LayoutDashboard, ShoppingBag, Package, BarChart3, LogOut, KeyRound, Home } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

interface Props {
  title: string;
  children: ReactNode;
  vendorName?: string;
}

const tabs = [
  { to: "/village/vendor", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/village/vendor/orders", label: "Orders", icon: ShoppingBag },
  { to: "/village/vendor/products", label: "Products", icon: Package },
  { to: "/village/vendor/reports", label: "Reports", icon: BarChart3 },
];

const VillageVendorLayout = ({ title, children, vendorName }: Props) => {
  const { signOut } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className="container max-w-5xl flex items-center justify-between h-14">
          <div className="font-semibold">Village Vendor</div>
          <Button asChild variant="outline" size="sm">
            <Link to="/"><Home className="h-4 w-4 mr-2" /> Sokofresh</Link>
          </Button>
        </div>
      </header>
      <main className="container py-6 max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h1 className="text-2xl font-bold">{title}</h1>
            {vendorName && <p className="text-sm text-muted-foreground">{vendorName}</p>}
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate("/village/vendor/change-password")}>
              <KeyRound className="mr-2 h-4 w-4" /> Password
            </Button>
            <Button size="sm" variant="outline" onClick={signOut}>
              <LogOut className="mr-2 h-4 w-4" /> Sign out
            </Button>
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto pb-2 mb-4 border-b">
          {tabs.map((t) => {
            const active = t.exact ? pathname === t.to : pathname.startsWith(t.to);
            const Icon = t.icon;
            return (
              <Link key={t.to} to={t.to}
                className={cn(
                  "px-3 py-2 text-sm rounded-md flex items-center gap-2 whitespace-nowrap transition-colors",
                  active ? "bg-primary text-primary-foreground" : "hover:bg-muted",
                )}>
                <Icon className="h-4 w-4" /> {t.label}
              </Link>
            );
          })}
        </nav>

        {children}
      </main>
    </div>
  );
};

export default VillageVendorLayout;
